// =========================================================================
// ClaroBD Web - server.js completo (Node.js + Express)
// =========================================================================
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------
// Datos en memoria (modo demo para despliegue en Railway)
// ---------------------------------------------------------
function crearDatosIniciales() {
  const ahora = new Date().toISOString();
  return {
    clientes: [
      {
        IdCliente: 1,
        Dni: '71234567',
        Nombres: 'Ana Lucía Torres',
        NumeroCelular: '987654321',
        Correo: 'ana.torres@correo.pe'
      },
      {
        IdCliente: 2,
        Dni: '45678912',
        Nombres: 'Carlos Mendoza Vega',
        NumeroCelular: '956123456',
        Correo: 'carlos.m@correo.pe'
      }
    ],
    empleados: [
      { IdEmpleado: 1, NombreCompleto: 'Luis Ramírez', NombreTienda: 'Claro Ilo Centro' },
      { IdEmpleado: 2, NombreCompleto: 'María Quispe', NombreTienda: 'Claro Moquegua Plaza' }
    ],
    tecnicos: [
      { IdTecnico: 1, Nombre: 'Jorge Paredes', ZonaAsignada: 'Ilo - Pampa Inalámbrica' },
      { IdTecnico: 2, Nombre: 'Sofía Huamán', ZonaAsignada: 'Moquegua Cercado' }
    ],
    equipos: [
      {
        IdEquipo: 1,
        Marca: 'Samsung',
        Modelo: 'Galaxy A55 5G',
        Precio: 1499.0,
        Stock: 8,
        Descripcion: '5G · 8GB RAM · 256GB · AMOLED 120Hz'
      },
      {
        IdEquipo: 2,
        Marca: 'Apple',
        Modelo: 'iPhone 15',
        Precio: 3499.0,
        Stock: 3,
        Descripcion: '5G · 128GB · Chip A16 Bionic · Cámara 48MP'
      },
      {
        IdEquipo: 3,
        Marca: 'Xiaomi',
        Modelo: 'Redmi Note 13 Pro',
        Precio: 1099.0,
        Stock: 0,
        Descripcion: '256GB · Cámara 200MP · Carga 67W'
      }
    ],
    planes: [
      { IdPlan: 1, NombrePlan: 'Max Ilimitado 69.90', DatosGB: 95, PrecioPlan: 69.9 },
      { IdPlan: 2, NombrePlan: 'Max Ilimitado 95.90', DatosGB: 140, PrecioPlan: 95.9 },
      { IdPlan: 3, NombrePlan: 'Claro Hogar Fibra 200', DatosGB: 0, PrecioPlan: 89.0 }
    ],
    promociones: [
      {
        IdPromocion: 1,
        IdPlan: 1,
        NombrePromocion: 'Promo Portabilidad 20%',
        Descuento: 20,
        Vigente: true,
        PrecioConPromo: 55.92
      },
      {
        IdPromocion: 2,
        IdPlan: 2,
        NombrePromocion: 'Verano Claro 15%',
        Descuento: 15,
        Vigente: true,
        PrecioConPromo: 81.52
      }
    ],
    metodosPago: [
      { IdMetodoPago: 1, TipoPago: 'Yape / Plin', Banco: 'BCP' },
      { IdMetodoPago: 2, TipoPago: 'Tarjeta Débito/Crédito', Banco: 'Visa / Mastercard' },
      { IdMetodoPago: 3, TipoPago: 'Efectivo', Banco: '' }
    ],
    ventas: [
      {
        IdVenta: 1,
        IdCliente: 1,
        IdEmpleado: 1,
        IdEquipo: 1,
        IdPlan: 1,
        FechaVenta: ahora,
        Equipo: 'Samsung Galaxy A55 5G',
        PlanNombre: 'Max Ilimitado 69.90',
        Asesor: 'Luis Ramírez',
        Tienda: 'Claro Ilo Centro',
        Cliente: 'Ana Lucía Torres',
        NumeroFactura: 'F001-00001',
        EstadoPago: 'PAGADA',
        TotalVenta: 1554.92,
        Estado: 'COMPLETADA'
      }
    ],
    facturas: [
      {
        IdFactura: 1,
        IdCliente: 1,
        NumeroFactura: 'F001-00001',
        Origen: 'Venta #1',
        FechaEmision: ahora,
        MontoTotal: 1554.92,
        Saldo: 0,
        EstadoPago: 'PAGADA'
      },
      {
        IdFactura: 2,
        IdCliente: 1,
        NumeroFactura: 'F001-00002',
        Origen: 'Mensualidad Plan',
        FechaEmision: ahora,
        MontoTotal: 55.92,
        Saldo: 55.92,
        EstadoPago: 'PENDIENTE'
      }
    ],
    contratos: [
      {
        IdContrato: 1,
        IdCliente: 1,
        NombrePlan: 'Max Ilimitado 69.90',
        NombrePromocion: 'Promo Portabilidad 20%',
        FechaInicio: ahora,
        PrecioMensual: 55.92,
        Estado: 'ACTIVO'
      }
    ],
    reclamos: [
      {
        IdReclamo: 1,
        IdCliente: 1,
        IdTecnico: 1,
        FechaReclamo: ahora,
        Motivo: 'Señal / Cobertura',
        Descripcion: 'Intermitencia de datos en la tarde.',
        Tecnico: 'Jorge Paredes',
        Cliente: 'Ana Lucía Torres',
        Estado: 'ABIERTO'
      }
    ],
    auditoria: [
      {
        IdAuditoria: 1,
        IdReclamo: 1,
        EstadoNuevo: 'ABIERTO',
        IdTecnicoNuevo: 1,
        UsuarioSQL: 'app_portal',
        FechaCambio: ahora
      }
    ],
    seqFactura: 3
  };
}

