// =========================================================================
// MODO DEMO: copia en memoria de ClaroBD (estado tras ejecutar los scripts 01-03 y 05).
// Imita las reglas de los SP, funciones y triggers para que la web funcione
// aunque no haya un SQL Server conectado. Los cambios se pierden al reiniciar.
// =========================================================================
// Hora de Perú (UTC-5, sin horario de verano), guardada "tal cual" como hace SYSDATETIME()
const ahora = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString();
const hoy = () => ahora().slice(0, 10);
const r2 = (n) => Math.round(n * 100) / 100;

function errorSQL(numero, mensaje, status = 400) {
  const e = new Error(mensaje);
  e.number = numero;
  e.status = status;
  return e;
}

function datosIniciales() {
  const f = '2026-12-17T18:30:00.000Z';
  return {
    tiendas: [
      { IdTienda: 1, NombreTienda: 'CAC Ilo Centro', Direccion: 'Jr. Zepita 450', Ciudad: 'Ilo', Estado: true },
      { IdTienda: 2, NombreTienda: 'CAC Moquegua Plaza', Direccion: 'Av. Balta 320', Ciudad: 'Moquegua', Estado: true }
    ],
    empleados: [
      { IdEmpleado: 1, IdTienda: 1, Dni: '45127890', NombreCompleto: 'Carlos Mendoza Quispe', Cargo: 'Asesor Comercial', Estado: true },
      { IdEmpleado: 2, IdTienda: 2, Dni: '46981234', NombreCompleto: 'Valeria Mamani Flores', Cargo: 'Ejecutiva de Ventas', Estado: true }
    ],
    equipos: [
      { IdEquipo: 1, Marca: 'Samsung', Modelo: 'Galaxy A55 5G', Precio: 1499.0, Stock: 15 },
      { IdEquipo: 2, Marca: 'Xiaomi', Modelo: 'Redmi Note 13', Precio: 899.0, Stock: 19 },
      { IdEquipo: 3, Marca: 'Apple', Modelo: 'iPhone 15', Precio: 3699.0, Stock: 8 }
    ],
    planes: [
      { IdPlan: 1, NombrePlan: 'Claro Max 69.90', PrecioPlan: 69.9, DatosGB: 90 },
      { IdPlan: 2, NombrePlan: 'Claro Max 95.90', PrecioPlan: 95.9, DatosGB: 140 },
      { IdPlan: 3, NombrePlan: 'Fibra Claro 200 Mbps', PrecioPlan: 79.0, DatosGB: 0 }
    ],
    promociones: [
      { IdPromocion: 1, IdPlan: 1, NombrePromocion: 'Portabilidad 20% Dscto', Descuento: 20, FechaInicio: '2026-01-01', FechaFin: '2026-12-31' },
      { IdPromocion: 2, IdPlan: 2, NombrePromocion: 'Promo Full Datos', Descuento: 15, FechaInicio: '2026-01-01', FechaFin: '2026-12-31' }
    ],
    metodosPago: [
      { IdMetodoPago: 1, TipoPago: 'Tarjeta Credito', Banco: 'BCP' },
      { IdMetodoPago: 2, TipoPago: 'Yape / Efectivo', Banco: null }
    ],
    tecnicos: [
      { IdTecnico: 1, Nombre: 'Luis Choquehuanca', Especialidad: 'Redes y Fibra Optica', ZonaAsignada: 'Ilo', Disponibilidad: true },
      { IdTecnico: 2, Nombre: 'Rosa Condori Apaza', Especialidad: 'Soporte Tecnico Movil', ZonaAsignada: 'Moquegua', Disponibilidad: true }
    ],
    clientes: [
      { IdCliente: 1, Dni: '71234567', Nombres: 'Diego Herrera Salas', NumeroCelular: '987654321', Correo: 'diego.herrera@mail.com', FechaRegistro: f },
      { IdCliente: 2, Dni: '72345678', Nombres: 'Lucia Paredes Nina', NumeroCelular: '986112233', Correo: 'lucia.paredes@mail.com', FechaRegistro: f },
      { IdCliente: 3, Dni: '74112233', Nombres: 'Camila Vargas Soto', NumeroCelular: '984332211', Correo: 'camila@mail.com', FechaRegistro: f }
    ],
    contratos: [
      { IdContrato: 1, IdCliente: 1, IdPlan: 1, IdPromocion: 1, FechaInicio: '2026-11-10', Estado: 'ACTIVO' },
      { IdContrato: 2, IdCliente: 2, IdPlan: 3, IdPromocion: null, FechaInicio: '2026-12-01', Estado: 'ACTIVO' },
      { IdContrato: 3, IdCliente: 3, IdPlan: 1, IdPromocion: 1, FechaInicio: '2026-12-17', Estado: 'ACTIVO' }
    ],
    ventas: [
      { IdVenta: 1, IdCliente: 1, IdEmpleado: 1, IdEquipo: 1, IdPlan: 1, FechaVenta: f, TotalVenta: 1568.9, Estado: 'COMPLETADA' },
      { IdVenta: 2, IdCliente: 2, IdEmpleado: 2, IdEquipo: 2, IdPlan: 3, FechaVenta: f, TotalVenta: 978.0, Estado: 'COMPLETADA' },
      { IdVenta: 3, IdCliente: 3, IdEmpleado: 1, IdEquipo: 2, IdPlan: null, FechaVenta: f, TotalVenta: 899.0, Estado: 'COMPLETADA' }
    ],
    facturas: [
      { IdFactura: 1, IdVenta: 1, IdContrato: 1, NumeroFactura: 'F001-00000101', FechaEmision: f, MontoTotal: 1568.9, EstadoPago: 'PAGADA' },
      { IdFactura: 2, IdVenta: 2, IdContrato: 2, NumeroFactura: 'F001-00000102', FechaEmision: f, MontoTotal: 978.0, EstadoPago: 'PENDIENTE' },
      { IdFactura: 3, IdVenta: 3, IdContrato: null, NumeroFactura: 'F001-00000201', FechaEmision: f, MontoTotal: 899.0, EstadoPago: 'PAGADA' }
    ],
    pagos: [
      { IdPago: 1, IdFactura: 1, IdMetodoPago: 1, FechaPago: f, Monto: 1568.9 },
      { IdPago: 2, IdFactura: 3, IdMetodoPago: 2, FechaPago: f, Monto: 899.0 }
    ],
    reclamos: [
      { IdReclamo: 1, IdCliente: 1, IdTecnico: 1, FechaReclamo: f, Motivo: 'Facturacion', Descripcion: 'Cobro adicional en recibo del mes', Estado: 'EN_ATENCION' }
    ],
    auditoria: [
      { IdAuditoria: 1, IdReclamo: 1, EstadoAnterior: 'ABIERTO', EstadoNuevo: 'EN_ATENCION', IdTecnicoAnterior: 2, IdTecnicoNuevo: 1, UsuarioSQL: 'sa', FechaCambio: f }
    ],
    usuariosTecnico: ['tec_1', 'tec_2']
  };
}

