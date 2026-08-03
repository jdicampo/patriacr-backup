# PatriaCR - TODO

## Base de datos y backend
- [x] Tabla `articles` (title, slug unico, description, body, imageUrl, section, rating 1-5, status draft/pending/published, publishedAt, source)
- [x] Tabla `subscribers` (email unico, createdAt, status)
- [x] Tabla `contactMessages` (name, email, subject, message, createdAt, read)
- [x] Tabla `siteConfig` (key/value: contactEmail, adsenseClientId, adsense slots, social links)
- [x] Tabla `automationRuns` (log de corridas de automatizacion)
- [x] Migracion generada con drizzle-kit y aplicada via webdev_execute_sql
- [x] Helpers de consulta en server/newsroomDb.ts
- [x] Routers tRPC: site (public) y admin (protegido)
- [x] Generador de slug unico desde el titulo

## Sitio publico
- [x] Header con logo PatriaCR, navegacion de 8 secciones e iconos sociales
- [x] Portada: hero principal + grid secundario ordenado por rating interno
- [x] Paginas de listado por seccion (sucesos, nacionales, deportes, internacionales, tecnologia, politica, entretenimiento, negocios)
- [x] Pagina de articulo individual por slug con imagen, titulo, descripcion, cuerpo, fecha, seccion
- [x] Iconos sociales (WhatsApp, Facebook, Instagram) en header, footer y paginas de articulo
- [x] Espacios AdSense: banner superior, sidebar, in-content (portada, secciones, articulos)
- [x] Popup de suscripcion al cargar la pagina que guarda el correo en la base de datos
- [x] Pagina/area de contacto con formulario que se envia al correo configurado
- [x] Bloque promocional de CloudLearningCenter.lat en la portada con imagen creada
- [x] Footer editorial con secciones, legal y redes
- [x] Diseno responsive estilo NYTimes mejorado (tipografia editorial, grid estructurado)
- [x] La calificacion 1-5 NO se muestra en el sitio publico

## Dashboard admin
- [x] Login protegido, solo administradores (adminProcedure + AdminShell)
- [x] Lista de noticias pendientes de aprobacion con acciones aprobar/rechazar
- [x] Editor de noticias (titulo, descripcion, cuerpo, imagen, seccion, slug)
- [x] Asignacion de calificacion 1-5 (interna)
- [x] Formulario para agregar noticias manualmente
- [x] Gestion de suscriptores (ver/exportar/eliminar)
- [x] Bandeja de mensajes de contacto
- [x] Configuracion: correo destino del contacto, AdSense, redes sociales
- [x] Panel de automatizacion con historial de corridas y ejecucion manual

## Automatizacion
- [x] Endpoint programado con auth de cron (server/scheduled.ts)
- [x] 3 noticias por seccion por corrida usando gpt-5-mini
- [x] Imagen generada por IA para cada articulo
- [x] Enfoque Costa Rica en Sucesos, Nacionales, Deportes, Politica, Entretenimiento
- [x] Enfoque global en Internacionales, Tecnologia, Negocios
- [x] Noticias generadas entran como pendientes de aprobacion
- [x] Deduplicacion por slug/titulo (buildUniqueSlug + listRecentTitles)
- [x] Handler /api/scheduled/newsroom montado y con auth de cron verificada
- [x] Comandos exactos de los 6 crons documentados en NOTES.md (requieren deploy previo)
- [ ] Ejecutar los 6 `manus-heartbeat create` una vez el usuario publique el sitio

## Calidad
- [x] Pruebas vitest para slug, secciones y flujo publico (10 pruebas pasando)
- [x] Verificacion visual de portada, seccion y contacto
- [x] Hero rediseniado y logo ampliado tras revision visual
- [x] Contenido inicial generado para las 8 secciones
- [x] Verificacion visual de portada, seccion y contacto
- [x] Verificacion visual de una nota individual (/noticia/:slug)
- [x] Verificacion visual autenticada del dashboard admin (sesion de diegommacr@gmail.com, rol admin)
- [x] Placeholder editorial por seccion para notas sin imagen (cuota de imagenes agotada)
- [x] Script scripts/backfill-images.mts para regenerar imagenes faltantes
- [x] Pruebas del enfoque geografico por seccion (server/newsroom.scope.test.ts)
- [x] Checkpoint guardado (e3aa762f)
- [x] Verificado: SiteHeader renderiza el logo PatriaCR subido (LOGO_URL)
- [x] Verificado: AdSlot inyecta el script real de AdSense y usa client/slot IDs desde siteConfig
- [x] Verificado: SubscribePopup persiste el correo via trpc.site.subscribe
- [x] Verificado: contacto guarda en DB y notifica al owner con el correo destino configurado
- [x] Entrega del formulario de contacto documentada en NOTES.md (guarda en DB + notifica al owner; SMTP requiere proveedor externo)
