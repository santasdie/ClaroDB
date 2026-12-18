// =========================================================================
// Operaciones contra ClaroBD real (SQL Server).
// Usa las funciones, procedimientos, triggers, roles y RLS de los scripts 01-03.
// =========================================================================
const { sql, consultar, consultarComo, consultarAislado } = require('./db');

const USUARIO_VENTAS = 'usr_ventas_demo'; // miembro de rol_ventas
const usuarioTecnico = (id) => `tec_${id}`; // miembros de rol_soporte (filtro RLS)

// ---------------------------------------------------------------- catálogos
async function catalogos() {
  const r = await consultar(`
    SELECT IdEquipo, Marca, Modelo, Precio, Stock FROM dbo.EQUIPOS ORDER BY IdEquipo;

    SELECT IdPlan, NombrePlan, PrecioPlan, DatosGB FROM dbo.PLANES ORDER BY IdPlan;

    SELECT p.IdPromocion, p.IdPlan, pl.NombrePlan, p.NombrePromocion, p.Descuento,
           p.FechaInicio, p.FechaFin,
           CAST(CASE WHEN CAST(SYSDATETIME() AS DATE) BETWEEN p.FechaInicio AND p.FechaFin
                THEN 1 ELSE 0 END AS BIT) AS Vigente,
           CASE WHEN pl.IdPlan IS NULL THEN NULL
                ELSE dbo.fn_CalcularPrecioConPromocion(pl.PrecioPlan, p.IdPromocion, NULL) END AS PrecioConPromo
    FROM dbo.PROMOCIONES p
    LEFT JOIN dbo.PLANES pl ON pl.IdPlan = p.IdPlan
    ORDER BY p.IdPromocion;

    SELECT IdMetodoPago, TipoPago, Banco FROM dbo.METODO_PAGO ORDER BY IdMetodoPago;

    SELECT e.IdEmpleado, e.NombreCompleto, e.Cargo, t.NombreTienda
    FROM dbo.EMPLEADOS e INNER JOIN dbo.TIENDAS t ON t.IdTienda = e.IdTienda
    WHERE e.Estado = 1 ORDER BY e.IdEmpleado;

    SELECT IdTecnico, Nombre, Especialidad, ZonaAsignada, Disponibilidad
    FROM dbo.TECNICOS ORDER BY IdTecnico;

    SELECT IdCliente, Dni, Nombres, NumeroCelular, Correo, FechaRegistro
    FROM dbo.CLIENTES ORDER BY IdCliente;
  `);
  const [equipos, planes, promociones, metodosPago, empleados, tecnicos, clientes] = r.recordsets;
  return { equipos, planes, promociones, metodosPago, empleados, tecnicos, clientes };
}