let db = datosIniciales();
const sigId = (lista, campo) => lista.reduce((m, x) => Math.max(m, x[campo]), 0) + 1;

// ---- funciones (equivalentes a las de T-SQL)
function fnPrecioConPromocion(precioBase, idPromocion, fecha = hoy()) {
  if (precioBase == null || precioBase < 0) return 0;
  const p = db.promociones.find((x) => x.IdPromocion === idPromocion && fecha >= x.FechaInicio && fecha <= x.FechaFin);
  return Math.max(0, r2(precioBase * (1 - (p ? p.Descuento : 0) / 100)));
}
function fnSaldo(idFactura) {
  const f = db.facturas.find((x) => x.IdFactura === idFactura);
  if (!f) return 0;
  const pagado = db.pagos.filter((p) => p.IdFactura === idFactura).reduce((s, p) => s + p.Monto, 0);
  return Math.max(0, r2(f.MontoTotal - pagado));
}
function fnResumenVentas(idCliente) {
  return db.ventas
    .filter((v) => v.IdCliente === idCliente)
    .map((v) => {
      const c = db.clientes.find((x) => x.IdCliente === v.IdCliente);
      const e = db.empleados.find((x) => x.IdEmpleado === v.IdEmpleado);
      const t = db.tiendas.find((x) => x.IdTienda === e.IdTienda);
      const eq = db.equipos.find((x) => x.IdEquipo === v.IdEquipo);
      const pl = db.planes.find((x) => x.IdPlan === v.IdPlan);
      return {
        IdVenta: v.IdVenta,
        FechaVenta: v.FechaVenta,
        Cliente: c.Nombres,
        Asesor: e.NombreCompleto,
        Tienda: t.NombreTienda,
        Equipo: eq ? `${eq.Marca} ${eq.Modelo}` : 'Solo Plan',
        PlanContratado: pl ? pl.NombrePlan : 'Sin Plan',
        TotalVenta: v.TotalVenta,
        Estado: v.Estado
      };
    })
    .sort((a, b) => b.IdVenta - a.IdVenta);
}
const clienteDeFactura = (f) => {
  const v = db.ventas.find((x) => x.IdVenta === f.IdVenta);
  const c = db.contratos.find((x) => x.IdContrato === f.IdContrato);
  return v ? v.IdCliente : c ? c.IdCliente : null;
};

