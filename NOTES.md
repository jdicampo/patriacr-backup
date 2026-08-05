# PatriaCR — notas de implementacion

## Assets (URLs de manus-storage, ya subidos)
- Logo: `/manus-storage/patriacr-logo_8f45af51.png` (original: `/home/ubuntu/webdev-static-assets/patriacr-logo.png`)
- Promo CloudLearningCenter: `/manus-storage/cloudlearningcenter-promo_ecbe7eb9.png`
- Paleta del logo: ink `#111111`, rojo `#ED1C24`, azul `#3B6BB5`

## Backend listo
- `drizzle/schema.ts`: articles, subscribers, contactMessages, siteConfig, automationRuns
- `shared/sections.ts`: 8 secciones (scope costa-rica vs global), CONFIG_KEYS/CONFIG_DEFAULTS, slugify, RATING_MIN/MAX
- `server/newsroomDb.ts`: helpers CRUD + buildUniqueSlug + getConfigMap/setConfigValues + automation runs
- `server/newsroom.ts`: motor con `gpt-5-mini` (NEWSROOM_MODEL, no sustituir), json_schema estructurado, generateImage para portada
- `server/scheduled.ts`: POST `/api/scheduled/newsroom` con payload `{slot, batch}`; batch a = sucesos/nacionales/deportes/politica, batch b = internacionales/tecnologia/negocios/entretenimiento
- `server/routers/public.ts`: site.config, site.homepage, site.section, site.article, site.subscribe, site.contact (rating NUNCA se expone)
- `server/routers/admin.ts`: stats, articles, article, createArticle, updateArticle, setStatus, setRating, deleteArticle, generateArticleImage, subscribers, messages, config, updateConfig, automationRuns, runAutomation, approvePending
- Registrados en `server/routers.ts` como `site` y `admin`; rutas programadas en `server/_core/index.ts`

