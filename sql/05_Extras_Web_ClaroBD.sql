-- =========================================================================
-- PROYECTO FINAL BASE DE DATOS II: ClaroBD
-- ARCHIVO 05 (opcional): Extras para la interfaz web
-- Ejecutar DESPUES de los archivos 01, 02 y 03.
-- =========================================================================

USE ClaroBD;
GO

-- El archivo 03 solo crea el usuario tec_2. Para que el panel de soporte
-- funcione con cualquier tecnico, se crea un usuario tec_<IdTecnico> por
-- cada tecnico registrado y se agrega a rol_soporte (asi la politica RLS
-- seg.ReclamosPolicy le muestra solo sus reclamos).
DECLARE @IdTecnico INT, @Usuario SYSNAME, @Sql NVARCHAR(400);

DECLARE cur CURSOR LOCAL FAST_FORWARD FOR
    SELECT IdTecnico FROM dbo.TECNICOS;

OPEN cur;
FETCH NEXT FROM cur INTO @IdTecnico;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @Usuario = CONCAT(N'tec_', @IdTecnico);

    IF USER_ID(@Usuario) IS NULL
    BEGIN
        SET @Sql = N'CREATE USER ' + QUOTENAME(@Usuario) + N' WITHOUT LOGIN;';
        EXEC sys.sp_executesql @Sql;
    END;

    IF IS_ROLEMEMBER(N'rol_soporte', @Usuario) = 0
    BEGIN
        SET @Sql = N'ALTER ROLE rol_soporte ADD MEMBER ' + QUOTENAME(@Usuario) + N';';
        EXEC sys.sp_executesql @Sql;
    END;

    FETCH NEXT FROM cur INTO @IdTecnico;
END;
CLOSE cur;
DEALLOCATE cur;
GO

-- Verificacion
SELECT dp.name AS Usuario, r.name AS Rol
FROM sys.database_role_members rm
INNER JOIN sys.database_principals dp ON dp.principal_id = rm.member_principal_id
INNER JOIN sys.database_principals r ON r.principal_id = rm.role_principal_id
WHERE r.name LIKE 'rol[_]%'
ORDER BY r.name, dp.name;
GO