// ---- operaciones (mismas firmas que repo-sql.js)
async function catalogos() {
  return {
    equipos: db.equipos.map((x) => ({ ...x })),
    planes: db.planes.map((x) => ({ ...x })),
    promociones: db.promociones.map((p) => {
      const pl = db.planes.find((x) => x.IdPlan === p.IdPlan);
      return {
        ...p,
        NombrePlan: pl ? pl.NombrePlan : null,
        Vigente: hoy() >= p.FechaInicio && hoy() <= p.FechaFin,
        PrecioConPromo: pl ? fnPrecioConPromocion(pl.PrecioPlan, p.IdPromocion) : null
      };
    }),
    metodosPago: db.metodosPago.map((x) => ({ ...x })),
    empleados: db.empleados
      .filter((e) => e.Estado)
      .map((e) => ({ ...e, NombreTienda: db.tiendas.find((t) => t.IdTienda === e.IdTienda).NombreTienda })),
    tecnicos: db.tecnicos.map((x) => ({ ...x })),
    clientes: db.clientes.map((x) => ({ ...x }))
  };
}

async function datosCliente(idCliente) {
  const cliente = db.clientes.find((c) => c.IdCliente === idCliente);
  if (!cliente) throw errorSQL(0, 'El cliente no existe.', 404);
  const facturas = db.facturas
    .filter((f) => clienteDeFactura(f) === idCliente)
    .map((f) => ({ ...f, Saldo: fnSaldo(f.IdFactura), Origen: f.IdVenta ? 'Venta' : 'Contrato' }))
    .sort((a, b) => b.IdFactura - a.IdFactura);
  const contratos = db.contratos
    .filter((c) => c.IdCliente === idCliente)
    .map((c) => {
      const p = db.planes.find((x) => x.IdPlan === c.IdPlan);
      const pr = db.promociones.find((x) => x.IdPromocion === c.IdPromocion);
      return {
        IdContrato: c.IdContrato,
        NombrePlan: p.NombrePlan,
        DatosGB: p.DatosGB,
        NombrePromocion: pr ? pr.NombrePromocion : null,
        FechaInicio: c.FechaInicio,
        Estado: c.Estado,
        PrecioMensual: fnPrecioConPromocion(p.PrecioPlan, c.IdPromocion, c.FechaInicio)
      };
    })
    .sort((a, b) => b.IdContrato - a.IdContrato);
  const reclamos = db.reclamos
    .filter((r) => r.IdCliente === idCliente)
    .map((r) => ({ ...r, Tecnico: (db.tecnicos.find((t) => t.IdTecnico === r.IdTecnico) || {}).Nombre || null }))
    .sort((a, b) => b.IdReclamo - a.IdReclamo);
  return { cliente: { ...cliente }, facturas, compras: fnResumenVentas(idCliente), contratos, reclamos };
}

async function aplicarPago({ idFactura, idMetodoPago, monto }) {
  if (monto == null || monto <= 0) throw errorSQL(51030, 'El monto debe ser mayor que cero.');
  const f = db.facturas.find((x) => x.IdFactura === idFactura);
  if (!f) throw errorSQL(51031, 'La factura no existe.');
  if (['PAGADA', 'ANULADA'].includes(f.EstadoPago)) throw errorSQL(51032, 'La factura ya esta pagada o anulada.');
  if (!db.metodosPago.some((m) => m.IdMetodoPago === idMetodoPago)) throw errorSQL(51033, 'El metodo de pago no existe.');
  if (monto > fnSaldo(idFactura)) throw errorSQL(51034, 'El monto supera el saldo pendiente.');
  db.pagos.push({ IdPago: sigId(db.pagos, 'IdPago'), IdFactura: idFactura, IdMetodoPago: idMetodoPago, FechaPago: ahora(), Monto: r2(monto) });
  if (fnSaldo(idFactura) === 0) f.EstadoPago = 'PAGADA'; // trg_PAGOS_ValidarYActualizar
  return { SaldoRestante: fnSaldo(idFactura), EstadoFactura: f.EstadoPago };
}