let db = crearDatosIniciales();

const nextId = (arr, key) =>
  arr.length ? Math.max(...arr.map((x) => Number(x[key]) || 0)) + 1 : 1;
const fmtFactura = (n) => `F001-${String(n).padStart(5, '0')}`;

// ---------------------------------------------------------
// Rutas API
// ---------------------------------------------------------
app.get('/api/estado', (_req, res) => {
  res.json({ modo: 'demo', conectado: true, baseDatos: 'ClaroBD (Memoria)' });
});

app.get('/api/catalogos', (_req, res) => {
  res.json({
    clientes: db.clientes,
    empleados: db.empleados,
    tecnicos: db.tecnicos,
    equipos: db.equipos,
    planes: db.planes,
    promociones: db.promociones,
    metodosPago: db.metodosPago
  });
});

app.get('/api/clientes/:id', (req, res) => {
  const id = Number(req.params.id);
  const cliente = db.clientes.find((c) => c.IdCliente === id);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

  res.json({
    cliente,
    facturas: db.facturas.filter((f) => f.IdCliente === id),
    contratos: db.contratos.filter((k) => k.IdCliente === id),
    compras: db.ventas
      .filter((v) => v.IdCliente === id)
      .map((v) => ({ ...v, PlanContratado: v.PlanNombre })),
    reclamos: db.reclamos.filter((r) => r.IdCliente === id)
  });
});

