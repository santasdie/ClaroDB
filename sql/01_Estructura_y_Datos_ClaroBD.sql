
-- =========================================================================
-- PROYECTO FINAL BASE DE DATOS II: ClaroBD
-- ARCHIVO 01: Carpetas, Base de Datos, Filegroups, Tablas y Datos Iniciales
-- =========================================================================

USE master;
GO

-- Crear carpetas fisicas si no existen
EXEC master.sys.xp_create_subdir N'C:\SQLData';
EXEC master.sys.xp_create_subdir N'C:\SQLBackups';
GO

-- Eliminar la BD si ya existe para iniciar limpio
IF DB_ID(N'ClaroBD') IS NOT NULL
BEGIN
    ALTER DATABASE ClaroBD SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE ClaroBD;
END;
GO

-- Crear ClaroBD separando catalogos y operaciones en filegroups
CREATE DATABASE ClaroBD
ON PRIMARY
(
    NAME = N'ClaroBD_Primary',
    FILENAME = N'C:\SQLData\ClaroBD_Primary.mdf',
    SIZE = 16MB,
    MAXSIZE = UNLIMITED,
    FILEGROWTH = 8MB
),
FILEGROUP FG_CATALOGOS
(
    NAME = N'ClaroBD_Catalogos',
    FILENAME = N'C:\SQLData\ClaroBD_Catalogos.ndf',
    SIZE = 16MB,
    MAXSIZE = UNLIMITED,
    FILEGROWTH = 8MB
),
FILEGROUP FG_OPERACIONES
(
    NAME = N'ClaroBD_Operaciones',
    FILENAME = N'C:\SQLData\ClaroBD_Operaciones.ndf',
    SIZE = 32MB,
    MAXSIZE = UNLIMITED,
    FILEGROWTH = 16MB
)
LOG ON
(
    NAME = N'ClaroBD_Log',
    FILENAME = N'C:\SQLData\ClaroBD_Log.ldf',
    SIZE = 16MB,
    MAXSIZE = UNLIMITED,
    FILEGROWTH = 8MB
);
GO

-- Modelo de recuperacion FULL (necesario para backups de log y punto en el tiempo)
ALTER DATABASE ClaroBD SET RECOVERY FULL;
GO

USE ClaroBD;
GO

-- =========================================================================
-- TABLAS DE CATALOGO (FG_CATALOGOS)
-- =========================================================================
CREATE TABLE dbo.TIENDAS (
    IdTienda INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    NombreTienda VARCHAR(100) NOT NULL,
    Direccion VARCHAR(200) NOT NULL,
    Ciudad VARCHAR(80) NOT NULL,
    Estado BIT NOT NULL DEFAULT (1)
) ON FG_CATALOGOS;

CREATE TABLE dbo.EMPLEADOS (
    IdEmpleado INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdTienda INT NOT NULL REFERENCES dbo.TIENDAS(IdTienda),
    Dni CHAR(8) NOT NULL UNIQUE CHECK (Dni NOT LIKE '%[^0-9]%' AND LEN(Dni) = 8),
    NombreCompleto VARCHAR(120) NOT NULL,
    Cargo VARCHAR(60) NOT NULL,
    Estado BIT NOT NULL DEFAULT (1)
) ON FG_CATALOGOS;

CREATE TABLE dbo.EQUIPOS (
    IdEquipo INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Marca VARCHAR(60) NOT NULL,
    Modelo VARCHAR(80) NOT NULL,
    Precio DECIMAL(10,2) NOT NULL CHECK (Precio >= 0),
    Stock INT NOT NULL DEFAULT (0) CHECK (Stock >= 0)
) ON FG_CATALOGOS;

CREATE TABLE dbo.PLANES (
    IdPlan INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    NombrePlan VARCHAR(80) NOT NULL,
    PrecioPlan DECIMAL(10,2) NOT NULL CHECK (PrecioPlan >= 0),
    DatosGB INT NOT NULL CHECK (DatosGB >= 0)
) ON FG_CATALOGOS;

CREATE TABLE dbo.PROMOCIONES (
    IdPromocion INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdPlan INT NULL REFERENCES dbo.PLANES(IdPlan),
    NombrePromocion VARCHAR(100) NOT NULL,
    Descuento DECIMAL(5,2) NOT NULL CHECK (Descuento >= 0 AND Descuento <= 100),
    FechaInicio DATE NOT NULL,
    FechaFin DATE NOT NULL,
    CHECK (FechaFin >= FechaInicio)
) ON FG_CATALOGOS;