// ---------------------------------------------------------------- cliente
async function datosCliente(idCliente) {
  const r = await consultar(
    `
    SELECT IdCliente, Dni, Nombres, NumeroCelular, Correo, FechaRegistro
    FROM dbo.CLIENTES WHERE IdCliente = @Id;

    SELECT f.IdFactura, f.NumeroFactura, f.FechaEmision, f.MontoTotal, f.EstadoPago,
           dbo.fn_SaldoPendienteFactura(f.IdFactura) AS Saldo,
           CASE WHEN f.IdVenta IS NOT NULL THEN 'Venta' ELSE 'Contrato' END AS Origen
    FROM dbo.FACTURAS f
    LEFT JOIN dbo.VENTAS v ON v.IdVenta = f.IdVenta
    LEFT JOIN dbo.CONTRATOS_PLAN cp ON cp.IdContrato = f.IdContrato
    WHERE v.IdCliente = @Id OR cp.IdCliente = @Id
    ORDER BY f.IdFactura DESC;

    SELECT * FROM dbo.fn_ResumenVentasPorCliente(@Id) ORDER BY FechaVenta DESC;

    SELECT cp.IdContrato, p.NombrePlan, p.DatosGB, pr.NombrePromocion, cp.FechaInicio, cp.Estado,
           dbo.fn_CalcularPrecioConPromocion(p.PrecioPlan, cp.IdPromocion, cp.FechaInicio) AS PrecioMensual
    FROM dbo.CONTRATOS_PLAN cp
    INNER JOIN dbo.PLANES p ON p.IdPlan = cp.IdPlan
    LEFT JOIN dbo.PROMOCIONES pr ON pr.IdPromocion = cp.IdPromocion
    WHERE cp.IdCliente = @Id
    ORDER BY cp.IdContrato DESC;

    SELECT r.IdReclamo, r.FechaReclamo, r.Motivo, r.Descripcion, r.Estado, r.IdTecnico, t.Nombre AS Tecnico
    FROM dbo.RECLAMOS r
    LEFT JOIN dbo.TECNICOS t ON t.IdTecnico = r.IdTecnico
    WHERE r.IdCliente = @Id
    ORDER BY r.IdReclamo DESC;
  `,
    [['Id', sql.Int, idCliente]]
  );
  const [cli, facturas, compras, contratos, reclamos] = r.recordsets;
  if (!cli.length) {
    const e = new Error('El cliente no existe.');
    e.status = 404;
    throw e;
  }
  return { cliente: cli[0], facturas, compras, contratos, reclamos };
}

async function aplicarPago({ idFactura, idMetodoPago, monto }) {
  const r = await consultar(
    `
    DECLARE @SaldoRestante DECIMAL(10,2), @EstadoFactura VARCHAR(20);
    EXEC dbo.usp_AplicarPagoFactura @IdFactura, @IdMetodoPago, @Monto,
         @SaldoRestante OUTPUT, @EstadoFactura OUTPUT;
    SELECT @SaldoRestante AS SaldoRestante, @EstadoFactura AS EstadoFactura;
  `,
    [
      ['IdFactura', sql.Int, idFactura],
      ['IdMetodoPago', sql.Int, idMetodoPago],
      ['Monto', sql.Decimal(10, 2), monto]
    ]
  );
  return r.recordset[0];
}

async function crearReclamo({ idCliente, motivo, descripcion }) {
  // Asigna el técnico disponible con menos reclamos abiertos
  const r = await consultar(
    `
    IF NOT EXISTS (SELECT 1 FROM dbo.CLIENTES WHERE IdCliente = @IdCliente)
        THROW 51050, 'El cliente no existe.', 1;

    DECLARE @IdTecnico INT = (
        SELECT TOP 1 t.IdTecnico FROM dbo.TECNICOS t
        WHERE t.Disponibilidad = 1
        ORDER BY (SELECT COUNT(*) FROM dbo.RECLAMOS r
                  WHERE r.IdTecnico = t.IdTecnico AND r.Estado IN ('ABIERTO', 'EN_ATENCION')),
                 t.IdTecnico);

    INSERT INTO dbo.RECLAMOS (IdCliente, IdTecnico, Motivo, Descripcion)
    VALUES (@IdCliente, @IdTecnico, @Motivo, @Descripcion);

    SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdReclamo, @IdTecnico AS IdTecnico,
           (SELECT Nombre FROM dbo.TECNICOS WHERE IdTecnico = @IdTecnico) AS Tecnico;
  `,
    [
      ['IdCliente', sql.Int, idCliente],
      ['Motivo', sql.VarChar(100), motivo],
      ['Descripcion', sql.VarChar(500), descripcion]
    ]
  );
  return r.recordset[0];
}

