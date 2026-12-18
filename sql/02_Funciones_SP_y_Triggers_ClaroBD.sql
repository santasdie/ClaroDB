
-- =========================================================================
-- PROYECTO FINAL BASE DE DATOS II: ClaroBD
-- ARCHIVO 02: 3 Funciones (2 escalares + 1 tabla), 5 SP y 4 Triggers DML
-- =========================================================================

USE ClaroBD;
GO

-- =========================================================================
-- 1. FUNCIONES (2 ESCALARES + 1 CON VALORES DE TABLA)
-- =========================================================================
CREATE OR ALTER FUNCTION dbo.fn_CalcularPrecioConPromocion
(
    @PrecioBase DECIMAL(10,2),
    @IdPromocion INT,
    @FechaConsulta DATE = NULL
)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @FechaEval DATE = ISNULL(@FechaConsulta, CAST(SYSDATETIME() AS DATE));
    DECLARE @Descuento DECIMAL(5,2) = 0;
    DECLARE @PrecioFinal DECIMAL(10,2);

    IF @PrecioBase IS NULL OR @PrecioBase < 0
        RETURN 0.00;

    IF @IdPromocion IS NOT NULL
    BEGIN
        SELECT @Descuento = p.Descuento
        FROM dbo.PROMOCIONES p
        WHERE p.IdPromocion = @IdPromocion
          AND @FechaEval BETWEEN p.FechaInicio AND p.FechaFin;
    END;

    SET @PrecioFinal = @PrecioBase * (1.00 - (ISNULL(@Descuento, 0) / 100.00));
    IF @PrecioFinal < 0 SET @PrecioFinal = 0.00;

    RETURN ROUND(@PrecioFinal, 2);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_SaldoPendienteFactura
(
    @IdFactura INT
)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @MontoFactura DECIMAL(10,2) = 0;
    DECLARE @TotalPagado DECIMAL(10,2) = 0;
    DECLARE @Saldo DECIMAL(10,2);

    SELECT @MontoFactura = f.MontoTotal
    FROM dbo.FACTURAS f
    WHERE f.IdFactura = @IdFactura;

    IF @@ROWCOUNT = 0
        RETURN 0.00;

    SELECT @TotalPagado = ISNULL(SUM(p.Monto), 0)
    FROM dbo.PAGOS p
    WHERE p.IdFactura = @IdFactura;

    SET @Saldo = @MontoFactura - @TotalPagado;
    IF @Saldo < 0 SET @Saldo = 0.00;

    RETURN ROUND(@Saldo, 2);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_ResumenVentasPorCliente
(
    @IdCliente INT
)
RETURNS TABLE
AS
RETURN
(
    SELECT
        v.IdVenta,
        v.FechaVenta,
        c.Nombres AS Cliente,
        e.NombreCompleto AS Asesor,
        t.NombreTienda AS Tienda,
        ISNULL(eq.Marca + ' ' + eq.Modelo, 'Solo Plan') AS Equipo,
        ISNULL(pl.NombrePlan, 'Sin Plan') AS PlanContratado,
        v.TotalVenta,
        v.Estado
    FROM dbo.VENTAS v
    INNER JOIN dbo.CLIENTES c ON v.IdCliente = c.IdCliente
    INNER JOIN dbo.EMPLEADOS e ON v.IdEmpleado = e.IdEmpleado
    INNER JOIN dbo.TIENDAS t ON e.IdTienda = t.IdTienda
    LEFT JOIN dbo.EQUIPOS eq ON v.IdEquipo = eq.IdEquipo
    LEFT JOIN dbo.PLANES pl ON v.IdPlan = pl.IdPlan
    WHERE v.IdCliente = @IdCliente
);
GO

