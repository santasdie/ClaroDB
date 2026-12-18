-- =========================================================================
-- PROYECTO FINAL BASE DE DATOS II: ClaroBD
-- ARCHIVO 03: Seguridad (Roles, Permisos, RLS), Indices y Pruebas Rapidas
-- =========================================================================

USE ClaroBD;
GO

-- =========================================================================
-- 1. ROLES Y PERMISOS (GRANT / DENY)
-- =========================================================================
IF DATABASE_PRINCIPAL_ID(N'rol_ventas') IS NULL CREATE ROLE rol_ventas;
IF DATABASE_PRINCIPAL_ID(N'rol_soporte') IS NULL CREATE ROLE rol_soporte;
IF DATABASE_PRINCIPAL_ID(N'rol_lectura') IS NULL CREATE ROLE rol_lectura;
GO

GRANT SELECT, INSERT, UPDATE ON dbo.CLIENTES TO rol_ventas;
GRANT SELECT, INSERT ON dbo.VENTAS TO rol_ventas;
GRANT SELECT, INSERT ON dbo.CONTRATOS_PLAN TO rol_ventas;
GRANT SELECT ON dbo.PLANES TO rol_ventas;
GRANT SELECT ON dbo.EQUIPOS TO rol_ventas;
GRANT SELECT ON dbo.PROMOCIONES TO rol_ventas;
GRANT EXECUTE ON dbo.usp_RegistrarCliente TO rol_ventas;
GRANT EXECUTE ON dbo.usp_ActivarContratoYPromocion TO rol_ventas;
GRANT EXECUTE ON dbo.usp_ProcesarVentaYFacturar TO rol_ventas;

GRANT SELECT, UPDATE ON dbo.RECLAMOS TO rol_soporte;
GRANT SELECT ON dbo.CLIENTES TO rol_soporte;
GRANT SELECT ON dbo.TECNICOS TO rol_soporte;
GRANT EXECUTE ON dbo.usp_CambiarEstadoReclamo TO rol_soporte;

GRANT SELECT ON SCHEMA::dbo TO rol_lectura;
DENY SELECT ON dbo.AUDITORIA_RECLAMOS TO rol_lectura;
GO

-- =========================================================================
-- 2. ROW-LEVEL SECURITY (RLS) EN dbo.RECLAMOS
-- =========================================================================
IF SCHEMA_ID(N'seg') IS NULL
    EXEC(N'CREATE SCHEMA seg;');
GO

IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'ReclamosPolicy')
    DROP SECURITY POLICY seg.ReclamosPolicy;
GO

CREATE OR ALTER FUNCTION seg.fn_rls_Reclamos (@IdTecnico INT)
RETURNS TABLE
WITH SCHEMABINDING
AS
RETURN
(
    SELECT 1 AS Permitido
    WHERE IS_MEMBER(N'db_owner') = 1
       OR IS_ROLEMEMBER(N'rol_lectura') = 1
       OR (
           IS_ROLEMEMBER(N'rol_soporte') = 1
           AND @IdTecnico IS NOT NULL
           AND USER_NAME() = CONCAT(N'tec_', @IdTecnico)
       )
);
GO

CREATE SECURITY POLICY seg.ReclamosPolicy
    ADD FILTER PREDICATE seg.fn_rls_Reclamos(IdTecnico) ON dbo.RECLAMOS
    WITH (STATE = ON);
GO

GRANT SELECT ON seg.fn_rls_Reclamos TO rol_soporte;
GO

IF USER_ID(N'usr_ventas_demo') IS NULL CREATE USER usr_ventas_demo WITHOUT LOGIN;
IF USER_ID(N'usr_soporte_demo') IS NULL CREATE USER usr_soporte_demo WITHOUT LOGIN;
IF USER_ID(N'usr_lectura_demo') IS NULL CREATE USER usr_lectura_demo WITHOUT LOGIN;
IF USER_ID(N'tec_2') IS NULL CREATE USER tec_2 WITHOUT LOGIN;

ALTER ROLE rol_ventas ADD MEMBER usr_ventas_demo;
ALTER ROLE rol_soporte ADD MEMBER usr_soporte_demo;
ALTER ROLE rol_lectura ADD MEMBER usr_lectura_demo;
ALTER ROLE rol_soporte ADD MEMBER tec_2;
GO

-- =========================================================================
-- 3. DESEMPENO: INDICES NON-CLUSTERED Y COMPARACION BEFORE / AFTER
-- =========================================================================
SET STATISTICS IO, TIME ON;