// ---------------------------------------------------------------- ventas (rol_ventas)
async function registrarCliente({ dni, nombres, numeroCelular, correo }) {
  const r = await consultarComo(
    USUARIO_VENTAS,
    `
    DECLARE @IdClienteSalida INT, @MensajeSalida VARCHAR(200);
    EXEC dbo.usp_RegistrarCliente @Dni, @Nombres, @NumeroCelular, @Correo,
         @IdClienteSalida OUTPUT, @MensajeSalida OUTPUT;
    SELECT @IdClienteSalida AS IdCliente, @MensajeSalida AS Mensaje, USER_NAME() AS EjecutadoComo;
  `,
    [
      ['Dni', sql.Char(8), dni],
      ['Nombres', sql.VarChar(120), nombres],
      ['NumeroCelular', sql.VarChar(15), numeroCelular],
      ['Correo', sql.VarChar(120), correo || null]
    ]
  );
  return r.recordset[0];
}

async function siguienteFactura() {
  const r = await consultar(`
    SELECT ISNULL(MAX(TRY_CAST(RIGHT(NumeroFactura, 8) AS INT)), 0) + 1 AS Siguiente
    FROM dbo.FACTURAS WHERE NumeroFactura LIKE 'F001-%';
  `);
  return { numeroFactura: 'F001-' + String(r.recordset[0].Siguiente).padStart(8, '0') };
}

async function procesarVenta({ idCliente, idEmpleado, idEquipo, idPlan, idPromocion, numeroFactura }) {
  const r = await consultarComo(
    USUARIO_VENTAS,
    `
    DECLARE @IdVentaSalida INT, @IdFacturaSalida INT;
    EXEC dbo.usp_ProcesarVentaYFacturar @IdCliente, @IdEmpleado, @IdEquipo, @IdPlan, @IdPromocion,
         @NumeroFactura, @IdVentaSalida OUTPUT, @IdFacturaSalida OUTPUT;
    SELECT @IdVentaSalida AS IdVenta, @IdFacturaSalida AS IdFactura,
           (SELECT TotalVenta FROM dbo.VENTAS WHERE IdVenta = @IdVentaSalida) AS Total,
           USER_NAME() AS EjecutadoComo;
  `,
    [
      ['IdCliente', sql.Int, idCliente],
      ['IdEmpleado', sql.Int, idEmpleado],
      ['IdEquipo', sql.Int, idEquipo],
      ['IdPlan', sql.Int, idPlan],
      ['IdPromocion', sql.Int, idPromocion],
      ['NumeroFactura', sql.VarChar(25), numeroFactura]
    ]
  );
  return r.recordset[0];
}

async function activarContrato({ idCliente, idPlan, idPromocion }) {
  const r = await consultarComo(
    USUARIO_VENTAS,
    `
    DECLARE @IdContratoSalida INT, @PrecioMensualFinal DECIMAL(10,2);
    EXEC dbo.usp_ActivarContratoYPromocion @IdCliente, @IdPlan, @IdPromocion, NULL,
         @IdContratoSalida OUTPUT, @PrecioMensualFinal OUTPUT;
    SELECT @IdContratoSalida AS IdContrato, @PrecioMensualFinal AS PrecioMensual, USER_NAME() AS EjecutadoComo;
  `,
    [
      ['IdCliente', sql.Int, idCliente],
      ['IdPlan', sql.Int, idPlan],
      ['IdPromocion', sql.Int, idPromocion]
    ]
  );
  return r.recordset[0];
}

async function ventasRecientes() {
  const r = await consultar(`
    SELECT TOP 15 v.IdVenta, v.FechaVenta, c.Nombres AS Cliente, e.NombreCompleto AS Asesor,
           ISNULL(eq.Marca + ' ' + eq.Modelo, '-') AS Equipo, ISNULL(p.NombrePlan, '-') AS PlanNombre,
           v.TotalVenta, v.Estado, f.NumeroFactura, f.EstadoPago
    FROM dbo.VENTAS v
    INNER JOIN dbo.CLIENTES c ON c.IdCliente = v.IdCliente
    INNER JOIN dbo.EMPLEADOS e ON e.IdEmpleado = v.IdEmpleado
    LEFT JOIN dbo.EQUIPOS eq ON eq.IdEquipo = v.IdEquipo
    LEFT JOIN dbo.PLANES p ON p.IdPlan = v.IdPlan
    LEFT JOIN dbo.FACTURAS f ON f.IdVenta = v.IdVenta
    ORDER BY v.IdVenta DESC;
  `);
  return r.recordset;
}