-- =========================================================================
-- 2. 5 STORED PROCEDURES (CON TRY/CATCH, THROW, OUTPUT Y TRANSACCIONES)
-- =========================================================================
CREATE OR ALTER PROCEDURE dbo.usp_RegistrarCliente
    @Dni CHAR(8),
    @Nombres VARCHAR(120),
    @NumeroCelular VARCHAR(15),
    @Correo VARCHAR(120) = NULL,
    @IdClienteSalida INT OUTPUT,
    @MensajeSalida VARCHAR(200) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        IF @Dni IS NULL OR LEN(LTRIM(RTRIM(@Dni))) <> 8 OR @Dni LIKE '%[^0-9]%'
            THROW 51001, 'El DNI debe tener 8 digitos numericos.', 1;
        IF LTRIM(RTRIM(ISNULL(@Nombres, ''))) = ''
            THROW 51002, 'El nombre es obligatorio.', 1;
        IF LTRIM(RTRIM(ISNULL(@NumeroCelular, ''))) = ''
            THROW 51003, 'El celular es obligatorio.', 1;
        IF EXISTS (SELECT 1 FROM dbo.CLIENTES WHERE Dni = @Dni)
            THROW 51004, 'Ya existe un cliente con ese DNI.', 1;

        INSERT INTO dbo.CLIENTES (Dni, Nombres, NumeroCelular, Correo)
        VALUES (@Dni, LTRIM(RTRIM(@Nombres)), LTRIM(RTRIM(@NumeroCelular)), @Correo);

        SET @IdClienteSalida = SCOPE_IDENTITY();
        SET @MensajeSalida = 'Cliente registrado correctamente.';

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_ActivarContratoYPromocion
    @IdCliente INT,
    @IdPlan INT,
    @IdPromocion INT = NULL,
    @FechaInicio DATE = NULL,
    @IdContratoSalida INT OUTPUT,
    @PrecioMensualFinal DECIMAL(10,2) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @PrecioBase DECIMAL(10,2);
        DECLARE @FechaEval DATE = ISNULL(@FechaInicio, CAST(SYSDATETIME() AS DATE));

        IF NOT EXISTS (SELECT 1 FROM dbo.CLIENTES WHERE IdCliente = @IdCliente)
            THROW 51010, 'El cliente no existe.', 1;

        SELECT @PrecioBase = PrecioPlan FROM dbo.PLANES WHERE IdPlan = @IdPlan;
        IF @PrecioBase IS NULL
            THROW 51011, 'El plan no existe.', 1;

        IF @IdPromocion IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.PROMOCIONES WHERE IdPromocion = @IdPromocion)
            THROW 51012, 'La promocion no existe.', 1;

        SET @PrecioMensualFinal = dbo.fn_CalcularPrecioConPromocion(@PrecioBase, @IdPromocion, @FechaEval);

        INSERT INTO dbo.CONTRATOS_PLAN (IdCliente, IdPlan, IdPromocion, FechaInicio, Estado)
        VALUES (@IdCliente, @IdPlan, @IdPromocion, @FechaEval, 'ACTIVO');

        SET @IdContratoSalida = SCOPE_IDENTITY();

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_ProcesarVentaYFacturar
    @IdCliente INT,
    @IdEmpleado INT,
    @IdEquipo INT = NULL,
    @IdPlan INT = NULL,
    @IdPromocion INT = NULL,
    @NumeroFactura VARCHAR(25),
    @IdVentaSalida INT OUTPUT,
    @IdFacturaSalida INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @PrecioEquipo DECIMAL(10,2) = 0;
        DECLARE @StockEquipo INT;
        DECLARE @PrecioPlan DECIMAL(10,2) = 0;
        DECLARE @TotalCalculado DECIMAL(10,2) = 0;

        IF NOT EXISTS (SELECT 1 FROM dbo.CLIENTES WHERE IdCliente = @IdCliente)
            THROW 51020, 'El cliente no existe.', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.EMPLEADOS WHERE IdEmpleado = @IdEmpleado AND Estado = 1)
            THROW 51021, 'El empleado no existe o esta inactivo.', 1;
        IF @IdEquipo IS NULL AND @IdPlan IS NULL
            THROW 51022, 'Indique al menos un equipo o un plan.', 1;
        IF EXISTS (SELECT 1 FROM dbo.FACTURAS WHERE NumeroFactura = @NumeroFactura)
            THROW 51023, 'El numero de factura ya existe.', 1;

        IF @IdEquipo IS NOT NULL
        BEGIN
            SELECT @PrecioEquipo = Precio, @StockEquipo = Stock
            FROM dbo.EQUIPOS WITH (UPDLOCK, HOLDLOCK)
            WHERE IdEquipo = @IdEquipo;

            IF @StockEquipo IS NULL
                THROW 51024, 'El equipo no existe.', 1;
            IF @StockEquipo <= 0
                THROW 51025, 'No hay stock disponible.', 1;
        END;

        IF @IdPlan IS NOT NULL
        BEGIN
            SELECT @PrecioPlan = PrecioPlan FROM dbo.PLANES WHERE IdPlan = @IdPlan;
            IF @PrecioPlan IS NULL
                THROW 51026, 'El plan no existe.', 1;

            SET @PrecioPlan = dbo.fn_CalcularPrecioConPromocion(@PrecioPlan, @IdPromocion, CAST(SYSDATETIME() AS DATE));
        END;

        SET @TotalCalculado = ROUND(@PrecioEquipo + @PrecioPlan, 2);

        -- El descuento de stock lo realiza automaticamente trg_VENTAS_ControlarStock
        INSERT INTO dbo.VENTAS (IdCliente, IdEmpleado, IdEquipo, IdPlan, TotalVenta, Estado)
        VALUES (@IdCliente, @IdEmpleado, @IdEquipo, @IdPlan, @TotalCalculado, 'COMPLETADA');
        SET @IdVentaSalida = SCOPE_IDENTITY();

        INSERT INTO dbo.FACTURAS (IdVenta, IdContrato, NumeroFactura, MontoTotal, EstadoPago)
        VALUES (@IdVentaSalida, NULL, @NumeroFactura, @TotalCalculado, 'PENDIENTE');
        SET @IdFacturaSalida = SCOPE_IDENTITY();

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_AplicarPagoFactura
    @IdFactura INT,
    @IdMetodoPago INT,
    @Monto DECIMAL(10,2),
    @SaldoRestante DECIMAL(10,2) OUTPUT,
    @EstadoFactura VARCHAR(20) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @EstadoActual VARCHAR(20);
        DECLARE @SaldoActual DECIMAL(10,2);

        IF @Monto IS NULL OR @Monto <= 0
            THROW 51030, 'El monto debe ser mayor que cero.', 1;

        SELECT @EstadoActual = EstadoPago FROM dbo.FACTURAS WHERE IdFactura = @IdFactura;
        IF @EstadoActual IS NULL
            THROW 51031, 'La factura no existe.', 1;
        IF @EstadoActual IN ('PAGADA', 'ANULADA')
            THROW 51032, 'La factura ya esta pagada o anulada.', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.METODO_PAGO WHERE IdMetodoPago = @IdMetodoPago)
            THROW 51033, 'El metodo de pago no existe.', 1;

        SET @SaldoActual = dbo.fn_SaldoPendienteFactura(@IdFactura);
        IF @Monto > @SaldoActual
            THROW 51034, 'El monto supera el saldo pendiente.', 1;

        INSERT INTO dbo.PAGOS (IdFactura, IdMetodoPago, Monto)
        VALUES (@IdFactura, @IdMetodoPago, @Monto);

        SET @SaldoRestante = dbo.fn_SaldoPendienteFactura(@IdFactura);
        SELECT @EstadoFactura = EstadoPago FROM dbo.FACTURAS WHERE IdFactura = @IdFactura;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_CambiarEstadoReclamo
    @IdReclamo INT,
    @IdTecnico INT,
    @NuevoEstado VARCHAR(20),
    @EstadoActual VARCHAR(20) OUTPUT,
    @FilasAfectadas INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM dbo.RECLAMOS WHERE IdReclamo = @IdReclamo)
            THROW 51040, 'El reclamo no existe.', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.TECNICOS WHERE IdTecnico = @IdTecnico)
            THROW 51041, 'El tecnico no existe.', 1;
        IF @NuevoEstado NOT IN ('ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO')
            THROW 51042, 'Estado de reclamo no valido.', 1;

        UPDATE dbo.RECLAMOS
        SET IdTecnico = @IdTecnico, Estado = @NuevoEstado
        WHERE IdReclamo = @IdReclamo;

        SET @FilasAfectadas = @@ROWCOUNT;
        SET @EstadoActual = @NuevoEstado;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

