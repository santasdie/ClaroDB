// =========================================================================
// Crea ClaroBD en un SQL Server vacío ejecutando los scripts de la carpeta sql/
// (01 estructura y datos, 02 funciones/SP/triggers, 03 seguridad/RLS/índices,
//  05 extras para la web). El 04 (backups) NO se ejecuta: es para hacerlo a mano.
//
// Uso:   npm run init-db              (usa las variables del archivo .env)
//        npm run init-db -- --forzar  (borra y vuelve a crear ClaroBD si ya existe)
//
// Si el servidor es Linux (Docker / Railway) cambia automáticamente las rutas
// C:\SQLData\ por /var/opt/mssql/data/ y omite xp_create_subdir.
// =========================================================================
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { cfg, nuevoPool } = require('../src/db');

const ARCHIVOS = [
  '01_Estructura_y_Datos_ClaroBD.sql',
  '02_Funciones_SP_y_Triggers_ClaroBD.sql',
  '03_Seguridad_RLS_e_Indices_ClaroBD.sql',
  '05_Extras_Web_ClaroBD.sql'
];
const forzar = process.argv.includes('--forzar');

function dividirEnLotes(texto) {
  return texto
    .replace(/^\uFEFF/, '')
    .split(/^\s*GO\s*;?\s*$/im)
    .map((l) => l.trim())
    .filter((l) => l && !/^(--[^\n]*\s*)+$/.test(l));
}

function adaptarParaLinux(lote, dirDatos) {
  return lote
    .replace(/^\s*EXEC\s+master\.sys\.xp_create_subdir[^\n]*$/gim, '-- (omitido en Linux) xp_create_subdir')
    .replace(/N'C:\\SQLData\\/gi, `N'${dirDatos}`)
    .replace(/N'C:\\SQLBackups\\/gi, `N'${dirDatos}`);
}

function abrir(baseDatos) {
  return nuevoPool({ database: baseDatos, requestTimeout: 180000, pool: { max: 1, min: 0 } });
}

async function main() {
  if (!cfg) {
    console.error('Falta DB_SERVER en el archivo .env (o en las variables de entorno).');
    process.exit(1);
  }
  const nombreBD = cfg.config.database || 'ClaroBD';
  console.log(`Conectando a ${cfg.config.server} (base master)...`);
  let pool = await abrir('master');

  const info = await pool.request().query(`
    SELECT host_platform AS Plataforma, CAST(SERVERPROPERTY('ProductVersion') AS VARCHAR(30)) AS Version,
           CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS NVARCHAR(400)) AS DirDatos,
           DB_ID(N'${nombreBD.replace(/'/g, "''")}') AS IdBD
    FROM sys.dm_os_host_info;`);
  const { Plataforma, Version, DirDatos, IdBD } = info.recordset[0];
  const esLinux = /linux/i.test(Plataforma);
  const dirDatos = process.env.DB_DATA_DIR || (DirDatos || '/var/opt/mssql/data/').replace(/\/?$/, '/');
  console.log(`SQL Server ${Version} en ${Plataforma}.`);

  if (IdBD !== null && !forzar) {
    console.error(
      `\nLa base "${nombreBD}" YA EXISTE en este servidor. No se tocó nada.\n` +
        'Si quieres borrarla y crearla de nuevo, ejecuta:  npm run init-db -- --forzar'
    );
    await pool.close();
    process.exit(1);
  }

  for (const archivo of ARCHIVOS) {
    const ruta = path.join(process.env.SQL_DIR || path.join(__dirname, '..', 'sql'), archivo);
    const lotes = dividirEnLotes(fs.readFileSync(ruta, 'utf8'));
    console.log(`\n> ${archivo} (${lotes.length} lotes)`);
    for (let i = 0; i < lotes.length; i++) {
      let lote = esLinux ? adaptarParaLinux(lotes[i], dirDatos) : lotes[i];

      // "USE X" => abrir una conexión nueva directamente sobre esa base
      const use = /^USE\s+\[?(\w+)\]?\s*;?$/i.exec(lote);
      if (use) {
        await pool.close();
        pool = await abrir(use[1]);
        continue;
      }
      try {
        await pool.request().batch(lote);
        process.stdout.write('.');
      } catch (err) {
        console.error(`\n  Error en el lote ${i + 1}: ${err.message}`);
        console.error('  ---\n' + lote.split('\n').slice(0, 6).join('\n') + '\n  ...');
        await pool.close();
        process.exit(1);
      }
    }
  }
  await pool.close();
  console.log(`\n\nListo: ${nombreBD} creada con tablas, datos, funciones, SP, triggers, roles, RLS e índices.`);
}

main().catch((err) => {
  console.error('\nNo se pudo inicializar la base:', err.message);
  process.exit(1);
});