// ---------------------------------------------------------------- soporte (rol_soporte + RLS)
async function reclamosTecnico(idTecnico) {
  // Sin WHERE: el filtro lo aplica la política RLS seg.ReclamosPolicy
  const usuario = usuarioTecnico(idTecnico);
  const visibles = await consultarComo(
    usuario,
    `
    SELECT r.IdReclamo, r.IdTecnico, c.Nombres AS Cliente, r.Motivo, r.Descripcion, r.Estado, r.FechaReclamo
    FROM dbo.RECLAMOS r
    INNER JOIN dbo.CLIENTES c ON c.IdCliente = r.IdCliente
    ORDER BY r.IdReclamo DESC;
  `
  );
  const total = await consultar('SELECT COUNT(*) AS Total FROM dbo.RECLAMOS;');
  return { usuarioBD: usuario, reclamos: visibles.recordset, totalEnTabla: total.recordset[0].Total };
}

async function cambiarEstadoReclamo({ idReclamo, idTecnico, estado }) {
  const r = await consultarComo(
    usuarioTecnico(idTecnico),
    `
    DECLARE @EstadoActual VARCHAR(20), @FilasAfectadas INT;
    EXEC dbo.usp_CambiarEstadoReclamo @IdReclamo, @IdTecnico, @NuevoEstado,
         @EstadoActual OUTPUT, @FilasAfectadas OUTPUT;
    SELECT @EstadoActual AS EstadoActual, @FilasAfectadas AS FilasAfectadas, USER_NAME() AS EjecutadoComo;
  `,
    [
      ['IdReclamo', sql.Int, idReclamo],
      ['IdTecnico', sql.Int, idTecnico],
      ['NuevoEstado', sql.VarChar(20), estado]
    ]
  );
  return r.recordset[0];
}

