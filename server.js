// =========================================================================
// ClaroBD Web - Servidor Node.js + Express
// Proyecto Final Base de Datos II - UNAM (Moquegua)
// =========================================================================
require('dotenv').config();
const path = require('path');
const express = require('express');
const db = require('./src/db');

const repo = db.estado.modo === 'sql' ? require('./src/repo-sql') : require('./src/repo-demo');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  next();
});
// "no-cache": el navegador siempre revisa si hay una versión nueva (útil tras cada despliegue)
app.use(express.static(path.join(__dirname, 'public'), { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

// ------------------------------------------------------------- validación
class ErrorEntrada extends Error {
  constructor(msg) {
    super(msg);
    this.status = 400;
  }
}
const entero = (v, campo, { opcional = false, min = 1 } = {}) => {
  if (opcional && (v === undefined || v === null || v === '')) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw new ErrorEntrada(`"${campo}" debe ser un número entero válido.`);
  return n;
};
const decimal = (v, campo, { min = 0 } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) throw new ErrorEntrada(`"${campo}" debe ser un número mayor o igual a ${min}.`);
  return Math.round(n * 100) / 100;
};
const texto = (v, campo, { max, opcional = false } = {}) => {
  const s = String(v ?? '').trim();
  if (!s) {
    if (opcional) return null;
    throw new ErrorEntrada(`"${campo}" es obligatorio.`);
  }
  if (max && s.length > max) throw new ErrorEntrada(`"${campo}" admite como máximo ${max} caracteres.`);
  return s;
};

// Traduce errores de SQL Server a mensajes claros en español
function traducirError(err) {
  const num = err.number ?? err.originalError?.info?.number;
  // quita prefijos del driver como "[Microsoft][ODBC Driver 18 for SQL Server][SQL Server]"
  const original = String(err.message || err).replace(/^(\[[^\]]*\]\s*)+/, '');
  if (err.status && !num) return { status: err.status, error: original };
  if (num >= 50000 && num < 60000) return { status: err.status || 400, error: original, codigo: num };
  switch (num) {
    case 229:
    case 230:
    case 262:
      return { status: 403, error: 'Permiso denegado: el rol de base de datos no tiene ese permiso.', codigo: num, detalle: original };
    case 547:
      return { status: 400, error: 'El dato no cumple una restricción de la base (CHECK o llave foránea).', codigo: num, detalle: original };
    case 2601:
    case 2627:
      return { status: 409, error: 'Ya existe un registro con ese valor único.', codigo: num, detalle: original };
    case 8114:
    case 245:
      return { status: 400, error: 'Tipo de dato inválido.', codigo: num, detalle: original };
    case 15517:
    case 15404:
      return {
        status: 400,
        error: 'Ese técnico no tiene usuario en la base de datos. Ejecuta sql/05_Extras_Web_ClaroBD.sql para crearlo.',
        codigo: num,
        detalle: original
      };
  }
  if (['ESOCKET', 'ELOGIN', 'ETIMEOUT', 'ECONNCLOSED', 'ENOTOPEN', 'EINSTLOOKUP'].includes(err.code)) {
    return { status: 503, error: 'No se pudo conectar con SQL Server.', detalle: original };
  }
  return { status: err.status || 500, error: original, codigo: num };
}

const ruta = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    const { status, ...cuerpo } = traducirError(err);
    if (status >= 500) console.error('[error]', req.method, req.originalUrl, err.message);
    res.status(status).json(cuerpo);
  }
};

// ------------------------------------------------------------- estado
app.get('/api/estado', async (req, res) => {
  const e = db.estado;
  if (e.modo === 'sql') {
    try {
      await db.getPool();
    } catch (_) {
      /* el error queda en db.estado */
    }
  }
  res.json({
    modo: e.modo,
    conectado: e.modo === 'demo' ? true : e.conectado,
    servidor: e.modo === 'sql' ? e.servidor : null,
    baseDatos: e.modo === 'sql' ? e.baseDatos : 'ClaroBD (demo en memoria)',
    driver: e.driver,
    error: e.error
  });
});
app.get('/api/salud', (req, res) => res.json({ ok: true }));

// ------------------------------------------------------------- catálogos
app.get('/api/catalogos', ruta(() => repo.catalogos()));

// ------------------------------------------------------------- cliente
app.get('/api/clientes/:id', ruta((req) => repo.datosCliente(entero(req.params.id, 'IdCliente'))));

app.post(
  '/api/pagos',
  ruta((req) =>
    repo.aplicarPago({
      idFactura: entero(req.body.idFactura, 'Factura'),
      idMetodoPago: entero(req.body.idMetodoPago, 'Método de pago'),
      monto: decimal(req.body.monto, 'Monto', { min: 0.01 })
    })
  )
);

app.post(
  '/api/reclamos',
  ruta((req) =>
    repo.crearReclamo({
      idCliente: entero(req.body.idCliente, 'Cliente'),
      motivo: texto(req.body.motivo, 'Motivo', { max: 100 }),
      descripcion: texto(req.body.descripcion, 'Descripción', { max: 500 })
    })
  )
);