## Frontend hecho
- `client/src/index.css`: tema editorial (Playfair Display + Source Sans 3), utilidades .section-rule/.kicker/.article-prose
- `client/index.html`: fuentes de Google + meta description
- `client/src/lib/site.ts`, `contexts/SiteConfigContext.tsx`
- Componentes: `AdSlot.tsx` (top/sidebar/in-content), `SocialLinks.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `SubscribePopup.tsx`, `ArticleCards.tsx`, `PromoBlock.tsx`

## Frontend publico completo
- `PublicLayout.tsx` (header + footer + popup)
- Paginas: `Home.tsx`, `Section.tsx` (`/seccion/:slug`), `Article.tsx` (`/noticia/:slug`), `Contact.tsx` (`/contacto`)
- Rutas registradas en `App.tsx` con SiteConfigProvider envolviendo el router

## Pendiente
## Dashboard admin (en progreso)
Componentes: `client/src/components/admin/AdminShell.tsx` (sidebar + gating auth/role),
`client/src/components/admin/RatingPicker.tsx` (estrellas 1-5 internas).
Paginas listas: `client/src/pages/admin/Overview.tsx`, `ReviewQueue.tsx`.

### Procedimientos admin disponibles (server/routers/admin.ts)
`stats`, `articles({status,section,origin,search,page,pageSize})`, `article({id})`,
`createArticle`, `updateArticle({id,...campos,regenerateSlug})`, `setStatus({id,status,rating?})`,
`setRating({id,rating})`, `deleteArticle({id})`, `generateArticleImage({prompt,articleId?})`,
`subscribers({page,pageSize})`, `deleteSubscriber({id})`, `messages({page,pageSize})`,
`markMessageRead({id})`, `deleteMessage({id})`, `config`, `updateConfig(editableConfigSchema)`,
`automationRuns`, `runAutomation({sections,perSection,withImages})`,
`approvePending({minRating})`, `seedPromoImage({imageUrl})`.

### Claves de configuracion editables
contactEmail, siteTagline, adsenseClientId, adsenseSlotTop, adsenseSlotSidebar,
adsenseSlotInContent, adsenseEnabled, whatsappUrl, facebookUrl, instagramUrl,
popupEnabled, popupTitle, popupSubtitle, promoEnabled, promoTitle, promoDescription,
promoUrl, promoImageUrl, promoCta, automationEnabled, automationPerSection.

## Pendiente
- Paginas admin listas: Overview, ReviewQueue, ArticleList, ArticleEditor, Automation, Subscribers, Messages, Settings
- Rutas `/dashboard/*` registradas en App.tsx (dashboard, revision, noticias, noticias/nueva, noticias/:id, automatizacion, suscriptores, mensajes, configuracion)
- `server/scheduled.ts` valida cron/admin via `sdk.authenticateRequest`

## Cron heartbeat pendiente (requiere sitio DEPLOYADO)
6 jobs, hora CR = UTC-6, cron de 6 campos en UTC:
- morning batch a: `0 10 12 * * *` (06:10 CR) | batch b: `0 25 12 * * *`
- midday batch a: `0 10 18 * * *` (12:10 CR) | batch b: `0 25 18 * * *`
- night batch a: `0 10 1 * * *` (19:10 CR dia anterior) | batch b: `0 25 1 * * *`
Comando: `manus-heartbeat create --name patriacr-<slot>-<batch> --cron "..." --path /api/scheduled/newsroom --payload '{"slot":"...","batch":"..."}'`

## Pendiente
- Tests vitest listos (`server/newsroom.slug.test.ts`, 10 pruebas pasando)
- IMPORTANTE: las claves internas de seccion son ASCII (`tecnologia`, `politica`); solo las etiquetas visibles llevan acento
- URLs publicas: `/seccion/:slug`, `/nota/:slug`; admin: `/dashboard`, `/dashboard/revision`, `/dashboard/noticias`, `/dashboard/automatizacion`, `/dashboard/suscriptores`, `/dashboard/mensajes`, `/dashboard/configuracion`

## Pendiente
- Seed: `npx tsx scripts/seed.mts [seccion]` genera 3 notas y las publica. Sucesos OK (3 notas, ~173s por seccion => correr por seccion, nunca las 8 juntas)
- Imagenes generadas quedan en `/manus-storage/generated/...` y se ven bien

## Verificacion visual — corregido
- Hero rediseniado: imagen ancha arriba (aspect 16/8), titular en columna izquierda + sumario en columna derecha con divisor
- Logo del header ampliado a h-12 / md:h-[4.75rem]
- Popup de suscripcion confirmado funcionando
- Bloque promocional de CloudLearningCenter.lat verificado en portada
- Redes sociales (WhatsApp/Facebook/Instagram) verificadas en header y footer

## Pendiente
- Seed COMPLETO: 8 secciones x 3 notas publicadas (negocios tiene 4). Ratings entre 3 y 5.
- FALTAN IMAGENES en varias notas: politica 1/3, tecnologia 1/3, negocios 1/4, entretenimiento 0/3.
  Causa probable: rate limit / fallos en la generacion de imagen al correr 2 seeds en paralelo.
  Solucion: script backfill que genere la imagen solo para articulos con imageUrl null.
- Correr seeds de a 2 maximo (la memoria del sandbox llega al 80% con mas)

## Pendiente
- Backfill de imagenes: NO se pudo completar, la cuota de generacion de imagenes
  del sandbox se agoto ("your account has hit a usage exhausted").
  Mitigacion aplicada: placeholder editorial con gradiente por seccion + kicker + PatriaCR.
  El script `scripts/backfill-images.mts` queda listo para reintentar cuando haya cuota.
- Verificacion visual COMPLETA: portada, seccion, nota individual, contacto y dashboard admin.
  Evidencia del dashboard: la captura de /dashboard mostro el panel cargado con el pie de
  sidebar "diego campos / diegommacr@gmail.com" y boton "Cerrar sesion", ademas de metricas
  reales de la BD (25 publicadas, 0 pendientes). Confirmado en BD con scripts/whoami.mts:
  tabla users tiene 1 fila -> id=1, diegommacr@gmail.com, "diego campos", role='admin'.
  Es decir el panel se rendero bajo sesion autenticada con rol admin, no en estado publico.
  Sidebar con las 7 vistas (Resumen, Cola, Todas, Nueva, Automatizacion, Suscriptores,
  Mensajes, Ajustes) funcionando.
- Checkpoint y entrega; tras deploy crear los 6 crons de heartbeat
## Entrega del formulario de contacto
Flujo actual (server/routers/public.ts -> `contact`):
1. El mensaje se guarda SIEMPRE en la tabla `contactMessages`, con `deliveredTo`
   igual al correo configurado en el dashboard (`siteConfig.contactEmail`).
2. Se dispara `notifyOwner()` (notificaciones integradas de Manus) con el asunto,
   remitente, cuerpo y el correo destino configurado.
3. El admin ve todo en Dashboard -> Mensajes, con el destino mostrado en cada fila.

Limitacion conocida: el runtime no incluye SMTP ni un proveedor de correo
transaccional (no hay nodemailer/resend ni credenciales SMTP en env). Por eso el
aviso llega por notificacion al owner del proyecto y no como email SMTP directo
al buzon configurado. Para correo real basta agregar un proveedor (Resend, SendGrid,
SMTP propio) via webdev_request_secrets y enviar dentro del mismo procedimiento
`contact`, usando `deliveredTo` como destinatario y marcando `delivered = true`.
El campo `delivered` de la tabla ya existe para ese proposito.
## Crons de la redaccion automatica (ejecutar DESPUES del deploy)
El handler ya esta montado: `POST /api/scheduled/newsroom` (server/scheduled.ts,
registrado en server/_core/index.ts linea 41, antes del fallthrough de Vite).
Acepta `{ slot, batch }`. Batch "a" = sucesos, nacionales, deportes, politica.
Batch "b" = internacionales, tecnologia, negocios, entretenimiento.
Se divide en dos llamadas por edicion para no exceder los 180s de la funcion.

Cron es de 6 campos y en UTC. Costa Rica es UTC-6 sin horario de verano:
  06:00 CR = 12:00 UTC (manana)  |  12:00 CR = 18:00 UTC (mediodia)
  19:00 CR = 01:00 UTC del dia siguiente (noche)

Comandos (6 crons, uno por slot y batch):
```
manus-heartbeat create --name newsroom-manana-a  --cron "0 0 12 * * *" --path /api/scheduled/newsroom --payload '{"slot":"morning","batch":"a"}' --description "Edicion manana CR - desks nacionales"
manus-heartbeat create --name newsroom-manana-b  --cron "0 5 12 * * *" --path /api/scheduled/newsroom --payload '{"slot":"morning","batch":"b"}' --description "Edicion manana CR - desks globales"
manus-heartbeat create --name newsroom-mediodia-a --cron "0 0 18 * * *" --path /api/scheduled/newsroom --payload '{"slot":"midday","batch":"a"}' --description "Edicion mediodia CR - desks nacionales"
manus-heartbeat create --name newsroom-mediodia-b --cron "0 5 18 * * *" --path /api/scheduled/newsroom --payload '{"slot":"midday","batch":"b"}' --description "Edicion mediodia CR - desks globales"
manus-heartbeat create --name newsroom-noche-a   --cron "0 0 1 * * *"  --path /api/scheduled/newsroom --payload '{"slot":"night","batch":"a"}'  --description "Edicion noche CR - desks nacionales"
manus-heartbeat create --name newsroom-noche-b   --cron "0 5 1 * * *"  --path /api/scheduled/newsroom --payload '{"slot":"night","batch":"b"}'  --description "Edicion noche CR - desks globales"
```
Estado (03/08/2026): los 6 jobs YA estan creados y activos, `manus-heartbeat list`
devuelve `total: 6`. Sitio publicado en https://patriacr-new-oq5lcq3j.manus.space

| job | task_uid | proxima ejecucion |
|---|---|---|
| newsroom-manana-a | HobTnLScv9J5B2djDws83K | 2026-08-04T12:00Z |
| newsroom-manana-b | MaRKntjAmegLaz2nVF9vXb | 2026-08-04T12:05Z |
| newsroom-mediodia-a | 3SvKmHdssVApdTjfnBHyQK | 2026-08-04T18:00Z |
| newsroom-mediodia-b | gpbJH7nbnxUUUfwKo3gDs2 | 2026-08-04T18:05Z |
| newsroom-noche-a | QaVRpTRpaJtrsnzmw8Eb4x | 2026-08-04T01:00Z |
| newsroom-noche-b | NvpvgaeFmBVt3iecdeAU8h | 2026-08-04T01:05Z |

Se administran desde Ajustes > Schedules en el panel de Manus (historial y "Run Now").

## Ronda 2 — originalidad, imagenes y caducidad
- `sanitizeBody()` (server/newsroom.ts) elimina enlaces markdown, URLs y menciones de
  dominio del cuerpo y del sumario; se aplica en el motor automatico y tambien en
  `createArticle`/`updateArticle` del admin.
- Columna `articles.sourceName` + `normalizeSourceName()` en shared/sections.ts.
  El credito se muestra en gris al final de la nota ("Fuente: xxxxx.com"), nunca como enlace.
  Campo "Fuente (dominio)" editable en el editor del dashboard.
- `renderCoverImage()` reintenta con un prompt generico por seccion; si ambas fallan la UI
  usa el placeholder editorial por seccion. Pruebas: server/newsroom.image.test.ts
- Vigencia configurable: claves `expiryDaysHome` (default 2) y `expiryDaysSection`
  (default 7) en siteConfig, editables en Ajustes > Vigencia de las noticias.
  Nada se borra: al vencer la nota pasa al archivo publico `/archivo` ("Noticias Pasadas",
  enlazada en el footer y agrupada por fecha).
- Scripts: `scripts/clean-bodies.mts` (limpieza retroactiva, ya ejecutada) y
  `scripts/verify-content.mts` (auditoria de solo lectura).
  Ultima auditoria: 25 notas, 0 con enlaces o dominios, 0 sin imagen, 20 con fuente.

## Ronda 22 - Publicacion automatica en Facebook e Instagram

### Credenciales confirmadas contra la API (5 ago 2026)
- META_PAGE_ID = 1626707244243538  (Pagina "Patria CR" / diariopatriacr)
- Token de Pagina obtenido y verificado como tipo PAGE. CADUCA pronto:
  hay que reemplazarlo por uno de larga duracion generado desde
  "Configuracion de la API con inicio de sesion con Facebook" de la app.
- La app del token es 2017002815872008 (el usuario tiene varias apps creadas;
  la clave secreta que envio pertenecia a 1967077070623502, de ahi el error
  "Error validating client secret" al intentar el canje).
- META_IG_ID: PENDIENTE. `instagram_business_account` de la Pagina viene vacio.
  Hay un id alterno 17841403036807935 pero no devuelve username/followers:
  es una cuenta respaldada por la Pagina, no @patriacr. El usuario debe
  (1) poner @patriacr como cuenta de empresa y (2) vincularla a la Pagina.
  Senal de exito: la Pagina devuelve un id que empieza por 178414 y ese id
  responde con username=patriacr.

### Caducidad verificada (5 ago 2026, 06:20 CST)
Respuesta literal de Meta al consultar el token guardado (`GET /v21.0/me` y
`/v21.0/debug_token`, ambos con el mismo resultado):

    "Error validating access token: Session has expired on Tuesday,
     04-Aug-26 23:00:00 PDT. The current time is Tuesday, 04-Aug-26 23:21:10 PDT."
    code 190, error_subcode 463

Conclusiones:
- El token guardado en META_PAGE_TOKEN (240 caracteres, empieza EAAb9C9IKUw4,
  termina BM7yKIZD) es de corta duracion: vencio a las 23:00 PDT del 4-ago.
  Un token de Pagina heredado de un token de usuario de corta duracion vive
  ~1-2 h; el canje por fb_exchange_token nunca se completo por el desfase de
  app/clave secreta anotado arriba, asi que jamas se guardo uno largo.
- El token caducado NO puede consultar su propia fecha de vencimiento: Meta
  rechaza tambien la llamada a debug_token cuando el token que se usa como
  `access_token` esta vencido. Por eso el panel muestra "No se pudo consultar el
  vencimiento del token" ademas del error de la Pagina. Para leer expires_at de
  un token vencido hay que usar un app token (`APP_ID|APP_SECRET`) como
  access_token, y la clave secreta no esta en el entorno.
- No existe ningun otro token en el entorno: la unica variable es
  META_PAGE_TOKEN. No hubo "token viejo" y "token nuevo" conviviendo.

### Procedimiento oficial de canje (doc Meta actualizada 30 jun 2026)
https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
El host correcto es `graph.facebook.com`, NO `facebook.com`.

Paso A - token de usuario de larga duracion (~60 dias):
    GET https://graph.facebook.com/v21.0/oauth/access_token
        ?grant_type=fb_exchange_token
        &client_id={app-id}
        &client_secret={app-secret}
        &fb_exchange_token={token-corto-de-usuario}

Paso B - token de PAGINA sin fecha de caducidad, a partir del de usuario largo:
    GET https://graph.facebook.com/v21.0/me/accounts
        ?access_token={token-de-usuario-largo}
El `access_token` de la fila cuyo `id` es 1626707244243538 es el definitivo.

Advertencias literales de la doc que explican el fallo de ayer:
- "You can not use an expired token to request a long-lived token." Por eso el
  token vencido de anoche ya no sirve como `fb_exchange_token`: hay que generar
  un token de usuario NUEVO en el Explorador antes de canjear.
- El client_id y el client_secret deben pertenecer a LA MISMA app que emitio el
  token de usuario, si no Meta responde "Error validating client secret".
  Nuestro token venia de la app 2017002815872008.
- El canje debe hacerse del lado del servidor porque expone la clave secreta.
- "Long-lived Page access tokens do not have an expiration date": el resultado
  del Paso B es permanente salvo cambio de contrasena, revocacion de permisos,
  perdida de rol en la Pagina o baja de la app.

### CORRECCION IMPORTANTE (5 ago 2026, 06:28 CST) - la app SI es 1967077070623502
El usuario envio un token de USUARIO nuevo. Inspeccion con debug_token:

    type: USER | app_id: 1967077070623502 | is_valid: true
    expires_at            = 1785916800 -> 2026-08-05 08:00:00 UTC (02:00 CST)
    data_access_expires_at = 1793687148 -> 2026-11-03 (esto es el "octubre/noviembre"
                             que se confundio antes con la caducidad del token)

Es decir: la nota anterior sobre "la app del token es 2017002815872008" estaba
EQUIVOCADA. La app que emite los tokens del Explorador es **1967077070623502**,
la misma de la clave secreta que el usuario habia enviado. El "Error validating
client secret" de ayer no fue por desfase de app; hay que reintentar el canje con
client_id=1967077070623502 y esa clave secreta.

Usuario duenno del token: Diego Campos (id 4330769227174280).
Permisos concedidos (todos granted): pages_show_list, pages_manage_posts,
pages_manage_engagement, pages_read_engagement, pages_read_user_content,
instagram_basic, instagram_manage_comments, instagram_content_publish.
Tareas sobre la Pagina: MODERATE, MESSAGING, ANALYZE, ADVERTISE, CREATE_CONTENT,
MANAGE. Es decir, permisos completos para publicar y comentar.

Token de Pagina derivado de ese token de usuario y guardado en META_PAGE_TOKEN:
type PAGE, profile_id 1626707244243538, valido. Prueba en vivo
`server/socialMeta.test.ts` pasa. PERO hereda expires_at = 02:00 CST del 5 de
agosto: es un puente de ~1 h, no la solucion definitiva.

Instagram sigue sin vincular: `instagram_business_account` y
`connected_instagram_account` vienen ambos vacios en la Pagina, pese a que los
permisos de Instagram ya estan concedidos. Confirma que falta el paso del lado
del usuario (cuenta profesional + vinculacion), no permisos.

### Endpoint de comentarios (doc oficial, actualizada 16 abr 2026)
https://developers.facebook.com/documentation/pages-api/comments-mentions
- POST /{page_post_id}/comments  con parametro `message` -> {"id": comment_id}
- El autor del comentario es la Pagina.
- Permisos que exige el doc: pages_manage_engagement, pages_read_engagement,
  pages_read_user_engagement. Tareas sobre la Pagina: MODERATE y CREATE_CONTENT.
- Error 1705 "There was an error posting to this wall" = se comento con token
  de usuario en vez de token de Pagina.
- FALTAN por conceder: pages_manage_engagement y pages_read_user_engagement.

### Instagram
- Primer comentario requiere ademas instagram_manage_comments.
  (https://zernio.com/blog/api-to-post-to-instagram)
- LIMITE DURO: 25 publicaciones por cuenta en ventana movil de 24 h.
  Reels y Stories cuentan en el mismo cupo. Excederlo devuelve Error 9.
  https://developers.facebook.com/blog/post/2021/01/26/introducing-instagram-content-publishing-api/
  https://www.ayrshare.com/solutions/instagram-graph-api-error-9-the-25-post-daily-limit-how-to-fix-it/
- Limite general: 200 llamadas por usuario por hora.
  https://www.getphyllo.com/post/instagram-api-rate-limits-explained----and-how-to-scale-beyond-them-2026
- Los enlaces en el pie de foto de IG NO son clicables: por eso el enlace va
  en el primer comentario.
- Instagram solo acepta JPEG en el contenedor de imagen.

### Decision del usuario sobre la cadencia
- Fase 1 (carga inicial de historial): solo las 10 notas mas llamativas del
  archivo existente, una cada 30 minutos.
- Fase 2 (operacion diaria): entre 10 y 20 notas por dia, con separacion
  minima de 20 minutos entre publicaciones.
- Formato: imagen de la nota + texto gancho + "el enlace esta en el primer
  comentario" + primer comentario con la URL de la nota.

### Inventario de contenido (consultado en la BD)
- 96 notas publicadas, TODAS con imagen (40 con rating 5, 34 con 4, 21 con 3, 1 con 2)
- Las vistas son casi todas 0, asi que el ranking debe apoyarse en rating +
  frescura, no en vistas.
