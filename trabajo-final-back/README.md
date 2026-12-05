# Backend del sistema de facturación

El backend conecta la aplicación con PostgreSQL. Clientes permite registrar, consultar, editar y desactivar titulares, conservando sus datos y contratos.

## Preparación local desde una base vacía

Requisitos: Node.js 22 o superior, PostgreSQL 18 instalado y en ejecución, y una copia del repositorio. Los siguientes comandos corresponden a PowerShell y parten de la raíz del repositorio. La ruta de PostgreSQL puede variar según la instalación.

La preparación utiliza una base **nueva** llamada `folio_local`. Si ese nombre ya existe, debe elegirse otro tanto en el comando como en `DB_URL`. No es necesario borrar ninguna base.

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h 127.0.0.1 -p 5432 -U postgres -W folio_local
cd trabajo-final-back
npm ci
Copy-Item .env.example .env
notepad .env
```

El comando de creación solicita la contraseña del usuario PostgreSQL. En `.env`, `DB_URL` debe contener ese usuario y contraseña, el puerto y el nombre de la base recién creada. Los valores de la plantilla son orientativos; una contraseña con caracteres especiales debe codificarse para una URL. `PORT` configura el puerto de la API y `FRONTEND_URL` la dirección del frontend.


```powershell
npm run db:status
npm run db:migrate
npm run db:status
npm run dev
```

El primer estado muestra la migración pendiente. Después de aplicarla, debe aparecer como aplicada. La API queda disponible en `http://127.0.0.1:3001`. `npm start` inicia el mismo servidor sin recarga automática.

En una segunda terminal, desde la raíz del repositorio:

```powershell
cd trabajo-final
npm ci
npm run dev -- --port 5173 --strictPort
```

La vista de Clientes se abre en `http://localhost:5173/#clientes`. En desarrollo, Vite dirige las solicitudes al backend en el puerto 3001. Ambos procesos deben permanecer iniciados.

## Comprobación de la instalación

Desde otra terminal:

```powershell
curl.exe -i http://127.0.0.1:3001/health
curl.exe -i http://127.0.0.1:3001/clientes
```

Ambas respuestas deben tener estado 200. En una base recién preparada, Clientes devuelve `[]`. El formulario permite crear un cliente ficticio con solo el nombre, editarlo y desactivarlo. Después de la baja deja de aparecer en el listado de activos, pero se conserva en la base.

Una conexión rechazada indica que la API no está disponible. Una respuesta HTTP 500 indica que la API respondió con un error; entre las causas posibles está un esquema sin preparar. `/health` comprueba la conexión, no la existencia de tablas ni las reglas del negocio.

## Migraciones

`npm run db:migrate` ejecuta los archivos SQL de `migrations` en orden y registra sus versiones en `folio_migrations`. La migración inicial crea las nueve tablas, restricciones, índices, columna generada de total y dos vistas del [diseño de datos](../docs/base-de-datos.md). No carga clientes, provincias ni otros datos de ejemplo.

El comando puede repetirse: las versiones aplicadas no se vuelven a ejecutar. Se comprueba su contenido para detectar cambios en archivos ya aplicados; las modificaciones futuras requieren una nueva versión. La ejecución utiliza una transacción y un bloqueo para evitar aplicaciones simultáneas. Un error revierte los cambios de esa ejecución.

Una base con objetos previos y sin historial de migraciones se rechaza. Su incorporación requiere una migración específica y queda fuera de esta instalación. No hay comandos automáticos de borrado ni uso de `sync`. El inicio de la API tampoco aplica migraciones.

## Gestión de clientes

El nombre es obligatorio. Razón social, identificación fiscal, teléfono, domicilio, correo y provincia son opcionales. Una provincia informada debe estar registrada. La identificación fiscal no puede repetirse, incluso si pertenece a un cliente inactivo.

| Operación | Ruta | Resultado |
|---|---|---|
| Alta | `POST /clientes` | Registra un cliente. Ejemplo: `{"nombre":"Empresa Sur"}`. |
| Listado | `GET /clientes` | Muestra clientes activos. |
| Consulta | `GET /clientes/:id` | Devuelve un cliente activo o inactivo. |
| Edición | `PUT /clientes/:id` | Actualiza los campos enviados de un cliente activo. |
| Baja | `DELETE /clientes/:id` | Desactiva al cliente sin borrar sus contratos. |

## Pruebas y alcance de la verificación

Desde la carpeta del backend, `npm test` ejecuta la suite existente. Para incluir las pruebas con PostgreSQL, se utiliza una base de pruebas separada:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h 127.0.0.1 -p 5432 -U postgres -W folio_pruebas
$env:CLIENTES_TEST_DB_URL = "postgresql://postgres:CLAVE_CODIFICADA@127.0.0.1:5432/folio_pruebas"
npm test
Remove-Item Env:CLIENTES_TEST_DB_URL
```

La prueba de Clientes utiliza el SQL versionado de la migración inicial dentro de un esquema temporal, que elimina al terminar. Sin esa variable se omite la integración. Esa prueba no sustituye la comprobación de arranque con las migraciones y el navegador descrita arriba.

