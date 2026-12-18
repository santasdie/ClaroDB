# ClaroBD Web

Interfaz web del **Proyecto Final de Base de Datos II – ClaroBD** (Universidad Nacional de Moquegua).
Backend en **Node.js + Express**, base de datos **SQL Server**, lista para subir a **GitHub** y desplegar en **Railway**.

La web no usa datos inventados: llama a los objetos creados en los scripts `01` a `03`.

| Panel | Usuario de BD | Qué demuestra |
|---|---|---|
| **Cliente** | `dbo` (cuenta de la web) | `fn_SaldoPendienteFactura`, `fn_CalcularPrecioConPromocion`, `fn_ResumenVentasPorCliente`, `usp_AplicarPagoFactura`, `trg_PAGOS_ValidarYActualizar` |
| **Asesor de ventas** | `usr_ventas_demo` (`rol_ventas`) con `EXECUTE AS USER` | `usp_RegistrarCliente`, `usp_ProcesarVentaYFacturar`, `usp_ActivarContratoYPromocion`, `trg_VENTAS_ControlarStock` |
| **Técnico de soporte** | `tec_N` (`rol_soporte`) con `EXECUTE AS USER` | **RLS** `seg.ReclamosPolicy` (la consulta no tiene WHERE), `usp_CambiarEstadoReclamo`, `trg_RECLAMOS_AuditarCambio` |
| **Supervisor** | `dbo` | KPIs, catálogo, facturas pendientes (`IX_FACTURAS_EstadoPago_Incl`), auditoría, filegroups y **pruebas de seguridad en vivo** (error 229, `trg_CLIENTES_BloquearBorrado`, DENY y RLS) |

Si no se configura ninguna base de datos, la web arranca en **modo demo**: una copia en memoria con las mismas reglas.
Así la página publicada nunca sale vacía.

---

## Estructura

```
clarobd-web/
├── server.js               # API Express (rutas, validación, errores en español)
├── src/
│   ├── db.js               # conexión a SQL Server (usuario/contraseña o Windows)
│   ├── repo-sql.js         # consultas a ClaroBD (SP, funciones, RLS, EXECUTE AS)
│   └── repo-demo.js        # modo demo en memoria
├── public/                 # interfaz (HTML + CSS + JS, sin frameworks)
├── scripts/init-db.js      # crea ClaroBD en un servidor vacío (Railway / Docker)
└── sql/                    # scripts 01-04 del proyecto + 05 extras para la web
```

---

## 1. Ejecutar en tu PC