async function crearReclamo({ idCliente, motivo, descripcion }) {
  if (!db.clientes.some((c) => c.IdCliente === idCliente)) throw errorSQL(51050, 'El cliente no existe.');
  const abiertos = (id) => db.reclamos.filter((r) => r.IdTecnico === id && ['ABIERTO', 'EN_ATENCION'].includes(r.Estado)).length;
  const tec = db.tecnicos.filter((t) => t.Disponibilidad).sort((a, b) => abiertos(a.IdTecnico) - abiertos(b.IdTecnico) || a.IdTecnico - b.IdTecnico)[0];
  const nuevo = {
    IdReclamo: sigId(db.reclamos, 'IdReclamo'),
    IdCliente: idCliente,
    IdTecnico: tec ? tec.IdTecnico : null,
    FechaReclamo: ahora(),
    Motivo: motivo,
    Descripcion: descripcion,
    Estado: 'ABIERTO'
  };
  db.reclamos.push(nuevo);
  return { IdReclamo: nuevo.IdReclamo, IdTecnico: nuevo.IdTecnico, Tecnico: tec ? tec.Nombre : null };
}

async function registrarCliente({ dni, nombres, numeroCelular, correo }) {
  if (!/^\d{8}$/.test(dni || '')) throw errorSQL(51001, 'El DNI debe tener 8 digitos numericos.');
  if (!String(nombres || '').trim()) throw errorSQL(51002, 'El nombre es obligatorio.');
  if (!String(numeroCelular || '').trim()) throw errorSQL(51003, 'El celular es obligatorio.');
  if (db.clientes.some((c) => c.Dni === dni)) throw errorSQL(51004, 'Ya existe un cliente con ese DNI.');
  const id = sigId(db.clientes, 'IdCliente');
  db.clientes.push({ IdCliente: id, Dni: dni, Nombres: nombres.trim(), NumeroCelular: numeroCelular.trim(), Correo: correo || null, FechaRegistro: ahora() });
  return { IdCliente: id, Mensaje: 'Cliente registrado correctamente.', EjecutadoComo: 'usr_ventas_demo' };
}

async function siguienteFactura() {
  const max = db.facturas.reduce((m, f) => {
    const n = /^F001-(\d+)$/.exec(f.NumeroFactura);
    return n ? Math.max(m, Number(n[1].slice(-8))) : m;
  }, 0);
  return { numeroFactura: 'F001-' + String(max + 1).padStart(8, '0') };
}

async function procesarVenta({ idCliente, idEmpleado, idEquipo, idPlan, idPromocion, numeroFactura }) {
  if (!db.clientes.some((c) => c.IdCliente === idCliente)) throw errorSQL(51020, 'El cliente no existe.');
  if (!db.empleados.some((e) => e.IdEmpleado === idEmpleado && e.Estado)) throw errorSQL(51021, 'El empleado no existe o esta inactivo.');
  if (idEquipo == null && idPlan == null) throw errorSQL(51022, 'Indique al menos un equipo o un plan.');
  if (db.facturas.some((f) => f.NumeroFactura === numeroFactura)) throw errorSQL(51023, 'El numero de factura ya existe.');
  let precioEquipo = 0;
  let equipo = null;
  if (idEquipo != null) {
    equipo = db.equipos.find((e) => e.IdEquipo === idEquipo);
    if (!equipo) throw errorSQL(51024, 'El equipo no existe.');
    if (equipo.Stock <= 0) throw errorSQL(51025, 'No hay stock disponible.');
    precioEquipo = equipo.Precio;
  }
  let precioPlan = 0;
  if (idPlan != null) {
    const pl = db.planes.find((p) => p.IdPlan === idPlan);
    if (!pl) throw errorSQL(51026, 'El plan no existe.');
    precioPlan = fnPrecioConPromocion(pl.PrecioPlan, idPromocion);
  }
  const total = r2(precioEquipo + precioPlan);
  const idVenta = sigId(db.ventas, 'IdVenta');
  db.ventas.push({ IdVenta: idVenta, IdCliente: idCliente, IdEmpleado: idEmpleado, IdEquipo: idEquipo, IdPlan: idPlan, FechaVenta: ahora(), TotalVenta: total, Estado: 'COMPLETADA' });
  if (equipo) equipo.Stock -= 1; // trg_VENTAS_ControlarStock
  const idFactura = sigId(db.facturas, 'IdFactura');
  db.facturas.push({ IdFactura: idFactura, IdVenta: idVenta, IdContrato: null, NumeroFactura: numeroFactura, FechaEmision: ahora(), MontoTotal: total, EstadoPago: 'PENDIENTE' });
  return { IdVenta: idVenta, IdFactura: idFactura, Total: total, EjecutadoComo: 'usr_ventas_demo' };
}