// ------------------------------------------------------------- ventas (rol_ventas)
app.post(
  '/api/clientes',
  ruta((req) => {
    const dni = texto(req.body.dni, 'DNI', { max: 8 });
    if (!/^\d{8}$/.test(dni)) throw new ErrorEntrada('El DNI debe tener 8 dígitos numéricos.');
    const correo = texto(req.body.correo, 'Correo', { max: 120, opcional: true });
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new ErrorEntrada('El correo no es válido.');
    return repo.registrarCliente({
      dni,
      nombres: texto(req.body.nombres, 'Nombres', { max: 120 }),
      numeroCelular: texto(req.body.numeroCelular, 'Celular', { max: 15 }),
      correo
    });
  })
);

app.get('/api/ventas/siguiente-factura', ruta(() => repo.siguienteFactura()));
app.get('/api/ventas', ruta(() => repo.ventasRecientes()));

app.post(
  '/api/ventas',
  ruta((req) =>
    repo.procesarVenta({
      idCliente: entero(req.body.idCliente, 'Cliente'),
      idEmpleado: entero(req.body.idEmpleado, 'Asesor'),
      idEquipo: entero(req.body.idEquipo, 'Equipo', { opcional: true }),
      idPlan: entero(req.body.idPlan, 'Plan', { opcional: true }),
      idPromocion: entero(req.body.idPromocion, 'Promoción', { opcional: true }),
      numeroFactura: texto(req.body.numeroFactura, 'N° de factura', { max: 25 })
    })
  )
);

app.post(
  '/api/contratos',
  ruta((req) =>
    repo.activarContrato({
      idCliente: entero(req.body.idCliente, 'Cliente'),
      idPlan: entero(req.body.idPlan, 'Plan'),
      idPromocion: entero(req.body.idPromocion, 'Promoción', { opcional: true })
    })
  )
);

// ------------------------------------------------------------- soporte (rol_soporte + RLS)
app.get('/api/soporte/:idTecnico/reclamos', ruta((req) => repo.reclamosTecnico(entero(req.params.idTecnico, 'Técnico'))));

app.post(
  '/api/soporte/reclamos/:idReclamo/estado',
  ruta((req) => {
    const estado = texto(req.body.estado, 'Estado', { max: 20 });
    if (!['ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO'].includes(estado)) throw new ErrorEntrada('Estado no válido.');
    return repo.cambiarEstadoReclamo({
      idReclamo: entero(req.params.idReclamo, 'Reclamo'),
      idTecnico: entero(req.body.idTecnico, 'Técnico'),
      estado
    });
  })
);

// ------------------------------------------------------------- supervisor
app.get('/api/supervisor', ruta(() => repo.resumenSupervisor()));

app.post(
  '/api/equipos',
  ruta((req) =>
    repo.agregarEquipo({
      marca: texto(req.body.marca, 'Marca', { max: 60 }),
      modelo: texto(req.body.modelo, 'Modelo', { max: 80 }),
      precio: decimal(req.body.precio, 'Precio'),
      stock: entero(req.body.stock, 'Stock', { min: 0 })
    })
  )
);

app.post(
  '/api/equipos/:id/stock',
  ruta((req) =>
    repo.sumarStock({
      idEquipo: entero(req.params.id, 'Equipo'),
      cantidad: entero(req.body.cantidad, 'Cantidad')
    })
  )
);

app.post(
  '/api/planes',
  ruta((req) =>
    repo.agregarPlan({
      nombrePlan: texto(req.body.nombrePlan, 'Nombre del plan', { max: 80 }),
      precioPlan: decimal(req.body.precioPlan, 'Tarifa'),
      datosGB: entero(req.body.datosGB, 'Datos (GB)', { min: 0 })
    })
  )
);

app.post(
  '/api/pruebas/:tipo',
  ruta((req) => {
    const tipo = req.params.tipo;
    if (!['permiso-denegado', 'trigger-borrado', 'deny-auditoria', 'rls'].includes(tipo)) throw new ErrorEntrada('Prueba desconocida.');
    const necesitaCliente = tipo === 'permiso-denegado' || tipo === 'trigger-borrado';
    return repo.prueba(tipo, { idCliente: necesitaCliente ? entero(req.body.idCliente, 'Cliente') : null });
  })
);

// Solo en modo demo: volver a los datos iniciales
app.post(
  '/api/demo/reiniciar',
  ruta(() => {
    if (repo.modo !== 'demo') throw new ErrorEntrada('Solo disponible en modo demo.');
    repo.reiniciar();
    return { ok: true };
  })
);

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  const e = db.estado;
  console.log(`ClaroBD Web lista en http://localhost:${PORT}`);
  console.log(
    e.modo === 'sql'
      ? `Modo SQL Server -> ${e.servidor} / ${e.baseDatos} (driver ${e.driver})`
      : 'MODO DEMO: no hay DB_SERVER configurado, se usan datos de ejemplo en memoria.'
  );
});