Requisitos: [Node.js 18 o superior](https://nodejs.org).

```powershell
npm install
copy .env.example .env
```

Edita `.env` y elige **una** opción:

- **Usuario y contraseña de SQL Server** (`DB_SERVER`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`). Requiere TCP/IP activo y autenticación mixta.
- **Autenticación de Windows**: `DB_TRUSTED=true` y `DB_SERVER=.\SQLEXPRESS` (o `.` si es la instancia por defecto).
- **Ninguna**: borra `DB_SERVER` y arranca en modo demo.

Antes, en SQL Server Management Studio, ejecuta en orden `sql/01`, `02`, `03` y `05`.
También puedes hacerlo con `npm run init-db`, que los ejecuta solo y **no toca nada si ClaroBD ya existe**.

```powershell
npm start
```

Abre <http://localhost:3000>.

> Si PowerShell bloquea `npm` (error de `npm.ps1`), ejecuta
> `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force` o usa `npm.cmd install`.

---

## 2. Subir a GitHub

```powershell
git init
git add .
git commit -m "ClaroBD web"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/clarobd-web.git
git push -u origin main
```

`.env` y `node_modules/` están en `.gitignore`: **las contraseñas no se suben**.

---

## 3. Desplegar en Railway

### 3.1 La web

1. En [railway.com](https://railway.com) → **New Project** → **Deploy from GitHub repo** → elige `clarobd-web`.
2. Railway detecta Node.js y ejecuta `npm start`. No hace falta configurar el puerto: usa la variable `PORT` que Railway asigna.
3. En **Settings → Networking → Generate Domain** obtienes la URL pública.

Sin más variables, la web queda en **modo demo** (funciona igual para mostrar la interfaz).

### 3.2 SQL Server en Railway (para usar la base real)

Railway no tiene SQL Server "de un clic", pero puede correr la imagen oficial de Docker:

1. En el mismo proyecto: **+ New → Docker Image** → `mcr.microsoft.com/mssql/server:2022-latest`.
2. Variables de ese servicio:
   ```
   ACCEPT_EULA=Y
   MSSQL_SA_PASSWORD=<una contraseña fuerte: 8+ caracteres, mayúscula, minúscula, número y símbolo>
   MSSQL_PID=Developer
   TZ=America/Lima
   RAILWAY_RUN_UID=0
   ```
3. **Volume**: agrega uno montado en `/var/opt/mssql` para no perder los datos al reiniciar.
4. **Settings → Networking → TCP Proxy** en el puerto `1433`. Railway te da un host y un puerto públicos (por ejemplo `xxx.proxy.rlwy.net:12345`).
5. En el servicio de la **web**, agrega estas variables (el nombre `SQLServer` debe coincidir con el de tu servicio de base):
   ```
   DB_SERVER=${{SQLServer.RAILWAY_PRIVATE_DOMAIN}}
   DB_PORT=1433
   DB_DATABASE=ClaroBD
   DB_USER=sa
   DB_PASSWORD=${{SQLServer.MSSQL_SA_PASSWORD}}
   DB_ENCRYPT=false
   DB_TRUST_CERT=true
   ```
6. Crea la base **desde tu PC**, apuntando al TCP Proxy (pon estos valores en tu `.env` local):
   ```
   DB_SERVER=xxx.proxy.rlwy.net
   DB_PORT=12345
   DB_USER=sa
   DB_PASSWORD=<la misma contraseña>
   ```
   ```powershell
   npm run init-db
   ```
   El script detecta que el servidor es Linux y cambia las rutas `C:\SQLData\` por `/var/opt/mssql/data/`.

> **Importante:** SQL Server pide **al menos 2 GB de RAM**. El plan de prueba gratuito de Railway
> puede no alcanzar; si el contenedor se reinicia solo, revisa los logs y el plan.
> Si no se puede, deja la web en modo demo y muestra la base real desde tu PC.

---

## 4. Seguridad

- Todas las consultas usan **parámetros** (`@Param`): no hay inyección SQL.
- La interfaz escapa todo texto antes de mostrarlo (evita XSS).
- Las acciones por rol usan `EXECUTE AS USER` en una **conexión aparte** que se cierra al terminar, para que el permiso suplantado nunca se mezcle con otras peticiones.
- Las pruebas de seguridad del supervisor corren dentro de una transacción con `ROLLBACK`: **nunca borran datos**.
- La web no tiene inicio de sesión: es una demostración académica. Cualquiera con la URL puede registrar datos.
  Para algo real habría que agregar autenticación y usar un login de SQL con permisos mínimos en vez de `sa`.

---

## 5. Archivos SQL

| Archivo | Lo ejecuta `init-db` | Contenido |
|---|---|---|
| `01_Estructura_y_Datos_ClaroBD.sql` | Sí | BD, filegroups, 14 tablas, datos iniciales |
| `02_Funciones_SP_y_Triggers_ClaroBD.sql` | Sí | 3 funciones, 5 SP, 4 triggers |
| `03_Seguridad_RLS_e_Indices_ClaroBD.sql` | Sí | roles, RLS, índices y pruebas |
| `04_Backups_y_Recuperacion_ClaroBD.sql` | **No** | respaldos y restauraciones (se hacen a mano) |
| `05_Extras_Web_ClaroBD.sql` | Sí | crea `tec_1`, `tec_2`… para el panel de soporte |