async function activarContrato({ idCliente, idPlan, idPromocion }) {
  if (!db.clientes.some((c) => c.IdCliente === idCliente)) throw errorSQL(51010, 'El cliente no existe.');
  const pl = db.planes.find((p) => p.IdPlan === idPlan);
  if (!pl) throw errorSQL(51011, 'El plan no existe.');
  if (idPromocion != null && !db.promociones.some((p) => p.IdPromocion === idPromocion)) throw errorSQL(51012, 'La promocion no existe.');
  const id = sigId(db.contratos, 'IdContrato');
  db.contratos.push({ IdContrato: id, IdCliente: idCliente, IdPlan: idPlan, IdPromocion: idPromocion, FechaInicio: hoy(), Estado: 'ACTIVO' });
  return { IdContrato: id, PrecioMensual: fnPrecioConPromocion(pl.PrecioPlan, idPromocion), EjecutadoComo: 'usr_ventas_demo' };
}

async function ventasRecientes() {
  return db.ventas
    .slice()
    .sort((a, b) => b.IdVenta - a.IdVenta)
    .slice(0, 15)
    .map((v) => {
      const eq = db.equipos.find((x) => x.IdEquipo === v.IdEquipo);
      const pl = db.planes.find((x) => x.IdPlan === v.IdPlan);
      const f = db.facturas.find((x) => x.IdVenta === v.IdVenta);
      return {
        IdVenta: v.IdVenta,
        FechaVenta: v.FechaVenta,
        Cliente: db.clientes.find((c) => c.IdCliente === v.IdCliente).Nombres,
        Asesor: db.empleados.find((e) => e.IdEmpleado === v.IdEmpleado).NombreCompleto,
        Equipo: eq ? `${eq.Marca} ${eq.Modelo}` : '-',
        PlanNombre: pl ? pl.NombrePlan : '-',
        TotalVenta: v.TotalVenta,
        Estado: v.Estado,
        NumeroFactura: f ? f.NumeroFactura : null,
        EstadoPago: f ? f.EstadoPago : null
      };
    });
}

function exigirUsuarioTecnico(idTecnico) {
  const u = `tec_${idTecnico}`;
  if (!db.usuariosTecnico.includes(u)) {
    throw errorSQL(15517, `No existe el usuario de base de datos "${u}".`);
  }
  return u;
}

async function reclamosTecnico(idTecnico) {
  const usuario = exigirUsuarioTecnico(idTecnico);
  const reclamos = db.reclamos // filtro RLS: USER_NAME() = 'tec_' + IdTecnico
    .filter((r) => r.IdTecnico === idTecnico)
    .map((r) => ({ ...r, Cliente: db.clientes.find((c) => c.IdCliente === r.IdCliente).Nombres }))
    .sort((a, b) => b.IdReclamo - a.IdReclamo);
  return { usuarioBD: usuario, reclamos, totalEnTabla: db.reclamos.length };
}

async function cambiarEstadoReclamo({ idReclamo, idTecnico, estado }) {
  const usuario = exigirUsuarioTecnico(idTecnico);
  const r = db.reclamos.find((x) => x.IdReclamo === idReclamo && x.IdTecnico === idTecnico); // RLS
  if (!r) throw errorSQL(51040, 'El reclamo no existe.');
  if (!db.tecnicos.some((t) => t.IdTecnico === idTecnico)) throw errorSQL(51041, 'El tecnico no existe.');
  if (!['ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO'].includes(estado)) throw errorSQL(51042, 'Estado de reclamo no valido.');
  if (r.Estado !== estado) {
    // trg_RECLAMOS_AuditarCambio
    db.auditoria.push({
      IdAuditoria: sigId(db.auditoria, 'IdAuditoria'),
      IdReclamo: r.IdReclamo,
      EstadoAnterior: r.Estado,
      EstadoNuevo: estado,
      IdTecnicoAnterior: r.IdTecnico,
      IdTecnicoNuevo: idTecnico,
      UsuarioSQL: 'web_demo',
      FechaCambio: ahora()
    });
  }
  r.Estado = estado;
  return { EstadoActual: estado, FilasAfectadas: 1, EjecutadoComo: usuario };
}

