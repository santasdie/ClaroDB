
-- =========================================================================
-- PROYECTO FINAL BASE DE DATOS II: ClaroBD
-- ARCHIVO 04: Backups (FULL, Filegroups, DIFF, LOG), Job Seguro y
--             3 Escenarios de Recuperacion ante Fallos (RPO / RTO)
-- =========================================================================
-- RPO objetivo: 15 minutos (backup de LOG cada 15 min)
-- RTO objetivo: 30 minutos (tiempo maximo para volver ONLINE)
-- Regla 3-2-1: 3 copias, 2 medios distintos, 1 copia fuera del sitio (nube)
-- =========================================================================

USE master;
GO

-- =========================================================================
-- 1. BACKUPS BASE (FULL + FILEGROUPS + DIFF + LOG)
-- =========================================================================
BACKUP DATABASE ClaroBD
TO DISK = N'C:\SQLBackups\ClaroBD_Base.bak'
WITH INIT, FORMAT, CHECKSUM, NAME = N'ClaroBD - Full Inicial', STATS = 10;
GO

BACKUP DATABASE ClaroBD
FILEGROUP = N'FG_CATALOGOS'
TO DISK = N'C:\SQLBackups\ClaroBD_FG_CATALOGOS.bak'
WITH INIT, CHECKSUM, NAME = N'ClaroBD - FG_CATALOGOS', STATS = 10;
GO

BACKUP DATABASE ClaroBD
FILEGROUP = N'FG_OPERACIONES'
TO DISK = N'C:\SQLBackups\ClaroBD_FG_OPERACIONES.bak'
WITH INIT, CHECKSUM, NAME = N'ClaroBD - FG_OPERACIONES', STATS = 10;
GO

-- Insertar dato nuevo para que DIFF y LOG contengan cambios reales
USE ClaroBD;
GO
IF NOT EXISTS (SELECT 1 FROM dbo.CLIENTES WHERE Dni = '75112233')
    INSERT INTO dbo.CLIENTES (Dni, Nombres, NumeroCelular, Correo)
    VALUES ('75112233', 'Mateo Quispe Ramos', '985443322', 'mateo@mail.com');
GO

USE master;
GO
BACKUP DATABASE ClaroBD
TO DISK = N'C:\SQLBackups\ClaroBD_Diff.bak'
WITH DIFFERENTIAL, INIT, CHECKSUM, NAME = N'ClaroBD - Diff', STATS = 10;
GO

BACKUP LOG ClaroBD
TO DISK = N'C:\SQLBackups\ClaroBD_Log1.trn'
WITH INIT, CHECKSUM, NAME = N'ClaroBD - Log 1', STATS = 10;
GO

-- =========================================================================
-- 2. AUTOMATIZACION CON SQL SERVER AGENT (CON MANEJO SEGURO PARA EXPRESS)
-- =========================================================================
BEGIN TRY
    USE msdb;

    IF EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = N'Job_ClaroBD_Backup_FULL')
        EXEC msdb.dbo.sp_delete_job @job_name = N'Job_ClaroBD_Backup_FULL';

    EXEC msdb.dbo.sp_add_job @job_name = N'Job_ClaroBD_Backup_FULL', @enabled = 1;
    EXEC msdb.dbo.sp_add_jobstep
        @job_name = N'Job_ClaroBD_Backup_FULL',
        @step_name = N'Backup Full ClaroBD',
        @subsystem = N'TSQL',
        @database_name = N'master',
        @command = N'
            DECLARE @Archivo NVARCHAR(260) = N''C:\SQLBackups\ClaroBD_FULL_'' + CONVERT(NVARCHAR(8), GETDATE(), 112) + N''.bak'';
            BACKUP DATABASE ClaroBD TO DISK = @Archivo WITH INIT, CHECKSUM, STATS = 10;
        ';
    EXEC msdb.dbo.sp_add_schedule
        @schedule_name = N'Sched_ClaroBD_FULL_Diario',
        @freq_type = 4, @freq_interval = 1,
        @active_start_time = 020000;
    EXEC msdb.dbo.sp_attach_schedule
        @job_name = N'Job_ClaroBD_Backup_FULL',
        @schedule_name = N'Sched_ClaroBD_FULL_Diario';
    EXEC msdb.dbo.sp_add_jobserver @job_name = N'Job_ClaroBD_Backup_FULL';
