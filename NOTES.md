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