app.post('/api/clientes', (req, res, next) => {
  try {
    const { dni, nombres, numeroCelular, correo } = req.body || {};
    const dniLimpio = String(dni ?? '').trim();
    const celLimpio = String(numeroCelular ?? '').trim();
    const nombreLimpio = String(nombres ?? '').trim();
    const correoLimpio = String(correo ?? '').trim();

    if (!/^\d{8}$/.test(dniLimpio)) {
      return res.status(400).json({ error: 'El DNI debe tener 8 números.' });
    }
    if (!/^9\d{8}$/.test(celLimpio)) {
      return res.status(400).json({ error: 'El celular debe tener 9 números y empezar en 9.' });
    }
    if (!nombreLimpio) {
      return res.status(400).json({ error: 'Ingresa los nombres del cliente.' });
    }
    if (db.clientes.some((c) => c.Dni === dniLimpio)) {
      return res.status(409).json({ error: 'Ya existe un cliente con ese DNI.' });
    }

    const IdCliente = nextId(db.clientes, 'IdCliente');
    const nuevo = {
      IdCliente,
      Dni: dniLimpio,
      Nombres: nombreLimpio,
      NumeroCelular: celLimpio,
      Correo: correoLimpio
    };
    db.clientes.push(nuevo);
    return res.status(201).json({ IdCliente, cliente: nuevo });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/equipos', (req, res, next) => {
  try {
    const { marca, modelo, precio, stock, descripcion } = req.body || {};
    if (!marca || !modelo || !(Number(precio) > 0)) {
      return res.status(400).json({ error: 'Datos del equipo inválidos.' });
    }
    const IdEquipo = nextId(db.equipos, 'IdEquipo');
    const nuevo = {
      IdEquipo,
      Marca: String(marca).trim(),
      Modelo: String(modelo).trim(),
      Precio: Number(precio),
      Stock: Math.max(0, parseInt(stock, 10) || 0),
      Descripcion:
        String(descripcion || '').trim() || '5G · Equipo liberado · Garantía Claro 12 meses'
    };
    db.equipos.push(nuevo);
    return res.status(201).json({ IdEquipo, equipo: nuevo });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/equipos/:id/stock', (req, res, next) => {
  try {
    const eq = db.equipos.find((e) => e.IdEquipo === Number(req.params.id));
    if (!eq) return res.status(404).json({ error: 'Equipo no encontrado' });
    const cant = parseInt(req.body?.cantidad, 10);
    if (!(cant >= 1)) return res.status(400).json({ error: 'Cantidad inválida' });
    eq.Stock += cant;
    return res.json({ IdEquipo: eq.IdEquipo, Stock: eq.Stock });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/ventas', (_req, res) => res.json(db.ventas));
app.get('/api/ventas/siguiente-factura', (_req, res) =>
  res.json({ numeroFactura: fmtFactura(db.seqFactura) })
);

app.post('/api/ventas', (req, res, next) => {
  try {
    const { idCliente, idEmpleado, idEquipo, idPlan, idPromocion, numeroFactura } = req.body || {};
    const cli = db.clientes.find((c) => c.IdCliente === Number(idCliente));
    const emp = db.empleados.find((e) => e.IdEmpleado === Number(idEmpleado)) || db.empleados[0];
    if (!cli) return res.status(400).json({ error: 'Cliente inválido' });

    const eq = idEquipo ? db.equipos.find((e) => e.IdEquipo === Number(idEquipo)) : null;
    if (eq && eq.Stock <= 0) return res.status(400).json({ error: 'Equipo sin stock disponible' });

    const pl = idPlan ? db.planes.find((p) => p.IdPlan === Number(idPlan)) : null;
    const pr = idPromocion ? db.promociones.find((p) => p.IdPromocion === Number(idPromocion)) : null;
    if (!eq && !pl) return res.status(400).json({ error: 'Selecciona al menos un equipo o un plan.' });

    const precioPlan = pl
      ? Math.round(pl.PrecioPlan * (1 - (pr ? pr.Descuento : 0) / 100) * 100) / 100
      : 0;
    const Total = Math.round(((eq ? eq.Precio : 0) + precioPlan) * 100) / 100;
    if (eq) eq.Stock -= 1;

    const IdVenta = nextId(db.ventas, 'IdVenta');
    const numFac = String(numeroFactura || fmtFactura(db.seqFactura++)).trim();
    db.seqFactura += 1;

    const ahora = new Date().toISOString();
    const venta = {
      IdVenta,
      IdCliente: cli.IdCliente,
      IdEmpleado: emp.IdEmpleado,
      IdEquipo: eq ? eq.IdEquipo : null,
      IdPlan: pl ? pl.IdPlan : null,
      FechaVenta: ahora,
      Cliente: cli.Nombres,
      Equipo: eq ? `${eq.Marca} ${eq.Modelo}` : '—',
      PlanNombre: pl ? pl.NombrePlan : '—',
      Asesor: emp.NombreCompleto,
      Tienda: emp.NombreTienda,
      NumeroFactura: numFac,
      EstadoPago: 'PENDIENTE',
      TotalVenta: Total,
      Estado: 'COMPLETADA'
    };
    db.ventas.unshift(venta);

    db.facturas.unshift({
      IdFactura: nextId(db.facturas, 'IdFactura'),
      IdCliente: cli.IdCliente,
      NumeroFactura: numFac,
      Origen: `Venta #${IdVenta}`,
      FechaEmision: ahora,
      MontoTotal: Total,
      Saldo: Total,
      EstadoPago: 'PENDIENTE'
    });

    if (pl) {
      db.contratos.unshift({
        IdContrato: nextId(db.contratos, 'IdContrato'),
        IdCliente: cli.IdCliente,
        NombrePlan: pl.NombrePlan,
        NombrePromocion: pr ? pr.NombrePromocion : '-',
        FechaInicio: ahora,
        PrecioMensual: precioPlan,
        Estado: 'ACTIVO'
      });
    }

    return res.status(201).json({ IdVenta, Total, NumeroFactura: numFac });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/pagos', (req, res, next) => {
  try {
    const { idFactura, monto } = req.body || {};
    const fac = db.facturas.find((f) => f.IdFactura === Number(idFactura));
    if (!fac) return res.status(404).json({ error: 'Factura no encontrada' });
    const pago = Number(monto);
    if (!(pago > 0) || pago > fac.Saldo + 0.01) {
      return res.status(400).json({ error: 'Monto inválido para el saldo pendiente.' });
    }

    fac.Saldo = Math.max(0, Math.round((fac.Saldo - pago) * 100) / 100);
    if (fac.Saldo === 0) fac.EstadoPago = 'PAGADA';
    const v = db.ventas.find((x) => x.NumeroFactura === fac.NumeroFactura);
    if (v) v.EstadoPago = fac.EstadoPago;
    return res.json({ ok: true, Saldo: fac.Saldo, EstadoPago: fac.EstadoPago });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/reclamos', (req, res, next) => {
  try {
    const { idCliente, motivo, descripcion } = req.body || {};
    const cli = db.clientes.find((c) => c.IdCliente === Number(idCliente));
    if (!cli) return res.status(400).json({ error: 'Cliente inválido' });
    const tec = db.tecnicos[0];
    const IdReclamo = nextId(db.reclamos, 'IdReclamo');
    const ahora = new Date().toISOString();
    const rec = {
      IdReclamo,
      IdCliente: cli.IdCliente,
      IdTecnico: tec.IdTecnico,
      FechaReclamo: ahora,
      Motivo: String(motivo || 'Otro'),
      Descripcion: String(descripcion || '').trim(),
      Tecnico: tec.Nombre,
      Cliente: cli.Nombres,
      Estado: 'ABIERTO'
    };
    db.reclamos.unshift(rec);
    db.auditoria.unshift({
      IdAuditoria: nextId(db.auditoria, 'IdAuditoria'),
      IdReclamo,
      EstadoNuevo: 'ABIERTO',
      IdTecnicoNuevo: tec.IdTecnico,
      UsuarioSQL: 'app_cliente',
      FechaCambio: ahora
    });
    return res.status(201).json(rec);
  } catch (err) {
    return next(err);
  }
});

app.get('/api/soporte/:idTecnico/reclamos', (req, res) => {
  const idTec = Number(req.params.idTecnico);
  res.json({
    reclamos: db.reclamos.filter((r) => r.IdTecnico === idTec),
    totalEnTabla: db.reclamos.length
  });
});

app.post('/api/soporte/reclamos/:id/estado', (req, res, next) => {
  try {
    const rec = db.reclamos.find((r) => r.IdReclamo === Number(req.params.id));
    if (!rec) return res.status(404).json({ error: 'Reclamo no encontrado' });
    rec.Estado = String(req.body?.estado || rec.Estado);
    db.auditoria.unshift({
      IdAuditoria: nextId(db.auditoria, 'IdAuditoria'),
      IdReclamo: rec.IdReclamo,
      EstadoNuevo: rec.Estado,
      IdTecnicoNuevo: Number(req.body?.idTecnico || rec.IdTecnico),
      UsuarioSQL: 'usr_soporte',
      FechaCambio: new Date().toISOString()
    });
    return res.json({ ok: true, reclamo: rec });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/supervisor', (_req, res) => {
  const TotalVendido = db.ventas.reduce((a, v) => a + Number(v.TotalVenta || 0), 0);
  const TotalCobrado = db.facturas.reduce(
    (a, f) => a + (Number(f.MontoTotal || 0) - Number(f.Saldo || 0)),
    0
  );
  const facturasPendientes = db.facturas
    .filter((f) => f.EstadoPago === 'PENDIENTE' || f.EstadoPago === 'VENCIDA')
    .map((f) => {
      const c = db.clientes.find((x) => x.IdCliente === f.IdCliente) || {};
      return { ...f, Dni: c.Dni || '-', Nombres: c.Nombres || '-' };
    });

  res.json({
    kpis: {
      TotalVendido,
      TotalCobrado,
      Clientes: db.clientes.length,
      ContratosActivos: db.contratos.filter((k) => k.Estado === 'ACTIVO').length,
      Equipos: db.equipos.length,
      UnidadesStock: db.equipos.reduce((a, e) => a + Number(e.Stock || 0), 0),
      FacturasPendientes: facturasPendientes.length
    },
    facturasPendientes,
    auditoria: db.auditoria
  });
});

app.post('/api/demo/reiniciar', (_req, res) => {
  db = crearDatosIniciales();
  res.json({ ok: true });
});

// Fallback SPA (Express 4)
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Manejador global de errores y procesos
app.use((err, _req, res, _next) => {
  console.error('Error en ruta:', err);
  res.status(500).json({ error: 'Error interno del servidor', detalle: err.message });
});

process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('unhandledRejection:', err);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ClaroBD listo en http://0.0.0.0:${PORT}`);
});
