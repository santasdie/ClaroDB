// =========================================================================
// Conexión a SQL Server (ClaroBD)
//  - Usuario/contraseña (driver "tedious", funciona en Windows, Linux y Railway)
//  - Autenticación de Windows (driver "msnodesqlv8", solo en Windows)
// =========================================================================
const esVerdadero = (v) => /^(1|true|si|sí|yes)$/i.test(String(v || '').trim());

function leerConfig() {
  const env = process.env;
  if (!env.DB_SERVER) return null; // sin servidor => modo demo

  const confiable = esVerdadero(env.DB_TRUSTED);
  const base = {
    server: env.DB_SERVER,
    database: env.DB_DATABASE || 'ClaroBD',
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    connectionTimeout: Number(env.DB_CONNECT_TIMEOUT || 15000),
    requestTimeout: Number(env.DB_REQUEST_TIMEOUT || 30000),
    options: {
      encrypt: esVerdadero(env.DB_ENCRYPT),
      trustServerCertificate: env.DB_TRUST_CERT === undefined ? true : esVerdadero(env.DB_TRUST_CERT),
      enableArithAbort: true
    }
  };

  if (confiable) {
    return {
      driver: 'msnodesqlv8',
      config: { ...base, driver: 'msnodesqlv8', options: { ...base.options, trustedConnection: true } }
    };
  }

  return {
    driver: 'tedious',
    config: { ...base, port: Number(env.DB_PORT || 1433), user: env.DB_USER, password: env.DB_PASSWORD }
  };
}

const cfg = leerConfig();
// "sql" trae los tipos (sql.Int, sql.VarChar...) del driver elegido
const sql = cfg && cfg.driver === 'msnodesqlv8' ? require('mssql/msnodesqlv8') : require('mssql');

const estado = {
  modo: cfg ? 'sql' : 'demo',
  driver: cfg ? cfg.driver : null,
  servidor: cfg ? cfg.config.server : null,
  baseDatos: cfg ? cfg.config.database : null,
  conectado: false,
  error: null
};

// ---- Autenticación de Windows: elegir un driver ODBC que exista en la PC ----
// (mssql busca por defecto "SQL Server Native Client 11.0", que ya casi nadie tiene)
const DRIVERS_ODBC = [
  'ODBC Driver 18 for SQL Server',
  'ODBC Driver 17 for SQL Server',
  'SQL Server Native Client 11.0',
  'SQL Server'
];
let driverListo = null;

function cadenaWindows(driver, baseDatos) {
  const o = cfg.config.options;
  return (
    `Driver={${driver}};Server=${cfg.config.server};Database=${baseDatos};Trusted_Connection=yes;` +
    `Encrypt=${o.encrypt ? 'yes' : 'no'};TrustServerCertificate=${o.trustServerCertificate ? 'yes' : 'no'};`
  );
}

function prepararWindows() {
  if (!cfg || cfg.driver !== 'msnodesqlv8') return Promise.resolve();
  if (driverListo) return driverListo;
  const msnodesql = require('msnodesqlv8');
  const candidatos = process.env.DB_ODBC_DRIVER ? [process.env.DB_ODBC_DRIVER] : DRIVERS_ODBC;
  driverListo = (async () => {
    const errores = [];
    for (const d of candidatos) {
      const err = await new Promise((resolve) =>
        msnodesql.open({ conn_str: cadenaWindows(d, 'master'), conn_timeout: 10 }, (e, con) => {
          if (con) con.close(() => {});
          resolve(e);
        })
      );
      if (!err) {
        cfg.odbc = d;
        return d;
      }
      const m = Array.isArray(err) ? err.map((x) => x.message).join(' | ') : err.message || String(err);
      errores.push(`${d}: ${m}`);
    }
    driverListo = null; // permite reintentar más tarde
    throw new Error('No se pudo conectar con autenticación de Windows. ' + errores.join(' || '));
  })();
  return driverListo;
}

/** Config para un pool nuevo (agrega la cadena ODBC si es autenticación de Windows). */
function configPara(extra = {}) {
  const c = { ...cfg.config, ...extra };
  if (cfg.driver === 'msnodesqlv8') c.connectionString = cadenaWindows(cfg.odbc, c.database);
  return c;
}

/** Abre un pool nuevo e independiente (lo usan init-db y las operaciones suplantadas). */
async function nuevoPool(extra) {
  if (!cfg) throw new Error('No hay base de datos configurada (modo demo).');
  await prepararWindows();
  return new sql.ConnectionPool(configPara(extra)).connect();
}

// ---- Pool compartido de la web ----
let poolPromise = null;

function getPool() {
  if (!cfg) return Promise.reject(new Error('No hay base de datos configurada (modo demo).'));
  if (!poolPromise) {
    poolPromise = nuevoPool()
      .then((p) => {
        p.on('error', (err) => {
          estado.conectado = false;
          estado.error = err.message;
        });
        estado.conectado = true;
        estado.error = null;
        return p;
      })
      .catch((err) => {
        poolPromise = null; // se reintenta en la próxima petición
        estado.conectado = false;
        estado.error = err.message;
        throw err;
      });
  }
  return poolPromise;
}

function cargarParametros(request, params = []) {
  for (const [nombre, tipo, valor] of params) {
    request.input(nombre, tipo, valor === undefined ? null : valor);
  }
  return request;
}

/** Ejecuta un lote T-SQL con la cuenta de la web (dbo). */
async function consultar(texto, params = []) {
  const pool = await getPool();
  return cargarParametros(pool.request(), params).query(texto);
}

/** Ejecuta un lote con una conexión propia que se cierra al terminar. */
async function consultarAislado(cuerpo, params = []) {
  const conexion = await nuevoPool({ pool: { max: 1, min: 0 } });
  try {
    return await cargarParametros(conexion.request(), params).query(cuerpo);
  } finally {
    await conexion.close().catch(() => {});
  }
}

// Usuarios de BD que la web puede "suplantar" para demostrar RBAC y RLS
const USUARIOS_PERMITIDOS = /^(usr_ventas_demo|usr_soporte_demo|usr_lectura_demo|tec_\d{1,4})$/;

/**
 * Ejecuta un lote como otro usuario de la BD (EXECUTE AS USER ... REVERT).
 * Usa una conexión propia, así el contexto suplantado nunca vuelve al pool compartido.
 */
async function consultarComo(usuario, cuerpo, params = []) {
  if (!USUARIOS_PERMITIDOS.test(usuario)) throw new Error('Usuario de BD no permitido: ' + usuario);
  return consultarAislado(`EXECUTE AS USER = @__UsuarioBD;\n${cuerpo}\nREVERT;`, [
    ...params,
    ['__UsuarioBD', sql.NVarChar(128), usuario]
  ]);
}

module.exports = { sql, cfg, estado, getPool, nuevoPool, consultar, consultarComo, consultarAislado };