async function resumenSupervisor() {
  const kpis = {
    Equipos: db.equipos.length,
    UnidadesStock: db.equipos.reduce((s, e) => s + e.Stock, 0),
    Clientes: db.clientes.length,
    ContratosActivos: db.contratos.filter((c) => c.Estado === 'ACTIVO').length,
    TotalVendido: r2(db.ventas.filter((v) => v.Estado === 'COMPLETADA').reduce((s, v) => s + v.TotalVenta, 0)),
    TotalCobrado: r2(db.pagos.reduce((s, p) => s + p.Monto, 0)),
    FacturasPagadas: db.facturas.filter((f) => f.EstadoPago === 'PAGADA').length,
    FacturasPendientes: db.facturas.filter((f) => f.EstadoPago === 'PENDIENTE').length,
    ReclamosAbiertos: db.reclamos.filter((r) => ['ABIERTO', 'EN_ATENCION'].includes(r.Estado)).length,
    CambiosAuditados: db.auditoria.length
  };
  const facturasPendientes = db.facturas
    .filter((f) => f.EstadoPago === 'PENDIENTE')
    .map((f) => {
      const c = db.clientes.find((x) => x.IdCliente === clienteDeFactura(f));
      return { IdFactura: f.IdFactura, NumeroFactura: f.NumeroFactura, Dni: c.Dni, Nombres: c.Nombres, MontoTotal: f.MontoTotal, EstadoPago: f.EstadoPago, Saldo: fnSaldo(f.IdFactura), FechaEmision: f.FechaEmision };
    })
    .sort((a, b) => b.IdFactura - a.IdFactura);
  const archivos = [
    { Filegroup: 'PRIMARY', Archivo: 'ClaroBD_Primary', Ruta: '(modo demo)', Tipo: 'ROWS', TamanoMB: 16, Estado: 'ONLINE' },
    { Filegroup: 'LOG', Archivo: 'ClaroBD_Log', Ruta: '(modo demo)', Tipo: 'LOG', TamanoMB: 16, Estado: 'ONLINE' },
    { Filegroup: 'FG_CATALOGOS', Archivo: 'ClaroBD_Catalogos', Ruta: '(modo demo)', Tipo: 'ROWS', TamanoMB: 16, Estado: 'ONLINE' },
    { Filegroup: 'FG_OPERACIONES', Archivo: 'ClaroBD_Operaciones', Ruta: '(modo demo)', Tipo: 'ROWS', TamanoMB: 32, Estado: 'ONLINE' }
  ];
  const t = (n, fg, filas) => ({ Tabla: n, Filegroup: fg, Filas: filas });
  const tablas = [
    t('EMPLEADOS', 'FG_CATALOGOS', db.empleados.length),
    t('EQUIPOS', 'FG_CATALOGOS', db.equipos.length),
    t('METODO_PAGO', 'FG_CATALOGOS', db.metodosPago.length),
    t('PLANES', 'FG_CATALOGOS', db.planes.length),
    t('PROMOCIONES', 'FG_CATALOGOS', db.promociones.length),
    t('TECNICOS', 'FG_CATALOGOS', db.tecnicos.length),
    t('TIENDAS', 'FG_CATALOGOS', db.tiendas.length),
    t('AUDITORIA_RECLAMOS', 'FG_OPERACIONES', db.auditoria.length),
    t('CLIENTES', 'FG_OPERACIONES', db.clientes.length),
    t('CONTRATOS_PLAN', 'FG_OPERACIONES', db.contratos.length),
    t('FACTURAS', 'FG_OPERACIONES', db.facturas.length),
    t('PAGOS', 'FG_OPERACIONES', db.pagos.length),
    t('RECLAMOS', 'FG_OPERACIONES', db.reclamos.length),
    t('VENTAS', 'FG_OPERACIONES', db.ventas.length)
  ];
  return {
    kpis,
    facturasPendientes,
    auditoria: db.auditoria.slice().sort((a, b) => b.IdAuditoria - a.IdAuditoria),
    archivos,
    info: { BaseDatos: 'ClaroBD (demo)', ModeloRecuperacion: 'FULL', Version: 'en memoria', Edicion: 'Modo demo' },
    tablas
  };
}