CREATE TABLE dbo.METODO_PAGO (
    IdMetodoPago INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    TipoPago VARCHAR(40) NOT NULL,
    Banco VARCHAR(60) NULL,
    NumeroTarjeta VARCHAR(25) NULL,
    FechaVencimiento DATE NULL
) ON FG_CATALOGOS;

CREATE TABLE dbo.TECNICOS (
    IdTecnico INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Nombre VARCHAR(120) NOT NULL,
    Especialidad VARCHAR(80) NOT NULL,
    ZonaAsignada VARCHAR(80) NOT NULL,
    Disponibilidad BIT NOT NULL DEFAULT (1)
) ON FG_CATALOGOS;
GO

-- =========================================================================
-- TABLAS OPERATIVAS Y AUDITORIA (FG_OPERACIONES)
-- =========================================================================
CREATE TABLE dbo.CLIENTES (
    IdCliente INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    Dni CHAR(8) NOT NULL UNIQUE CHECK (Dni NOT LIKE '%[^0-9]%' AND LEN(Dni) = 8),
    Nombres VARCHAR(120) NOT NULL,
    NumeroCelular VARCHAR(15) NOT NULL,
    Correo VARCHAR(120) NULL,
    FechaRegistro DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME())
) ON FG_OPERACIONES;

CREATE TABLE dbo.CONTRATOS_PLAN (
    IdContrato INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdCliente INT NOT NULL REFERENCES dbo.CLIENTES(IdCliente),
    IdPlan INT NOT NULL REFERENCES dbo.PLANES(IdPlan),
    IdPromocion INT NULL REFERENCES dbo.PROMOCIONES(IdPromocion),
    FechaInicio DATE NOT NULL,
    Estado VARCHAR(20) NOT NULL DEFAULT ('ACTIVO') CHECK (Estado IN ('ACTIVO', 'SUSPENDIDO', 'CANCELADO'))
) ON FG_OPERACIONES;

CREATE TABLE dbo.VENTAS (
    IdVenta INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdCliente INT NOT NULL REFERENCES dbo.CLIENTES(IdCliente),
    IdEmpleado INT NOT NULL REFERENCES dbo.EMPLEADOS(IdEmpleado),
    IdEquipo INT NULL REFERENCES dbo.EQUIPOS(IdEquipo),
    IdPlan INT NULL REFERENCES dbo.PLANES(IdPlan),
    FechaVenta DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME()),
    TotalVenta DECIMAL(10,2) NOT NULL CHECK (TotalVenta >= 0),
    Estado VARCHAR(20) NOT NULL DEFAULT ('COMPLETADA') CHECK (Estado IN ('COMPLETADA', 'ANULADA'))
) ON FG_OPERACIONES;

CREATE TABLE dbo.FACTURAS (
    IdFactura INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdVenta INT NULL REFERENCES dbo.VENTAS(IdVenta),
    IdContrato INT NULL REFERENCES dbo.CONTRATOS_PLAN(IdContrato),
    NumeroFactura VARCHAR(25) NOT NULL UNIQUE,
    FechaEmision DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME()),
    MontoTotal DECIMAL(10,2) NOT NULL CHECK (MontoTotal >= 0),
    EstadoPago VARCHAR(20) NOT NULL DEFAULT ('PENDIENTE') CHECK (EstadoPago IN ('PENDIENTE', 'PAGADA', 'VENCIDA', 'ANULADA'))
) ON FG_OPERACIONES;

CREATE TABLE dbo.PAGOS (
    IdPago INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdFactura INT NOT NULL REFERENCES dbo.FACTURAS(IdFactura),
    IdMetodoPago INT NOT NULL REFERENCES dbo.METODO_PAGO(IdMetodoPago),
    FechaPago DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME()),
    Monto DECIMAL(10,2) NOT NULL CHECK (Monto > 0)
) ON FG_OPERACIONES;

CREATE TABLE dbo.RECLAMOS (
    IdReclamo INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdCliente INT NOT NULL REFERENCES dbo.CLIENTES(IdCliente),
    IdTecnico INT NULL REFERENCES dbo.TECNICOS(IdTecnico),
    FechaReclamo DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME()),
    Motivo VARCHAR(100) NOT NULL,
    Descripcion VARCHAR(500) NOT NULL,
    Estado VARCHAR(20) NOT NULL DEFAULT ('ABIERTO') CHECK (Estado IN ('ABIERTO', 'EN_ATENCION', 'RESUELTO', 'CERRADO'))
) ON FG_OPERACIONES;