-- =========================================================================
-- 3. 4 TRIGGERS DML
-- =========================================================================

-- Trigger 1: Valida que el total pagado no supere la factura y marca PAGADA si saldo = 0
CREATE OR ALTER TRIGGER dbo.trg_PAGOS_ValidarYActualizar
ON dbo.PAGOS
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM dbo.FACTURAS f
        INNER JOIN (
            SELECT IdFactura, SUM(Monto) AS TotalPagado
            FROM dbo.PAGOS
            GROUP BY IdFactura
        ) pag ON f.IdFactura = pag.IdFactura
        WHERE pag.TotalPagado > f.MontoTotal
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 52001, 'El total pagado supera el monto de la factura.', 1;
    END;

    UPDATE f
    SET f.EstadoPago = CASE
        WHEN dbo.fn_SaldoPendienteFactura(f.IdFactura) = 0 THEN 'PAGADA'
        ELSE f.EstadoPago
    END
    FROM dbo.FACTURAS f
    INNER JOIN inserted i ON f.IdFactura = i.IdFactura
    WHERE f.EstadoPago <> 'ANULADA';
END;
GO

-- Trigger 2 (CORREGIDO): Valida stock disponible y descuenta 1 unidad por cada equipo vendido
CREATE OR ALTER TRIGGER dbo.trg_VENTAS_ControlarStock
ON dbo.VENTAS
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    -- Agrupar por equipo por si se insertan varias ventas en una sola sentencia
    IF EXISTS (
        SELECT 1
        FROM (
            SELECT IdEquipo, COUNT(*) AS CantidadVendida
            FROM inserted
            WHERE IdEquipo IS NOT NULL AND Estado = 'COMPLETADA'
            GROUP BY IdEquipo
        ) v
        INNER JOIN dbo.EQUIPOS eq ON v.IdEquipo = eq.IdEquipo
        WHERE eq.Stock < v.CantidadVendida
    )
    BEGIN
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW 52002, 'Stock insuficiente para completar la venta.', 1;
    END;

    UPDATE eq
    SET eq.Stock = eq.Stock - v.CantidadVendida
    FROM dbo.EQUIPOS eq
    INNER JOIN (
        SELECT IdEquipo, COUNT(*) AS CantidadVendida
        FROM inserted
        WHERE IdEquipo IS NOT NULL AND Estado = 'COMPLETADA'
        GROUP BY IdEquipo
    ) v ON eq.IdEquipo = v.IdEquipo;