-- Consulta ANTES de indices
SELECT c.Dni, c.Nombres, f.NumeroFactura, f.MontoTotal, f.EstadoPago
FROM dbo.FACTURAS f
INNER JOIN dbo.VENTAS v ON f.IdVenta = v.IdVenta
INNER JOIN dbo.CLIENTES c ON v.IdCliente = c.IdCliente
WHERE f.EstadoPago = 'PENDIENTE';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FACTURAS_EstadoPago_Incl' AND object_id = OBJECT_ID(N'dbo.FACTURAS'))
    CREATE NONCLUSTERED INDEX IX_FACTURAS_EstadoPago_Incl
        ON dbo.FACTURAS (EstadoPago)
        INCLUDE (IdVenta, IdContrato, NumeroFactura, MontoTotal)
        ON FG_OPERACIONES;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_VENTAS_IdCliente_Fecha' AND object_id = OBJECT_ID(N'dbo.VENTAS'))
    CREATE NONCLUSTERED INDEX IX_VENTAS_IdCliente_Fecha
        ON dbo.VENTAS (IdCliente, FechaVenta DESC)
        INCLUDE (IdEmpleado, TotalVenta, Estado)
        ON FG_OPERACIONES;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RECLAMOS_Tecnico_Estado' AND object_id = OBJECT_ID(N'dbo.RECLAMOS'))
    CREATE NONCLUSTERED INDEX IX_RECLAMOS_Tecnico_Estado
        ON dbo.RECLAMOS (IdTecnico, Estado)
        INCLUDE (IdCliente, FechaReclamo)
        ON FG_OPERACIONES;

-- Consulta DESPUES de indices
SELECT c.Dni, c.Nombres, f.NumeroFactura, f.MontoTotal, f.EstadoPago
FROM dbo.FACTURAS f
INNER JOIN dbo.VENTAS v ON f.IdVenta = v.IdVenta
INNER JOIN dbo.CLIENTES c ON v.IdCliente = c.IdCliente
WHERE f.EstadoPago = 'PENDIENTE';

SET STATISTICS IO, TIME OFF;
GO

-- =========================================================================
-- 4. PRUEBAS RAPIDAS (T-SQL + SEGURIDAD + RLS)
-- =========================================================================
DECLARE @IdCli INT, @MsgCli VARCHAR(200);
EXEC dbo.usp_RegistrarCliente '74112233', 'Camila Vargas Soto', '984332211', 'camila@mail.com', @IdCli OUTPUT, @MsgCli OUTPUT;
SELECT @IdCli AS IdCliente, @MsgCli AS Mensaje;
GO

DECLARE @IdCli INT = (SELECT IdCliente FROM dbo.CLIENTES WHERE Dni = '74112233');
DECLARE @IdCon INT, @PrecioCon DECIMAL(10,2);
EXEC dbo.usp_ActivarContratoYPromocion @IdCli, 1, 1, NULL, @IdCon OUTPUT, @PrecioCon OUTPUT;
SELECT @IdCon AS IdContrato, @PrecioCon AS PrecioConDescuento;
GO

DECLARE @IdCli INT = (SELECT IdCliente FROM dbo.CLIENTES WHERE Dni = '74112233');
DECLARE @IdVen INT, @IdFac INT;
EXEC dbo.usp_ProcesarVentaYFacturar @IdCli, 1, 2, NULL, NULL, 'F001-00000201', @IdVen OUTPUT, @IdFac OUTPUT;
SELECT @IdVen AS IdVenta, @IdFac AS IdFactura;
SELECT IdEquipo, Marca, Modelo, Stock FROM dbo.EQUIPOS WHERE IdEquipo = 2; -- Debe bajar de 20 a 19
GO

DECLARE @IdFac INT = (SELECT IdFactura FROM dbo.FACTURAS WHERE NumeroFactura = 'F001-00000201');
DECLARE @SaldoRest DECIMAL(10,2), @EstadoFac VARCHAR(20);
EXEC dbo.usp_AplicarPagoFactura @IdFac, 2, 899.00, @SaldoRest OUTPUT, @EstadoFac OUTPUT;
SELECT @SaldoRest AS SaldoRestante, @EstadoFac AS EstadoFactura;
GO

DECLARE @EstRec VARCHAR(20), @FilasRec INT;
EXEC dbo.usp_CambiarEstadoReclamo 1, 1, 'EN_ATENCION', @EstRec OUTPUT, @FilasRec OUTPUT;
SELECT * FROM dbo.AUDITORIA_RECLAMOS;
GO

SELECT * FROM dbo.fn_ResumenVentasPorCliente(1);
GO

-- Prueba de acceso denegado (ErrorNum = 229)
EXECUTE AS USER = 'usr_ventas_demo';
BEGIN TRY
    DELETE FROM dbo.CLIENTES WHERE IdCliente = 1;
END TRY
BEGIN CATCH
    SELECT ERROR_NUMBER() AS ErrorNum, ERROR_MESSAGE() AS ErrorMsg;
END CATCH;
REVERT;
GO

-- Prueba RLS (tec_2 solo ve reclamos asignados a IdTecnico = 2)
EXECUTE AS USER = 'tec_2';
SELECT IdReclamo, IdTecnico, Estado FROM dbo.RECLAMOS;
REVERT;
GO