// ---------------------------------------------------------------- supervisor
async function resumenSupervisor() {
  const r = await consultar(`
    SELECT
      (SELECT COUNT(*) FROM dbo.EQUIPOS) AS Equipos,
      (SELECT ISNULL(SUM(Stock), 0) FROM dbo.EQUIPOS) AS UnidadesStock,
      (SELECT COUNT(*) FROM dbo.CLIENTES) AS Clientes,
      (SELECT COUNT(*) FROM dbo.CONTRATOS_PLAN WHERE Estado = 'ACTIVO') AS ContratosActivos,
      (SELECT ISNULL(SUM(TotalVenta), 0) FROM dbo.VENTAS WHERE Estado = 'COMPLETADA') AS TotalVendido,
      (SELECT ISNULL(SUM(Monto), 0) FROM dbo.PAGOS) AS TotalCobrado,
      (SELECT COUNT(*) FROM dbo.FACTURAS WHERE EstadoPago = 'PAGADA') AS FacturasPagadas,
      (SELECT COUNT(*) FROM dbo.FACTURAS WHERE EstadoPago = 'PENDIENTE') AS FacturasPendientes,
      (SELECT COUNT(*) FROM dbo.RECLAMOS WHERE Estado IN ('ABIERTO', 'EN_ATENCION')) AS ReclamosAbiertos,
      (SELECT COUNT(*) FROM dbo.AUDITORIA_RECLAMOS) AS CambiosAuditados;

    -- Consulta frecuente optimizada con IX_FACTURAS_EstadoPago_Incl
    SELECT f.IdFactura, f.NumeroFactura, c.Dni, c.Nombres, f.MontoTotal, f.EstadoPago,
           dbo.fn_SaldoPendienteFactura(f.IdFactura) AS Saldo, f.FechaEmision
    FROM dbo.FACTURAS f
    LEFT JOIN dbo.VENTAS v ON f.IdVenta = v.IdVenta
    LEFT JOIN dbo.CONTRATOS_PLAN cp ON f.IdContrato = cp.IdContrato
    INNER JOIN dbo.CLIENTES c ON c.IdCliente = COALESCE(v.IdCliente, cp.IdCliente)
    WHERE f.EstadoPago = 'PENDIENTE'
    ORDER BY f.IdFactura DESC;

    SELECT TOP 50 IdAuditoria, IdReclamo, EstadoAnterior, EstadoNuevo, IdTecnicoAnterior, IdTecnicoNuevo,
           UsuarioSQL, FechaCambio
    FROM dbo.AUDITORIA_RECLAMOS ORDER BY IdAuditoria DESC;

    SELECT ISNULL(fg.name, 'LOG') AS Filegroup, df.name AS Archivo, df.physical_name AS Ruta,
           df.type_desc AS Tipo, CAST(df.size * 8 / 1024.0 AS DECIMAL(10,1)) AS TamanoMB, df.state_desc AS Estado
    FROM sys.database_files df
    LEFT JOIN sys.filegroups fg ON fg.data_space_id = df.data_space_id
    ORDER BY df.file_id;

    SELECT DB_NAME() AS BaseDatos, recovery_model_desc AS ModeloRecuperacion,
           CAST(SERVERPROPERTY('ProductVersion') AS VARCHAR(30)) AS Version,
           CAST(SERVERPROPERTY('Edition') AS VARCHAR(60)) AS Edicion
    FROM sys.databases WHERE name = DB_NAME();

    SELECT t.name AS Tabla, ds.name AS Filegroup, SUM(p.rows) AS Filas
    FROM sys.tables t
    INNER JOIN sys.indexes i ON i.object_id = t.object_id AND i.index_id IN (0, 1)
    INNER JOIN sys.data_spaces ds ON ds.data_space_id = i.data_space_id
    INNER JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id = i.index_id
    WHERE t.is_ms_shipped = 0
    GROUP BY t.name, ds.name
    ORDER BY ds.name, t.name;
  `);
  const [kpis, facturasPendientes, auditoria, archivos, info, tablas] = r.recordsets;
  return { kpis: kpis[0], facturasPendientes, auditoria, archivos, info: info[0], tablas };
}

async function agregarEquipo({ marca, modelo, precio, stock }) {
  const r = await consultar(
    `INSERT INTO dbo.EQUIPOS (Marca, Modelo, Precio, Stock) VALUES (@Marca, @Modelo, @Precio, @Stock);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdEquipo;`,
    [
      ['Marca', sql.VarChar(60), marca],
      ['Modelo', sql.VarChar(80), modelo],
      ['Precio', sql.Decimal(10, 2), precio],
      ['Stock', sql.Int, stock]
    ]
  );
  return r.recordset[0];
}

async function sumarStock({ idEquipo, cantidad }) {
  const r = await consultar(
    `UPDATE dbo.EQUIPOS SET Stock = Stock + @Cantidad WHERE IdEquipo = @Id;
     IF @@ROWCOUNT = 0 THROW 51060, 'El equipo no existe.', 1;
     SELECT IdEquipo, Stock FROM dbo.EQUIPOS WHERE IdEquipo = @Id;`,
    [
      ['Id', sql.Int, idEquipo],
      ['Cantidad', sql.Int, cantidad]
    ]
  );
  return r.recordset[0];
}

async function agregarPlan({ nombrePlan, precioPlan, datosGB }) {
  const r = await consultar(
    `INSERT INTO dbo.PLANES (NombrePlan, PrecioPlan, DatosGB) VALUES (@Nombre, @Precio, @Datos);
     SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdPlan;`,
    [
      ['Nombre', sql.VarChar(80), nombrePlan],
      ['Precio', sql.Decimal(10, 2), precioPlan],
      ['Datos', sql.Int, datosGB]
    ]
  );
  return r.recordset[0];
}