async function agregarEquipo({ marca, modelo, precio, stock }) {
  if (precio < 0) throw errorSQL(547, 'Restricción CHECK: el precio no puede ser negativo.');
  if (stock < 0) throw errorSQL(547, 'Restricción CHECK: el stock no puede ser negativo.');
  const id = sigId(db.equipos, 'IdEquipo');
  db.equipos.push({ IdEquipo: id, Marca: marca, Modelo: modelo, Precio: r2(precio), Stock: stock });
  return { IdEquipo: id };
}

async function sumarStock({ idEquipo, cantidad }) {
  const e = db.equipos.find((x) => x.IdEquipo === idEquipo);
  if (!e) throw errorSQL(51060, 'El equipo no existe.');
  if (e.Stock + cantidad < 0) throw errorSQL(547, 'Restricción CHECK: el stock no puede quedar negativo.');
  e.Stock += cantidad;
  return { IdEquipo: e.IdEquipo, Stock: e.Stock };
}

async function agregarPlan({ nombrePlan, precioPlan, datosGB }) {
  if (precioPlan < 0 || datosGB < 0) throw errorSQL(547, 'Restricción CHECK: precio y datos no pueden ser negativos.');
  const id = sigId(db.planes, 'IdPlan');
  db.planes.push({ IdPlan: id, NombrePlan: nombrePlan, PrecioPlan: r2(precioPlan), DatosGB: datosGB });
  return { IdPlan: id };
}

async function prueba(tipo, { idCliente } = {}) {
  const tieneHistorial = (id) =>
    db.ventas.some((v) => v.IdCliente === id) || db.contratos.some((c) => c.IdCliente === id) || db.reclamos.some((r) => r.IdCliente === id);
  if (tipo === 'permiso-denegado') {
    return { Bloqueado: true, ErrorNum: 229, Mensaje: "The DELETE permission was denied on the object 'CLIENTES', database 'ClaroBD', schema 'dbo'.", Usuario: 'usr_ventas_demo' };
  }
  if (tipo === 'trigger-borrado') {
    if (tieneHistorial(idCliente)) return { Bloqueado: true, ErrorNum: 52004, Mensaje: 'No se puede eliminar un cliente con historial.', Usuario: 'dbo' };
    return { Bloqueado: false, ErrorNum: null, Mensaje: 'El DELETE no fue bloqueado (1 fila(s)). Se revirtió con ROLLBACK.', Usuario: 'dbo' };
  }
  if (tipo === 'deny-auditoria') {
    return { Bloqueado: true, ErrorNum: 229, Mensaje: "The SELECT permission was denied on the object 'AUDITORIA_RECLAMOS', database 'ClaroBD', schema 'dbo'.", Usuario: 'usr_lectura_demo' };
  }
  if (tipo === 'rls') {
    const filas = [
      { Usuario: 'dbo', Rol: 'db_owner (web)', Visibles: db.reclamos.length },
      { Usuario: 'usr_lectura_demo', Rol: 'rol_lectura', Visibles: db.reclamos.length },
      { Usuario: 'usr_soporte_demo', Rol: 'rol_soporte', Visibles: 0 },
      ...db.usuariosTecnico.map((u) => ({ Usuario: u, Rol: 'rol_soporte', Visibles: db.reclamos.filter((r) => `tec_${r.IdTecnico}` === u).length }))
    ];
    return { filas };
  }
  throw errorSQL(0, 'Prueba desconocida.');
}

function reiniciar() {
  db = datosIniciales();
}

module.exports = {
  modo: 'demo',
  catalogos,
  datosCliente,
  aplicarPago,
  crearReclamo,
  registrarCliente,
  siguienteFactura,
  procesarVenta,
  activarContrato,
  ventasRecientes,
  reclamosTecnico,
  cambiarEstadoReclamo,
  resumenSupervisor,
  agregarEquipo,
  sumarStock,
  agregarPlan,
  prueba,
  reiniciar
};