CREATE TABLE dbo.AUDITORIA_RECLAMOS (
    IdAuditoria INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IdReclamo INT NOT NULL,
    EstadoAnterior VARCHAR(20) NULL,
    EstadoNuevo VARCHAR(20) NULL,
    IdTecnicoAnterior INT NULL,
    IdTecnicoNuevo INT NULL,
    UsuarioSQL SYSNAME NOT NULL DEFAULT (ORIGINAL_LOGIN()),
    FechaCambio DATETIME2(0) NOT NULL DEFAULT (SYSDATETIME())
) ON FG_OPERACIONES;
GO

-- =========================================================================
-- DATOS INICIALES
-- =========================================================================
INSERT INTO dbo.TIENDAS (NombreTienda, Direccion, Ciudad) VALUES
    ('CAC Ilo Centro', 'Jr. Zepita 450', 'Ilo'),
    ('CAC Moquegua Plaza', 'Av. Balta 320', 'Moquegua');

INSERT INTO dbo.EMPLEADOS (IdTienda, Dni, NombreCompleto, Cargo) VALUES
    (1, '45127890', 'Carlos Mendoza Quispe', 'Asesor Comercial'),
    (2, '46981234', 'Valeria Mamani Flores', 'Ejecutiva de Ventas');

INSERT INTO dbo.EQUIPOS (Marca, Modelo, Precio, Stock) VALUES
    ('Samsung', 'Galaxy A55 5G', 1499.00, 15),
    ('Xiaomi', 'Redmi Note 13', 899.00, 20),
    ('Apple', 'iPhone 15', 3699.00, 8);

INSERT INTO dbo.PLANES (NombrePlan, PrecioPlan, DatosGB) VALUES
    ('Claro Max 69.90', 69.90, 90),
    ('Claro Max 95.90', 95.90, 140),
    ('Fibra Claro 200 Mbps', 79.00, 0);

INSERT INTO dbo.PROMOCIONES (IdPlan, NombrePromocion, Descuento, FechaInicio, FechaFin) VALUES
    (1, 'Portabilidad 20% Dscto', 20.00, '2026-01-01', '2026-12-31'),
    (2, 'Promo Full Datos', 15.00, '2026-01-01', '2026-12-31');

INSERT INTO dbo.METODO_PAGO (TipoPago, Banco, NumeroTarjeta, FechaVencimiento) VALUES
    ('Tarjeta Credito', 'BCP', '4557-XXXX-XXXX-1024', '2028-09-30'),
    ('Yape / Efectivo', NULL, NULL, NULL);

INSERT INTO dbo.TECNICOS (Nombre, Especialidad, ZonaAsignada) VALUES
    ('Luis Choquehuanca', 'Redes y Fibra Optica', 'Ilo'),
    ('Rosa Condori Apaza', 'Soporte Tecnico Movil', 'Moquegua');

INSERT INTO dbo.CLIENTES (Dni, Nombres, NumeroCelular, Correo) VALUES
    ('71234567', 'Diego Herrera Salas', '987654321', 'diego.herrera@mail.com'),
    ('72345678', 'Lucia Paredes Nina', '986112233', 'lucia.paredes@mail.com');

INSERT INTO dbo.CONTRATOS_PLAN (IdCliente, IdPlan, IdPromocion, FechaInicio, Estado) VALUES
    (1, 1, 1, '2026-11-10', 'ACTIVO'),
    (2, 3, NULL, '2026-12-01', 'ACTIVO');

INSERT INTO dbo.VENTAS (IdCliente, IdEmpleado, IdEquipo, IdPlan, TotalVenta, Estado) VALUES
    (1, 1, 1, 1, 1568.90, 'COMPLETADA'),
    (2, 2, 2, 3, 978.00, 'COMPLETADA');

INSERT INTO dbo.FACTURAS (IdVenta, IdContrato, NumeroFactura, MontoTotal, EstadoPago) VALUES
    (1, 1, 'F001-00000101', 1568.90, 'PAGADA'),
    (2, 2, 'F001-00000102', 978.00, 'PENDIENTE');

INSERT INTO dbo.PAGOS (IdFactura, IdMetodoPago, Monto) VALUES
    (1, 1, 1568.90);

INSERT INTO dbo.RECLAMOS (IdCliente, IdTecnico, Motivo, Descripcion, Estado) VALUES
    (1, 2, 'Facturacion', 'Cobro adicional en recibo del mes', 'ABIERTO');
GO