END TRY
BEGIN CATCH
    SELECT
        'Aviso SQL Agent (normal en SQL Server Express)' AS Nota,
        ERROR_MESSAGE() AS Detalle;
END CATCH;
GO

-- Verificacion de integridad de la base
USE ClaroBD;
GO
DBCC CHECKDB (N'ClaroBD') WITH NO_INFOMSGS, ALL_ERRORMSGS;
GO

-- =========================================================================
-- 3. ESCENARIOS DE RECUPERACION ANTE FALLOS (NORECOVERY / RECOVERY)
-- NOTA: Ejecutar cada escenario uno por uno en SSMS para medir su tiempo.
-- =========================================================================

/*
-- -------------------------------------------------------------------------
-- ESCENARIO 1: Caida total (FULL + DIFF + LOG)
-- -------------------------------------------------------------------------
USE master;
GO
ALTER DATABASE ClaroBD SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
DROP DATABASE ClaroBD;
GO

RESTORE DATABASE ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Base.bak'
WITH NORECOVERY, REPLACE;
GO

RESTORE DATABASE ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Diff.bak'
WITH NORECOVERY;
GO

RESTORE LOG ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Log1.trn'
WITH RECOVERY;
GO

USE ClaroBD;
SELECT IdCliente, Dni, Nombres FROM dbo.CLIENTES WHERE Dni = '75112233';
GO
*/

/*
-- -------------------------------------------------------------------------
-- ESCENARIO 2: Error humano (Restauracion a un punto en el tiempo STOPAT)
-- -------------------------------------------------------------------------
USE ClaroBD;
GO
DECLARE @HoraSegura DATETIME = GETDATE();
SELECT @HoraSegura AS HoraSegura_CopiarEstaFecha;
WAITFOR DELAY '00:00:05';

INSERT INTO dbo.CLIENTES (Dni, Nombres, NumeroCelular, Correo)
VALUES ('79999999', 'REGISTRO ERROR', '900000000', 'error@mail.com');
GO

USE master;
GO
BACKUP LOG ClaroBD
TO DISK = N'C:\SQLBackups\ClaroBD_Log_Tail.trn'
WITH INIT, NORECOVERY;
GO

RESTORE DATABASE ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Base.bak'
WITH NORECOVERY, REPLACE;
GO

RESTORE DATABASE ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Diff.bak'
WITH NORECOVERY;
GO

RESTORE LOG ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Log1.trn'
WITH NORECOVERY;
GO

-- Reemplazar la fecha por la devuelta en HoraSegura_CopiarEstaFecha
RESTORE LOG ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Log_Tail.trn'
WITH STOPAT = '2026-12-17 18:00:00.000', RECOVERY;
GO

USE ClaroBD;
SELECT IdCliente, Dni, Nombres FROM dbo.CLIENTES;
GO
*/

/*
-- -------------------------------------------------------------------------
-- ESCENARIO 3: Recuperacion por Filegroup (FG_OPERACIONES)
-- -------------------------------------------------------------------------
USE master;
GO
BACKUP LOG ClaroBD
TO DISK = N'C:\SQLBackups\ClaroBD_Log_FG.trn'
WITH INIT;
GO

RESTORE DATABASE ClaroBD
FILEGROUP = N'FG_OPERACIONES'
FROM DISK = N'C:\SQLBackups\ClaroBD_FG_OPERACIONES.bak'
WITH NORECOVERY;
GO

RESTORE LOG ClaroBD
FROM DISK = N'C:\SQLBackups\ClaroBD_Log_FG.trn'
WITH RECOVERY;
GO

USE ClaroBD;
SELECT name AS Archivo, state_desc AS Estado FROM sys.database_files;
GO
*/