END;
GO

-- Trigger 3: Audita cambios de estado o tecnico en RECLAMOS usando inserted/deleted
CREATE OR ALTER TRIGGER dbo.trg_RECLAMOS_AuditarCambio
ON dbo.RECLAMOS
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.AUDITORIA_RECLAMOS (
        IdReclamo, EstadoAnterior, EstadoNuevo, IdTecnicoAnterior, IdTecnicoNuevo
    )
    SELECT
        i.IdReclamo, d.Estado, i.Estado, d.IdTecnico, i.IdTecnico
    FROM inserted i
    INNER JOIN deleted d ON i.IdReclamo = d.IdReclamo
    WHERE ISNULL(d.Estado, '') <> ISNULL(i.Estado, '')
       OR ISNULL(d.IdTecnico, -1) <> ISNULL(i.IdTecnico, -1);
END;
GO

-- Trigger 4: Bloquea eliminar clientes que tengan ventas, contratos o reclamos
CREATE OR ALTER TRIGGER dbo.trg_CLIENTES_BloquearBorrado
ON dbo.CLIENTES
INSTEAD OF DELETE
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (
        SELECT 1
        FROM deleted d
        WHERE EXISTS (SELECT 1 FROM dbo.VENTAS v WHERE v.IdCliente = d.IdCliente)
           OR EXISTS (SELECT 1 FROM dbo.CONTRATOS_PLAN c WHERE c.IdCliente = d.IdCliente)
           OR EXISTS (SELECT 1 FROM dbo.RECLAMOS r WHERE r.IdCliente = d.IdCliente)
    )
    BEGIN
        THROW 52004, 'No se puede eliminar un cliente con historial.', 1;
    END;

    DELETE c
    FROM dbo.CLIENTES c
    INNER JOIN deleted d ON c.IdCliente = d.IdCliente;
END;
GO