// ---------------------------------------------------------------- pruebas de seguridad
// Todas se ejecutan dentro de una transacción que se revierte: nunca borran nada.
async function prueba(tipo, { idCliente } = {}) {
  if (tipo === 'permiso-denegado' || tipo === 'trigger-borrado') {
    const comoVentas = tipo === 'permiso-denegado';
    const r = await consultarAislado(
      `
      ${comoVentas ? "EXECUTE AS USER = 'usr_ventas_demo';" : ''}
      DECLARE @Usuario SYSNAME = USER_NAME();
      BEGIN TRANSACTION;
      BEGIN TRY
          DELETE FROM dbo.CLIENTES WHERE IdCliente = @Id;
          DECLARE @Filas INT = @@ROWCOUNT;
          IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
          SELECT CAST(0 AS BIT) AS Bloqueado, NULL AS ErrorNum,
                 CONCAT('El DELETE no fue bloqueado (', @Filas, ' fila(s)). Se revirtió con ROLLBACK.') AS Mensaje,
                 @Usuario AS Usuario;
      END TRY
      BEGIN CATCH
          IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
          SELECT CAST(1 AS BIT) AS Bloqueado, ERROR_NUMBER() AS ErrorNum, ERROR_MESSAGE() AS Mensaje,
                 @Usuario AS Usuario;
      END CATCH;
      ${comoVentas ? 'REVERT;' : ''}
    `,
      [['Id', sql.Int, idCliente]]
    );
    return r.recordset[0];
  }

  if (tipo === 'deny-auditoria') {
    const r = await consultarAislado(`
      EXECUTE AS USER = 'usr_lectura_demo';
      BEGIN TRY
          DECLARE @n INT = (SELECT COUNT(*) FROM dbo.AUDITORIA_RECLAMOS);
          SELECT CAST(0 AS BIT) AS Bloqueado, NULL AS ErrorNum,
                 CONCAT('Pudo leer ', @n, ' fila(s) de auditoría.') AS Mensaje, USER_NAME() AS Usuario;
      END TRY
      BEGIN CATCH
          SELECT CAST(1 AS BIT) AS Bloqueado, ERROR_NUMBER() AS ErrorNum, ERROR_MESSAGE() AS Mensaje,
                 USER_NAME() AS Usuario;
      END CATCH;
      REVERT;
    `);
    return r.recordset[0];
  }

  if (tipo === 'rls') {
    const r = await consultarAislado(`
      DECLARE @r TABLE (Usuario SYSNAME, Rol VARCHAR(40), Visibles INT);
      INSERT INTO @r SELECT USER_NAME(), 'db_owner (web)', COUNT(*) FROM dbo.RECLAMOS;

      EXECUTE AS USER = 'usr_lectura_demo';
      INSERT INTO @r SELECT USER_NAME(), 'rol_lectura', COUNT(*) FROM dbo.RECLAMOS;
      REVERT;

      EXECUTE AS USER = 'usr_soporte_demo';
      INSERT INTO @r SELECT USER_NAME(), 'rol_soporte', COUNT(*) FROM dbo.RECLAMOS;
      REVERT;

      DECLARE @tec SYSNAME;
      DECLARE c CURSOR LOCAL FAST_FORWARD FOR
          SELECT name FROM sys.database_principals WHERE type = 'S' AND name LIKE 'tec[_]%' ORDER BY name;
      OPEN c;
      FETCH NEXT FROM c INTO @tec;
      WHILE @@FETCH_STATUS = 0
      BEGIN
          EXECUTE AS USER = @tec;
          INSERT INTO @r SELECT USER_NAME(), 'rol_soporte', COUNT(*) FROM dbo.RECLAMOS;
          REVERT;
          FETCH NEXT FROM c INTO @tec;
      END;
      CLOSE c; DEALLOCATE c;

      SELECT * FROM @r;
    `);
    return { filas: r.recordset };
  }

  const e = new Error('Prueba desconocida.');
  e.status = 400;
  throw e;
}

module.exports = {
  modo: 'sql',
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
  prueba
};
