# Token nuevo: por qué sigue siendo temporal

## Lo que trae el token entregado

| Campo | Valor |
|---|---|
| Tipo | `USER` (token de usuario, no de Página) |
| App | PatriaCrAPI (`1967077070623502`) |
| Válido | sí |
| `expires_at` | 1785960000 = **hoy 05-ago-2026 20:00 UTC** (14:00 CST) |
| `data_access_expires_at` | 03-nov-2026 |
| Página accesible | Patria CR (`1626707244243538`) |
| Permisos | pages_manage_posts, pages_read_engagement, instagram_content_publish, etc. — completos |

Al canjearlo por el token de Página (`/me/accounts`), el token resultante es de
tipo `PAGE` pero **hereda la misma caducidad**: `expires_at` = hoy 20:00 UTC. No
es `0` (nunca caduca).

## Por qué no puedo generar el permanente por mi cuenta

El token de Página permanente se obtiene en dos pasos:

1. Canjear el token de usuario corto por uno **long-lived de usuario** (60 días):
   `GET /oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=TOKEN`
2. Pedir el token de Página con ese token largo: el resultado sale con
   `expires_at = 0`, es decir permanente.

El paso 1 exige el **App Secret** (clave secreta de la app de Meta). Meta no lo
expone por API por diseño: solo se ve en el panel de la app, en
Configuración → Básica → Clave secreta de la app, y hay que autenticarse con la
cuenta dueña. Yo no tengo acceso a ese panel; sin ese dato, el paso 1 es
imposible y todo token que yo derive hereda la caducidad del original.

Esa es la única razón. No es una limitación del sitio ni de los permisos: los
permisos ya están completos.

## Plan

1. Guardar el token de Página vigente para que la tanda pueda salir hoy.
2. Programar la tanda cada 15 minutos.
3. Pedir el App Secret para dejarlo permanente y no repetir esto cada 24 h.
