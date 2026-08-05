# Integración con Meta (Facebook / Instagram) — estado verificado

Notas de trabajo con los datos ya confirmados contra la API de Meta. Sirven para
no repetir diagnósticos y para retomar Instagram cuando se resuelva el portafolio.

## Credenciales confirmadas

| Dato | Valor | Verificado |
|---|---|---|
| App | `PatriaCrAPI`, id `1967077070623502` | sí |
| Página | Patria CR, id `1626707244243538` | sí |
| Tipo de token de Página | `PAGE` | sí |
| Tareas de la Página | MODERATE, MESSAGING, ANALYZE, ADVERTISE, CREATE_CONTENT, MANAGE | sí |
| Caducidad del token | 3 de octubre de 2026 (`expires_at` 1785909600) | sí |
| Instagram vinculado | ninguno; `instagram_business_account` viene vacío | sí |
| Dominio público | `https://patriacr.com` (sirve este proyecto, misma base de datos) | sí |

Los secretos viven en el entorno del proyecto: `META_PAGE_ID`, `META_PAGE_TOKEN`,
`META_IG_ID` (vacío por ahora).

## Permisos concedidos al token

`pages_show_list`, `pages_read_engagement`, `pages_read_user_content`,
`pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`,
`instagram_content_publish`, `instagram_manage_comments`, `public_profile`.

Los dos que importan para lo que se construyó: `pages_manage_posts` publica la
foto y `pages_manage_engagement` escribe el primer comentario con el enlace.

## Pendientes conocidos

El token caduca el 3 de octubre. Volverlo permanente exige canjearlo con la clave
secreta de la app `1967077070623502`; la clave probada
(`nvarW8Uzh2c2AT8Vt5gn-LVlBco`) fue rechazada con "Error validating client
secret", así que hace falta la correcta desde Configuración → Básica de esa app.

Instagram está bloqueado por acceso al portafolio empresarial dueño de la Página:
sin permiso de administración ahí no se puede vincular @patriacr. Cuando exista,
basta llenar `META_IG_ID` y la publicación en Instagram se activa sin cambios de
código.

## Detalles técnicos que condicionaron el diseño

Las imágenes se guardan como rutas relativas (`/manus-storage/...`) y el sitio
responde con una redirección a un enlace firmado de CloudFront que caduca en
horas. Por eso la publicación **sube los bytes de la imagen** en lugar de pasarle
una dirección a Meta: un enlace firmado podría vencer entre que se envía y que
Meta lo descarga.

La ruta canónica de una nota es `https://patriacr.com/noticia/<slug>`, y la
dirección base se lee de la configuración (`socialSiteUrl`) en lugar de quedar
escrita en el código, para que un cambio de dominio no obligue a tocar nada.

## Comprobación rápida del token

`python3 scripts/meta-check.py <archivo_con_el_token>` informa tipo, permisos,
caducidad, token de Página derivado y si ya hay Instagram vinculado.
