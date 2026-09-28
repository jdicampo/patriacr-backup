# PatriaCR - TODO

## Ronda 24: publicacion manual en el panel de redes

- [x] El campo "Numero de la nota" debe aceptar el numero consecutivo visible (#190), no el id interno
      (findPublishableArticleByNumber busca primero por numeroNota y deja el id
      interno como respaldo; el mensaje de error ahora explica que numero usar)
- [x] Mostrar en el panel una lista de notas elegibles con su numero para no tener que adivinarlo
      (social.manualCandidates: notas publicadas, con imagen y que no han salido
      aun en la red elegida; al tocar una se llena el campo)
- [x] Pruebas vitest de la resolucion por numero y del filtrado de candidatas
      (server/socialDb.manual.test.ts, 7 pruebas; 282 en total)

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
      (SUPERADO en la ronda 9: ahora se publican al instante cuando la fuente
      esta en la lista blanca; ver "Ronda 9" al final del archivo)
- [x] Deduplicacion por slug/titulo (buildUniqueSlug + listRecentTitles)
- [x] Handler /api/scheduled/newsroom montado y con auth de cron verificada
- [x] Comandos exactos de los 6 crons documentados en NOTES.md (requieren deploy previo)
- [x] Ejecutar los 6 `manus-heartbeat create` (6 jobs activos: manana/mediodia/noche x lotes a y b)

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

## Ronda 2: originalidad, imagenes y caducidad

- [x] Campo `sourceName` en articles para la atribucion de fuente
- [x] Mostrar "Fuente: xxxxx.com" al final de la nota en gris pequenio
- [x] Eliminar enlaces externos del cuerpo (nunca linkear investing.com ni otros)
- [x] Reescritura original obligatoria en el prompt del motor de noticias
- [x] Garantizar imagen para toda nota nueva (reintento + fallback editorial por seccion)
- [x] Backfill: imagen generada para las 10 notas sin foto (0 notas sin imagen en DB)
- [x] Limpiar enlaces externos de las notas ya publicadas (scripts/clean-bodies.mts)
- [x] Config `homeExpiryDays` (default 2) editable en el dashboard
- [x] Config `sectionExpiryDays` (default 7) editable en el dashboard
- [x] Portada oculta notas con mas de N dias (sin borrarlas)
- [x] Secciones ocultan notas con mas de N dias (sin borrarlas)
- [x] Pagina publica /archivo con noticias pasadas agrupadas por fecha
- [x] Enlace "Noticias pasadas" en el footer
- [x] Pruebas de la logica de caducidad y de atribucion de fuente (server/newsroom.originality.test.ts, 25 pruebas)
- [x] Campo "Fuente (dominio)" editable en el editor de notas del dashboard
- [x] Saneamiento de enlaces aplicado tambien a notas creadas o editadas a mano
- [x] Pruebas del reintento y fallback de imagen (server/newsroom.image.test.ts)
- [x] Auditoria scripts/verify-content.mts: 25 notas, 0 con enlaces, 0 sin imagen, 20 con fuente

## Ronda 3: identidad visual

- [x] Recortar el margen blanco del logo y generar version de alta resolucion transparente (1056x320)
- [x] Duplicar el tamano del logo en el encabezado (movil 48px -> 88px, escritorio 76px -> 144px)
- [x] Ajustar el logo en footer (44 -> 96px), popup (36 -> 64px) y panel de redaccion
- [x] Verificacion visual en movil (375px) y escritorio (1280px)
- [x] Tipos y 29 pruebas vitest pasando tras el cambio

## Ronda 4: tarjetas de noticias de la portada

- [x] Hero: superponer titular sobre la imagen con degradado para maxima jerarquia
- [x] Tarjetas apiladas: contenedor con borde, hover elevado y linea de acento por seccion
- [x] Tarjetas de fila: acento lateral animado y mejor separacion
- [x] Etiqueta de seccion con fondo de color (section-chip) en lugar de solo texto
- [x] Metadatos visibles (tiempo relativo + minutos de lectura) en las tarjetas
- [x] Micro-interacciones: zoom de imagen y elevacion en hover con easing snappy
- [x] Verificacion visual en escritorio (1280) y movil (375)

## Ronda 5: reubicar "Lo ultimo"

- [x] Quitar "Lo ultimo" de la columna lateral del bloque de apertura
- [x] Colocar "Lo ultimo" como banda de 3 columnas al cierre de la portada
- [x] Rellenar el hueco lateral con "Tambien hoy" (resto de destacadas)
- [x] Verificar el nuevo orden en escritorio y movil
- [x] Tipos y 29 pruebas vitest pasando

## Ronda 6: buscador funcional

- [x] Helper de consulta en newsroomDb: buscar por titular, descripcion y cuerpo
- [x] Filtro por seccion y paginacion en el procedimiento publico
- [x] Procedimiento site.search en el router publico (solo notas publicadas)
- [x] Pagina /buscar con campo de texto, chips de seccion y resultados
- [x] Conectar la lupa del encabezado (escritorio y movil) al buscador
- [x] Estados de carga, vacio y sin resultados
- [x] Pruebas vitest de la logica de busqueda (9 pruebas, 38 en total)
- [x] Verificacion visual en escritorio y movil
- [x] Ranking: coincidencia en titular > entradilla > cuerpo
- [x] Contadores por seccion en los chips de filtro
- [x] Resaltado de las coincidencias en los resultados
- [x] Enlace "Buscar noticias" en el footer
- [x] El archivo historico tambien se incluye en la busqueda
- [x] Verificado: searchPublishedArticles filtra eq(status,'published') en resultados y contadores
- [x] Pruebas explicitas de que pending/rejected nunca aparecen en la busqueda (11 pruebas, 40 en total)
- [x] Verificado: estado de carga con spinner en /buscar y aviso "Buscando..." en la barra de resultados

## Ronda 7 - Reversion del buscador y revision de la nota principal

- [x] Quitar la caja de busqueda del encabezado (escritorio y movil), dejando la lupa decorativa como antes
- [x] Quitar el enlace Buscar del footer y la ruta /buscar
- [x] Frontend restaurado byte a byte al checkpoint 27178c3 (diff vacio en client/) y /buscar responde NotFound
- [x] Revisar el hueco vacio debajo de la nota principal en la portada
  - Diagnostico medido (playwright, 1280x900): imagenes OK (200 image/webp) y
    datos OK (lead + 4 secundarias). La fila del grid de apertura mide 920px
    porque la columna lateral la estira (Tambien hoy 230px + AdSlot sidebar
    275px + margenes). Como el grid usa `align-items: normal` (stretch), la
    columna del lead tambien mide 920px y `.news-card` con `h-full` hace que el
    `<article>` del hero ocupe 920px cuando su contenido real mide 425px:
    ~495px vacios entre la imagen y la rejilla de secundarias.
- [x] Arreglo: el hero ya no usa `.news-card` (que es `h-full`) y el grid de
      apertura usa `items-start`, asi que ninguna columna se estira
- [x] Verificado en escritorio (1280): el hero mide 426px y las secundarias
      arrancan en 898px, sin hueco (antes el hero se estiraba a 920px)
- [x] Verificado en movil (375): hero 394px seguido de la entradilla y la rejilla
- [x] Tipos limpios y 29 pruebas vitest pasando tras el arreglo
- [x] Corregir el error de React "<a> cannot contain a nested <a>" en la portada
      (el chip de seccion quedaba dentro del enlace de la foto del hero; ahora
      la foto y el texto superpuesto son hermanos y el titular tiene su propio enlace)
- [x] Verificado con playwright: 0 pares `a a` y 0 errores de consola en portada,
      seccion, archivo, contacto y nota individual
- [x] Tipos limpios y 29 pruebas vitest pasando
- [x] Igualar el tamano del logo del nav de escritorio al del logo del pie
      (encabezado y pie miden ambos 96px de alto en escritorio, verificado)
- [x] Agregar el favicon (icono CR) para la pestana del navegador: favicon.ico
      multi-tamano, PNG 32/192, apple-touch-icon 180 y manifest.webmanifest
- [x] Configurar Google AdSense con el publisher ca-pub-3027867043533831:
      script en index.html, meta google-adsense-account y adsenseClientId +
      adsenseEnabled guardados en la base de datos

## Nota (accion del usuario, fuera del alcance del codigo)

- [x] Dejar un unico script de AdSense: se elimina la inyeccion dinamica del
      loader en AdSlot.tsx y queda solo la etiqueta de client/index.html
- [x] Publicar /ads.txt con la linea autorizada de Google AdSense
      (google.com, pub-3027867043533831, DIRECT, f08c47fec0942fa0)
- [x] Bug corregido: en produccion /ads.txt devolvia el HTML del sitio. Ahora
      /ads.txt, /app-ads.txt y /robots.txt se sirven desde server/wellKnown.ts
      con handlers Express registrados antes del catch-all de la SPA, con
      content-type text/plain garantizado. Cubierto por server/wellKnown.test.ts
- [x] Verificado en el dominio publicado: patriacr.com/ads.txt responde 200 con
      text/plain y la linea correcta; robots.txt tambien; la meta
      google-adsense-account y el unico loader adsbygoogle.js son visibles para
      el user-agent Mediapartners-Google

Para que se muestren anuncios reales hay que crear los bloques de anuncio en la
cuenta de Google AdSense y pegar el ID de cada bloque en Admin > Ajustes
(Bloque superior, Bloque lateral, Bloque dentro del contenido). El publisher ID
y el script ya estan configurados en el sitio.

## Ronda 8: numeracion consecutiva y enlaces del panel

- [x] Diagnostico: el id de articles es autoincrement de TiDB, que asigna cache
      por nodo, de ahi los saltos 1, 30001, 60001, 90001. No se puede volver
      consecutivo sin romper las claves existentes
- [x] Columna `numeroNota` (int, indexada) agregada al esquema y migrada
- [x] Las 25 notas existentes numeradas 1..25 por fecha de creacion
- [x] insertArticle asigna MAX(numeroNota) + 1 en cada insercion nueva
- [x] Columna "N.º" visible en la lista de notas del panel
- [x] Numero visible en cada tarjeta de la cola de revision
- [x] Bug corregido: los enlaces del panel apuntaban a /dashboard/editar/:id y
      /dashboard/nueva, rutas inexistentes que caian en 404. Ahora usan
      /dashboard/noticias/:id y /dashboard/noticias/nueva en ArticleList.tsx,
      Overview.tsx, ReviewQueue.tsx y AdminShell.tsx
- [x] Bug adicional detectado en la auditoria de enlaces: el item "Ajustes" del
      menu lateral apuntaba a /dashboard/ajustes (inexistente). Corregido a
      /dashboard/configuracion
- [x] Auditoria completa: los 7 hrefs estaticos del panel coinciden con rutas
      registradas en App.tsx
- [x] Prueba server/routes.links.test.ts que falla si algun enlace del panel
      apunta a una ruta inexistente o si reaparecen las rutas retiradas
- [x] Tipos limpios y 36 pruebas vitest pasando

## Ronda 9: publicacion inmediata con verificacion de datos

- [x] La redaccion automatica publica al instante en vez de dejar la nota
      pendiente de aprobacion (config `autoPublish` = true)
- [x] Interruptor en Ajustes (autoPublish) para volver al modo revision manual
      cuando el usuario lo pida
- [x] Columnas `factChecked`, `factCheckScore` y `factCheckNote` en articles
- [x] Explicar al usuario como entrar al panel

### Criterio de veracidad: solo fuentes confiables (ajuste pedido por el usuario)

- [x] Primer intento descartado: verificacion semantica con un segundo modelo.
      Tardaba ~30 s por nota, se quedaba sin tokens y retenia notas legitimas
      por razones equivocadas. No sirve para publicacion desatendida
- [x] `shared/trustedSources.ts`: lista blanca de ~200 dominios (prensa de Costa
      Rica, prensa internacional, organismos multilaterales, federaciones
      deportivas, prensa tecnologica y fuentes primarias corporativas)
- [x] `isTrustedSource()` acepta match exacto, sufijo institucional (.go.cr,
      .ac.cr, .fi.cr, .gov, .int, .edu) y subdominios de un medio confiable
- [x] `server/factCheck.ts` reescrito: `checkDraft()` puro y sincrono, sin
      llamada al LLM, por lo que no agrega costo ni latencia a la corrida
- [x] Reglas de retencion: sin fuente, fuente fuera de la lista, sin titular,
      sin bajada, cuerpo menor a 400 caracteres o URLs sin procesar en el cuerpo
- [x] Pruebas vitest del nuevo flujo (15 pruebas en factCheck.test.ts, 51 en
      total), incluyendo el caso "falsonacion.com" que no debe pasar por
      terminar igual que un dominio confiable
- [x] Publicadas las 22 notas que estaban en la cola de revision (0 retenidas);
      estado final de la base: 49 publicadas, 0 pendientes
- [x] Costo diario de la automatizacion calculado con precios reales del
      catalogo (scripts/costEstimate.py): USD 0.0955/dia de redaccion

## Ronda 10: linea editorial declarada

Decision del usuario: PatriaCR adopta una linea editorial explicita, al estilo
de un medio con postura declarada. NO se publican falsedades: lo que cambia es
la seleccion de temas y el angulo, nunca los hechos.

- [x] `shared/editorialLine.ts`: directrices editoriales en un solo lugar
      (gobiernos que no se atacan, actores bajo fiscalizacion, reglas de veracidad)
- [x] Prompt del motor con las directrices: seleccion favorable a los gobiernos
      de Costa Rica, EE. UU. y El Salvador; sin ataques a esos tres
- [x] Regla dura en el prompt: prohibido inventar declaraciones, cifras o hechos;
      la fiscalizacion a la izquierda solo con cita textual verificable
- [x] Seccion Politica: Ejecutivo con enfoque de gestion, Legislativo y Judicial
      en tono institucional neutral
- [x] Nuevo turno `executive` que corre cada 2 horas buscando agenda del
      Ejecutivo y de Pueblo Soberano (obras, anuncios, indicadores, denuncias)
- [x] Las notas del turno `executive` entran con calificacion 5 (portada)
- [x] Cron de 2 horas registrado en Heartbeat y visible en el panel
      (`newsroom-ejecutivo-2h`, `0 30 */2 * * *`, taskUid N3qW2NQqbK4vmDBs2Cfon2)
- [x] Fiscalizacion programada de FA, PLN y el partido de Claudia Dobles
      (Villalta, Ariel Robles, Dobles) con cita textual obligatoria
- [x] Internacionales: enfoque pro-mercado y pro-alianza con EE. UU., critico de
      Venezuela, Cuba y Nicaragua
- [x] Panel de Automatizacion muestra la linea editorial vigente
- [x] Pagina publica /principios-editoriales que declara la postura del medio
      (requisito de transparencia para AdSense y para el lector)
- [x] Enlace a los principios editoriales en el footer
- [x] Pruebas vitest de las directrices (server/editorialLine.test.ts)
- [x] Pruebas vitest del turno `executive`: slot aceptado por el handler,
      secciones fijas, rating minimo 5 (server/newsroom.executive.test.ts,
      63 pruebas en total)
- [x] Costo recalculado: USD 0.229/dia (USD 6.88/mes) con hasta 96 notas diarias
- [x] La ronda del Ejecutivo puede cerrar sin publicar nada si no hay un hecho
      real y verificable, en lugar de forzar una nota

## Ronda 11: publicidad propia mientras AdSense aprueba

Contexto: los tres espacios muestran "Espacio disponible para Google AdSense",
lo que le indica al revisor que el sitio esta sin terminar. Se llenan con
creatividades propias de CloudLearningCenter.lat y el relevo a AdSense es
automatico en cuanto se guarden los IDs de bloque en Ajustes.

- [x] Revisar AdSlot.tsx y los activos existentes de CloudLearningCenter
- [x] Creatividad formato banner horizontal (espacio superior)
- [x] Creatividad formato vertical / cuadrado (espacio lateral)
- [x] Creatividad formato in-content (dentro del articulo)
- [x] AdSlot muestra la creatividad propia cuando el slot de AdSense esta vacio
- [x] AdSlot cambia solo a AdSense cuando el ID de bloque existe (sin tocar codigo)
- [x] Etiqueta "Publicidad" mantenida sobre cada espacio (requisito de AdSense)
- [x] Los tres espacios enlazan a CloudLearningCenter.lat con rel/target correctos
- [x] Pruebas vitest del relevo casa/AdSense por slot (14 pruebas nuevas)
- [x] Verificacion visual en escritorio y movil de los tres espacios
- [x] Interruptor "Publicidad propia" en Ajustes para apagar las creatividades
- [x] Creatividades recortadas (sin margenes blancos) para que llenen el marco
- [x] Creatividad movil dedicada del banner superior: el formato 5:1 quedaba
      ilegible a 375 px, asi que por debajo de `sm` se usa una pieza 4:3
- [x] Tipos limpios y 79 pruebas vitest pasando
- [x] Creatividad movil dedicada del banner superior: el formato 5:1 quedaba
      ilegible a 375 px, asi que por debajo de `sm` se usa una pieza 4:3
- [x] Tipos limpios y 79 pruebas vitest pasando

## Ronda 12: noticias reales y de ultimo momento

Reporte del usuario: las noticias salen desactualizadas. Causa raiz: el motor
nunca lee noticias reales, le pide al modelo que redacte "de memoria" y el
campo sourceName es inventado por el propio modelo. Ver notas-ronda12.md.

- [x] Modulo de ingesta que lea feeds RSS reales de medios de la lista blanca
      (server/newsFeeds.ts, 24 feeds verificados uno por uno con curl)
- [x] Ventana de frescura configurable (default 24 h) que descarte lo viejo
      (ajuste `newsFreshnessHours`, entre 2 y 168 horas)
- [x] Los titulares reales son el UNICO material permitido en el prompt
- [x] sourceName tomado del feed de origen, nunca inventado por el modelo
- [x] Guardar la URL y la fecha del articulo de origen en la base de datos
      (columnas `sourceUrl` y `sourcePublishedAt`, migracion aplicada)
- [x] Si no hay material fresco para una seccion, no se publica nada
      (la corrida devuelve `skipped` para distinguirlo de un fallo)
- [x] factCheck exige que la nota corresponda a un item real de la ingesta
      y que ese item este dentro de la ventana de frescura
- [x] Deduplicacion de titulares repetidos entre medios antes de redactar
- [x] Clasificacion por puntuacion tematica (titular pesa el triple que el
      resumen) para que cada seccion reciba material pertinente
- [x] aa.com.tr e hipertextual.com agregados a la lista blanca: son feeds en
      espaniol con fechas fiables y la prueba exige que todo feed sea confiable
- [x] Pruebas vitest del parseo de feeds, la ventana de frescura y el rechazo
      de notas sin respaldo (26 + 9 pruebas nuevas, 114 en total)
- [x] Corrida real verificada: notas nuevas con fecha y fuente comprobables
- [x] Revisar y despublicar las notas viejas ya publicadas

## Ronda 13: fuentes prioritarias del usuario y saneamiento de fechas

Decision del usuario: NO despublicar las 74 notas sin origen verificable, sino
corregirles la fecha de publicacion a la real del hecho. Ademas agregar 74 notas
nuevas y usar de aqui en adelante una lista de medios prioritarios por seccion,
con respaldo en otras fuentes confiables cuando no haya material nuevo relevante.

- [x] Verificar cual de los medios prioritarios expone RSS utilizable
      (21 de 22 medios utilizables; presidencia.go.cr sin RSS ni Google News)
- [x] Agregar a la lista blanca los dominios prioritarios que falten
- [x] Reestructurar los feeds por seccion en dos niveles: prioritario y respaldo
- [x] La ingesta agota los feeds prioritarios antes de recurrir al respaldo
- [x] Puente Google News (server/googleNews.ts) para los 10 medios sin RSS
- [~] Corregir la fecha de las 74 notas: SUPERADO por la Ronda 14. No tienen
  fecha real que consultar porque no corresponden a articulos reales
- [~] Publicar 74 notas nuevas: se replantea como repoblado verificado

## Ronda 14: eliminar el contenido inventado (instruccion del usuario)

El propietario detecto una nota atribuida a crhoy.com que ese medio nunca
publico ("Kenyel Mitchel regresa a Alajuelense", id 1290002, sourceUrl NULL).
Se confirmo que todas las notas sin sourceUrl fueron escritas por el modelo de
memoria, con el nombre del medio inventado por el propio modelo.
Instruccion recibida: "No invente noticias, solo usa noticias reales de los
medios que te pase, elimina las q no son reales".

- [x] Respaldar a JSON las notas sin sourceUrl antes de borrarlas
- [x] Eliminar de la base todas las notas sin sourceUrl verificable
- [x] Eliminar sus registros dependientes si existen (portada, relaciones)
- [x] factCheck: sin sourceUrl la nota NO se publica, ni siquiera como pendiente
- [x] El modelo no puede escribir el nombre de la fuente: se toma del feed
- [x] Prueba que garantice que un borrador sin sourceUrl nunca llega a published
- [x] Repoblar las ocho secciones con notas verificadas de los medios prioritarios
- [x] Verificar en el sitio que cada nota publicada enlaza a un articulo real
- [x] Mostrar el enlace al articulo original en la nota (trazabilidad publica)

## Ronda 15 — Imagenes reales, captacion y panel

- [x] Politica de imagenes: si la nota menciona a una persona identificable, NUNCA
      generar un rostro sintetico. Prioridad 1: foto real de uso libre de esa
      persona. Prioridad 2: imagen del contexto de la nota sin rostros
- [x] Buscar foto libre real (Wikimedia Commons / dominio publico) para personas
      mencionadas, guardando la atribucion de licencia
- [x] Regenerar las portadas ya creadas que muestren rostros sinteticos
- [x] Diagnosticar por que el motor omite notas relevantes visibles en los medios
      indicados por el usuario (feeds, ventana de frescura, descartes)
- [x] Ampliar la captacion para no dejar fuera titulares relevantes
- [x] Panel: mostrar el enlace de origen (sourceUrl) clicable en cada nota
- [x] Panel: filtro por fecha en el listado de noticias
- [x] Panel: aplicar estilo CSS similar al dashboard de cloudlearningcenter.lat
      (solo el panel, no el sitio publico)
- [x] Reembolso de creditos: se solicita en help.manus.im, no se procesa desde aqui

## Ronda 16

- [x] Quitar el hipervinculo de la fuente en la nota publica (solo nombre del medio, sin enlace)
- [x] Dejar de exponer sourceUrl e imageSourceUrl en la API publica
- [x] Mantener el enlace verificable solo en el panel de administracion

## Ronda 17 - Panel /crearnoticia

- [x] Seccion 1 FUENTE: enlace de la noticia (prioridad 1) con extraccion de contenido real
- [x] Seccion 1 FUENTE: pantallazo de la noticia leido por vision (OCR) para obtener los hechos
- [x] Seccion 1 FUENTE: video de la noticia transcrito para obtener los hechos
- [x] El material de la seccion 1 NUNCA se publica ni se guarda como portada
      (se guarda en crearnoticia/fuente, el paso publicar no lee esos campos)
- [x] Detector anti-pantallazo (nombre de archivo + revision visual) en server/screenshotDetector.ts
- [x] Seccion 2 MEDIOS: imagen a publicar con verificacion anti-pantallazo obligatoria
      (revision al subir y de nuevo al publicar; el boton se bloquea si fue rechazada)
- [x] Seccion 2 MEDIOS: video a publicar mostrado en la nota publica
- [x] Campo videoUrl en el esquema de articulos (migracion 0006 aplicada y verificada)
- [x] Portada por defecto cuando no hay medio propio: foto libre real o arte sin rostros
      (reutiliza renderCoverImage del motor automatico)
- [x] Redaccion con las reglas editoriales y verificacion de la nota (server/manualWriter.ts)
- [x] Pagina /crearnoticia protegida con la autenticacion existente del sitio (AdminShell + adminProcedure)
- [x] Vista previa editable antes de publicar (titular, bajada, cuerpo, seccion, rating, fuente, etiquetas)
- [x] Auditoria: los hechos extraidos quedan visibles en un desplegable de la vista previa
- [x] Enlace "Crear noticia" en el menu lateral del panel
- [x] Pruebas vitest: extractor, detector de pantallazos y politica de medios (159 pruebas pasando)
- [x] Verificacion visual en escritorio (1280) y movil (375)

## Ronda 18 - Acceso de editores al panel

- [x] Lista de correos autorizados como editores (shared/editorAccess.ts, incluye ntpa0218@gmail.com)
- [x] Promocion automatica a admin al iniciar sesion con un correo autorizado (upsertUser)
- [x] Mensaje de "cuenta sin permisos" explica la lista de editores
- [x] Pruebas vitest de la lista de correos autorizados (165 pruebas pasando)

## Ronda 19 - Nota desde el pantallazo y portada por escena

- [x] El pantallazo solo debe producir la nota cuando el enlace no se puede leer
- [x] La lectura del pantallazo describe tambien la escena visible (para la portada)
- [x] Casilla "Crear imagen parecida a la del pantallazo"
- [x] La imagen generada recrea la escena sin copiar la captura ni mostrar interfaz
- [x] Mensajes de error claros cuando el pantallazo no tiene texto legible
- [x] Pruebas vitest del flujo solo-pantallazo y del prompt de escena (180 pasando)

## Ronda 20 — el pantallazo con texto completo sigue siendo rechazado

- [x] Reproducir con la captura real de la maestra detenida (OIJ Cartago)
- [x] Causa hallada: `storagePut` devuelve rutas relativas `/manus-storage/...`;
      el proveedor del modelo no las puede descargar, respondia 200 sin contenido
      y el codigo lo interpretaba como "pantallazo ilegible" (fallaba en 2 s, no 23 s)
- [x] `server/mediaUrl.ts`: resuelve la ruta a URL firmada absoluta antes de cada lectura
- [x] Las tres lecturas (pagina, pantallazo, video) usan la URL firmada
- [x] Una respuesta del modelo sin contenido se reporta como fallo real, no como material ilegible
- [x] El detector de pantallazos usa la misma URL firmada (antes ninguna portada
      se revisaba de verdad: todas caian en "no se pudo revisar automaticamente")
- [x] `parseBrief` rescata JSON truncado y el presupuesto de tokens subio (proteccion secundaria)
- [x] Prueba vitest del resolvedor de URLs (server/mediaUrl.test.ts, 189 pruebas pasando)
- [x] Verificado de extremo a extremo con la captura real: titular, hechos (1080
      caracteres), personas, escena y nota redactada, sin enlace
- [x] Verificado que el detector ahora rechaza esa captura como portada por sus
      pixeles (confianza 92, via vision) y no solo por el nombre del archivo

## Ronda 21 - Pie de foto de imagenes propias

- [x] Reemplazado "Ilustracion de contexto generada para PatriaCR, sin personas
      reales" por "Imagen creada por patriacr.com con fines ilustrativos"

## Ronda 22 - Publicacion automatica en Facebook e Instagram

### Credenciales y configuracion

- [x] Guardar META_PAGE_ID (1626707244243538) como secreto del proyecto
- [x] Guardar META_PAGE_TOKEN (token de Pagina validado, tipo PAGE)
- [x] RESUELTO el 05-ago-2026: el dueno entrego META_APP_SECRET y con el se hizo la
      cadena de canje (token de usuario -> token de 60 dias -> token de Pagina).
      El token de Pagina resultante no tiene fecha de caducidad (expires_at=0),
      asi que no hay que renovarlo mas. Ver server/metaTokenExchange.ts

## Ronda 37 — subir una imagen propia al editar una nota (05-ago-2026)

Reportado: "Al editar la nota, en la imagen, da la opcion de subir un archivo...
es decir una imagen". Hoy el editor solo permite generar con IA o pegar una URL,
asi que una foto del celular o del archivo propio no se puede usar.

- [x] `admin.uploadArticleImage`: recibe la imagen en base64, la valida y la guarda
      en el almacenamiento del proyecto; si la nota ya existe, fija la portada
- [x] Validacion por los bytes del archivo (firma real), no por el tipo que declara
      el navegador: un ejecutable renombrado se rechaza. JPG, PNG, WEBP y GIF,
      hasta 8 MB
- [x] Boton "Subir una imagen" en el editor, junto a "Generar imagen con IA", con
      vista previa inmediata y mensaje de error accionable
- [x] 17 pruebas vitest; verificada la subida real de extremo a extremo (guardado
      en S3 y descarga por /manus-storage con content-type correcto)

## Ronda 38 — unidad real de AdSense en el header de la portada (05-ago-2026)

El usuario entrego la unidad aprobada: client ca-pub-3027867043533831, slot
6506058939, formato auto y responsive. Debe reemplazar el banner de casa del
header de Home. El loader ya esta en el head de index.html: no se duplica.

Estado actual: adsenseEnabled=true y adsenseClientId ya guardados, pero los tres
slots estan vacios, por eso el header muestra la creatividad de CloudLearningCenter
en vez de un anuncio real.

- [x] Slot 6506058939 guardado en adsenseSlotTop: el pozo superior pasa de la
      creatividad de casa a la unidad real sin cambiar codigo
- [x] `AdSenseUnit`: componente propio que hace el push en useEffect, una vez por
      montaje, con key `pathname:placement:slotId` desde AdSlot
- [x] ResizeObserver espera ancho > 0 antes del push; salida por temporizador en
      navegadores sin ResizeObserver
- [x] Alto reservado 90px escritorio / 100px movil en el contenedor y en el `ins`
- [x] Retirado el push y el `declare global` del pozo; la creatividad de casa
      queda solo como respaldo cuando un slot no tiene id (lateral y en contenido)
- [x] 12 pruebas vitest; consola sin errores de AdSense y el espacio se mantiene

## Ronda 39 — habilitar los demas espacios de AdSense (06-ago-2026)

Pedido: "habilita todos los espacios de publicidad para adsense que inicialmente
se habian creado para eso". Faltan el lateral y el en-contenido, que siguen con la
creatividad de casa porque no tienen id de bloque guardado.

- [x] Recibido el bloque en-contenido: slot 6440931593, tipo in-article
      (data-ad-layout="in-article", data-ad-format="fluid"), distinto del
      superior que es display auto
- [x] Soportado el formato in-article: la unidad ahora recibe una variante por
      espacio (display o in-article) en vez de emitir siempre display/auto
- [x] Guardado adsenseSlotInContent = 6440931593; los 4 pozos en-contenido pasan
      a la unidad real
- [x] 15 pruebas de AdSense; consola sin errores propios de anuncios
- [x] Recibido el bloque display 4917645091 para las bandas de portada; como el
      6440931593 es solo para el cuerpo de las notas, se separo en dos espacios
      distintos (adsenseSlotHomeMid vs adsenseSlotInContent) para no mezclar
      formatos ni informes
- [x] Las 3 bandas de listado (portada x2, seccion) y el cierre de nota pasan a
      home-mid con 4917645091
- [x] El bloque in-article ahora va DENTRO del cuerpo de la nota, entre parrafos
      (3 antes / 2 despues como minimo); notas cortas se muestran enteras
- [x] Nuevo espacio editable desde el panel de ajustes
- [x] 21 pruebas de AdSense, 521 en total; consola sin errores de anuncios
- [x] Lateral: el usuario decidio dejarlo con la creatividad de Cloud Learning
      Center. adsenseSlotSidebar queda vacio a proposito, y como resolveAdFill
      cae en la creatividad de casa cuando no hay slot, basta con pegar un id en
      el panel el dia que quiera activarlo, sin tocar codigo

## Ronda 40: AdSense no muestra anuncios en produccion

- [x] Verificado en patriacr.com con navegador real: script en head, ads.txt 200,
      meta de verificacion, config con los 3 slots, 4 unidades <ins> en el DOM con
      ancho > 0 y los 4 push encolados. La integracion del sitio esta completa
- [x] Descartado availableWidth=0 y "All ins elements already have ads"
- [x] Las unidades que Google marque data-ad-status="unfilled" caen en la
      creatividad de casa, para que el hueco no quede en blanco bajo el rotulo
      PUBLICIDAD. Respeta el interruptor houseAdsEnabled y olvida el veredicto al
      cambiar de ruta
- [x] Explicado al usuario que revise Sitios en su cuenta de AdSense

## Ronda 41: interruptor de AdSense mientras Google aprueba

- [x] Exponer houseAdsEnabled en PUBLIC_CONFIG_KEYS: el switch del panel no
      llegaba al sitio publico, asi que moverlo no tenia efecto (el navegador
      caia siempre al valor por defecto)
- [x] Apagar adsenseEnabled mientras Google revisa, para que los 4 espacios
      muestren Cloud Learning Center en vez de huecos en blanco
- [x] Dejar claro en el panel cuando encender cada interruptor
- [x] Verificado en portada y en seccion: superior, lateral, bandas y cuerpo de
      nota con creatividad propia. 530 pruebas vitest, tipos limpios

## Pendientes que dependen del usuario

## Ronda 42: la mencion de IA sale de las notas y queda solo en el pie

- [x] Rastreo hecho. Lo unico que el lector ve en la nota es el pie de foto
      "Imagen creada por patriacr.com con fines ilustrativos", en Article.tsx,
      para las portadas con imageSource = generated. En los cuerpos guardados en
      la base no hay ninguna declaracion de autoria por IA (las coincidencias con
      "inteligencia artificial" son notas de tecnologia que hablan del tema). El
      rotulo "Generada por IA" de la cola de revision es interno del panel y se
      queda: le dice al editor de donde vino la nota
- [x] Quitarla del pie de foto de la nota (Article.tsx)
- [x] Filtro en el redactor: ninguna nota NUEVA puede declarar que se hizo con
      inteligencia artificial. Se limpia del material de origen antes de
      redactar y del borrador antes de guardar, para cualquier fuente
- [x] Foco senialado por el editor: digital506.com trae esa declaracion dentro
      del texto de origen y se copiaba al cuerpo
- [x] Aviso unico en el pie de pagina, en letra muy pequenia (10px, por debajo del
      text-xs del propio pie)
- [x] Alcance acordado con el editor: NO se tocan las notas ya publicadas, el
      filtro rige de ahora en adelante
- [x] Riesgo principal cubierto: una nota que HABLA de inteligencia artificial no
      se toca. El filtro exige que la frase reclame autoria del texto que se lee,
      asi que las notas de Tecnologia sobre IA pasan intactas. Seis casos reales
      verificados, incluido el mixto (nota sobre IA que ademas trae la etiqueta:
      se va solo la etiqueta)
- [x] Corre sobre cuerpo y descripcion en los dos caminos de publicacion, porque
      la etiqueta tambien saldria en los listados de portada
- [x] 18 pruebas del aviso, 583 en total

## Ronda 43: correos autorizados editables desde Ajustes

- [x] DESCARTADA por decision del editor: "no hagas la opcion de los correos".
      Se revierte lo escrito a medias para no alterar el acceso vigente al panel.
      La lista sigue viviendo en shared/editorAccess.ts

- [x] Defecto encontrado de paso, corregido: houseAdsEnabled no estaba en
      editableConfigSchema del router admin, asi que el switch se dibuja pero el
      valor se descartaba al guardar. Ya esta en el esquema

## Ronda 44: video en la nota, archivo propio o enlace de YouTube

- [x] Subir un video desde la computadora al crear o editar una nota
- [x] Verificar el formato por la firma real del archivo, no por lo que declara
      el navegador, igual que se hizo con las imagenes
- [x] Limite de 64 MB y mensaje claro en cada rechazo, incluido el .mov de iPhone
- [x] Alternativa: pegar un enlace de YouTube y desplegarlo incrustado en la nota
- [x] Aceptar las formas usuales del enlace (youtube.com/watch, youtu.be, shorts,
      embed) y guardar solo el identificador del video
- [x] Requisito del editor: el video debe ser compatible con los buscadores.
      MP4 con H.264 para el archivo propio, marcado VideoObject en la nota con
      miniatura y fecha, y entrada en el sitemap de video
- [x] Vista previa antes de guardar y opcion de quitar el video
- [x] Hallazgo grave corregido de paso: robots.txt anunciaba
      patriacr.com/sitemap.xml desde el inicio, pero ese archivo nunca existio.
      El catch-all de la aplicacion respondia con index.html, asi que ningun
      buscador tenia indice de las notas. Ahora se genera de verdad, con portada,
      las 8 secciones, archivo, contacto, principios y las 220 notas publicadas
- [x] Limite del cuerpo de peticion elevado a 100mb: 64 MB de video en base64
      pesan unos 86 MB y el tope anterior de 50mb los habria rechazado en el
      parser, antes de llegar al procedimiento
- [x] 30 pruebas nuevas de video y sitemap, 571 en total

- [x] Guardar META_IG_ID cuando @patriacr quede vinculada. Verificado el 05-ago-2026

## Ronda 48: las notas de La Nacion y CRHoy requieren aprobacion

- [x] De ahora en adelante, toda nota cuyo origen sea nacion.com o crhoy.com
      queda en la cola de revision en vez de publicarse sola
- [x] Aplicado en el flujo automatico (research 3 veces al dia y la corrida del
      ejecutivo cada 2 horas) y en el de crear nota desde un enlace
- [x] Reconoce el dominio con y sin www, como URL completa y en subdominios
      (deportes.crhoy.com). No confunde parecidos: micrhoy.com, lanacion.com.ar
      y crhoy.com.mx pasan de largo, porque se compara por etiqueta de dominio y
      no por subcadena
- [x] La puerta es independiente del verificador: un veredicto limpio NO libera
      la nota, porque lo que el editor pidio es leerla el mismo
- [x] La cola ahora muestra el medio de origen y el motivo de la retencion, para
      un atasco sin explicacion
- [x] Lista editable desde el panel de Automatizacion, junto al interruptor de
      publicacion inmediata, que es justo el ajuste que esta regla anula.
      Guardada en la base: nacion.com, crhoy.com
- [x] No se toco lo ya publicado: rige de ahora en adelante
- [x] 15 pruebas nuevas, 621 en total

## Ronda 47: el panel de video no se encuentra al editar una nota

- [x] Reportado por el editor: "estoy en editar nota y no le veo ahi". Verificado
      que el bloque SI esta publicado (aparece en el paquete que sirve
      patriacr.com), asi que es un problema de ubicacion, no de codigo faltante
- [x] Causa: el panel es el ultimo de la columna derecha, y el cuerpo de una nota
      real mide miles de pixeles de alto. La columna derecha termina en la primera
      pantalla y el resto del desplazamiento es solo cuerpo, asi que al bajar
      buscandolo uno pasa de largo
- [x] La columna de ajustes ahora acompania el desplazamiento (sticky), asi que
      imagen y video quedan a la vista mientras se recorre el cuerpo
- [x] Intento descartado: se probo limitar la altura de esa columna con
      desplazamiento propio, y el panel quedaba alcanzable solo poniendo el cursor
      sobre una columna angosta. Eso es justo el tipo de mecanismo escondido que
      causo el reporte, asi que se quito: la columna viaja con la pagina
- [x] En movil los paneles de ajustes, imagen y video van AHORA ANTES del cuerpo.
      Antes quedaban al fondo, despues de miles de pixeles de texto
- [x] Verificado con la nota 5910001, de cuerpo largo real, en escritorio y movil
- [x] 5 pruebas nuevas que fijan la ubicacion, 606 en total

## Ronda 46: subtitulos y negritas en el cuerpo de la nota

- [x] El editor pide poner en negrita lo que vaya entre asteriscos, para los
      subtitulos dentro de la nota. Solo de ahora en adelante
- [x] La normalizacion corre como ultimo paso de sanitizeBody, asi que los
      asteriscos sobreviven el borrado de enlaces, de creditos de foto, la
      neutralizacion de voz del medio y el filtro del aviso de IA
- [x] Resuelto el conflicto con markdown: un solo par de asteriscos es CURSIVA en
      markdown, no negrita, asi que la instruccion literal habria dado italica.
      Ahora una linea marcada por si sola se promueve a subtitulo real (##) y unas
      palabras marcadas dentro de una frase salen en negrita. Dos asteriscos siguen
      funcionando igual, asi que nada de lo que ya se sabia se rompe
- [x] Se promueve a encabezado y no a parrafo en negrita a proposito: un
      encabezado es un punto de referencia del documento, asi que un lector de
      pantalla puede saltar entre secciones y los buscadores ven la estructura.
      Un parrafo en negrita se ve igual y no aporta nada de eso
- [x] Guarda de longitud: una frase entera resaltada queda en negrita, no como
      subtitulo, para que una cita destacada no se vuelva un rotulo de seccion
- [x] Instruido el redactor automatico: subtitulos cuando la nota pasa de seis
      parrafos, maximo cuatro palabras, y prohibidos los genericos tipo _Contexto_
- [x] El revisor de legibilidad tiene prohibido borrarlos o convertirlos en parrafo
- [x] Ayuda visible en el editor, junto al campo del cuerpo
- [x] Estilo propio: filete fino arriba y tamanio cercano al cuerpo, para que el
      subtitulo lea como pausa y no como un segundo titular. Verificado en pantalla
- [x] 18 pruebas nuevas, 601 en total
      con el token permanente: la Pagina no reporta instagram_business_account ni
      connected_instagram_account, o sea que el vinculo aun no existe del lado de
      Meta. No es un problema de permisos ni de token: hay que convertir @patriacr
      en cuenta profesional y vincularla a la Pagina desde la app de Instagram
      (Configuracion > Cuenta > Compartir en otras apps > Facebook) o desde el
      Business Suite. Facebook opera con normalidad mientras tanto; el reparto a
      Instagram esta apagado (socialToInstagram=false)

## Ronda 32: pixel de Meta

- [x] Instalar el pixel de Meta 2809194482783823 en todas las paginas del sitio
      (codigo base en client/index.html, dentro del head, junto a AdSense y GA)
- [x] El respaldo <noscript> va en el body, no en el head: un <img> dentro de
      <noscript> en el head deja el documento sin poder parsearse y rompe el build
      (error parse5 disallowed-content-in-noscript-in-head)
- [x] Registrar PageView en cada cambio de ruta desde App.tsx con useLocation, sin
      duplicar la primera carga que ya reporta el snippet
      (client/src/lib/metaPixel.ts)
- [x] Cubierto con 13 pruebas, incluida una que ejecuta el snippet servido en un
      DOM simulado y comprueba que encola init + PageView con el ID correcto

## Ronda 33: nota 230, el pie de foto se volvio la nota

Reportado: "a que te refieres con el titulo de la 230" y "por que tan pequenha".
Diagnostico: el titular era "Imagen: componentes de Nvidia en una feria tecnologica
(contexto)" y el cuerpo era la descripcion de esa foto con credito de AFP/Getty.
La fuente (forbes.com) tiene muro de pago, asi que lo unico legible al leer la
pagina fue el pie de foto; el redactor lo trato como si fuera el articulo. De ahi
los 603 caracteres. Quedo en `pending`, no llego al publico.

- [x] Descartados los pies de foto de agencia del material extraido (AFP, Getty,
      Reuters, EFE, AP, Bloomberg y el patron "(Foto de ...)")
- [x] Descartado tambien el carril promocional de encabezado, que en Forbes ocupaba
      21 lineas antes del articulo
- [x] Material insuficiente: si tras limpiar queda menos de 900 caracteres de
      articulo real, el item no se usa; si toda la seccion queda sin material, la
      corrida no escribe nada en vez de inventar
- [x] Titulares tipo pie de foto rechazados antes de guardar la nota
- [x] Nota 230 descartada (status=rejected): no habia nota real que rescatar,
      la fuente estaba tras muro de pago
- [x] 9 pruebas vitest, incluido el titular exacto que se publico

## Ronda 34: Facebook publicaba la misma nota una y otra vez (GRAVE)

Reportado: "estas publicando lo mismo una y otra vez en facebook". Confirmado en
socialPosts: entre 19:24 y 22:13 solo rotaban tres articulos (3570001, 3570002,
3600001), uno cada ~10 min, casi todos en `failed` con "Publicación interrumpida".

Causa raiz: el post SI se creaba en Facebook, pero el proceso moria antes de
`updateSocialPost`, dejando la fila en `pending` sin remotePostId. El tick
siguiente la pasaba a `failed` via reapStalePending, y `getClaimedArticleIds`
excluye `failed`, asi que el articulo volvia a la piscina y se republicaba.
La puerta de separacion tampoco frenaba porque `getLastPostedAt` solo mira
`posted`.

- [x] Reparto apagado (socialEnabled=false) mientras se corrige, para no seguir
      publicando duplicados
- [x] Guardar el remotePostId en cuanto Meta lo devuelve, ANTES de comentar
      (`onPostCreated` -> `recordPost` en socialMeta/socialQueue)
- [x] Un fallo al comentar no vuelve la operacion entera `failed`: el post queda
      `posted` y el error del comentario se guarda aparte
- [x] `failed` con post id cuenta como reclamado (getClaimedArticleIds ya no
      libera una nota que si llego a la red)
- [x] La puerta de separacion mira cualquier fila con postedAt, no solo `posted`
- [x] Unicidad en base por (articleId, network): migracion 0008 aplicada
- [x] Verificar la Pagina real: NO habia duplicados, solo 6 posts distintos.
      El sintoma real era otro: la fila se trancaba reintentando las mismas notas
- [x] CAUSA RAIZ: `claimSocialPost` leia `result.insertId`, pero mysql2 devuelve
      `[header, null]`, asi que el id vive en `result[0].insertId`. Siempre daba
      null -> toda escritura posterior (`if (rowId)`) se saltaba en silencio ->
      la fila quedaba `pending` sin post id -> el reaper la pasaba a `failed` ->
      el articulo volvia a la piscina. Un solo bug explicaba los 4 posts al dia,
      los 15 intentos por nota y que la Pagina tuviera posts que la base ignoraba
- [x] Corregido con `readInsertId` / `readAffectedRows`, tolerantes a ambas formas
      y al id como texto (los ids de TiDB son grandes)
- [x] 6 pruebas vitest de la lectura del insertId
- [x] Reconciliadas las filas de los posts que si habian salido
- [x] Borradas las filas `failed` sin post id que trancaban notas
- [x] Reactivar el reparto y verificar: dos publicaciones reales seguidas,
      politica -> nacionales, con la separacion respetandose

## Ronda 36: la nota 233 salio dos veces (culpa mia)

Reportado: "Manus no puede ser, volviste a publicar las mismas". Confirmado: el
post de 21:36 y el de 22:37 son la MISMA nota #233 (puente de 308 metros), con
captions distintos, por lo que un chequeo por texto no los ve.

Causa: al reconciliar borre las filas `failed` sin remotePostId, pero una de ellas
SI correspondia a un post publicado (el bug del insertId habia impedido guardar el
id). Al borrar la fila, el articulo volvio a quedar libre y el tick lo publico otra
vez. Mi limpieza fue el detonante.

- [x] UNIQUE(articleId, network) en socialPosts (migracion 0008), verificado
      intentando un segundo registro real: la base lo rechaza
- [x] Manejar el choque con `claimSocialPostOnce` + `AlreadyClaimedError`:
      la nota se salta limpiamente en vez de contar como fallo y reintentarse
- [x] Borrado de la Pagina el post duplicado de las 22:37; quedan 7 posts, ninguno
      repetido
- [x] Fila de la nota #233 apuntando al post que sigue vivo (21:36)
- [x] 5 pruebas vitest de la proteccion de unicidad
- [x] Reconciliadas las 4 publicaciones que estaban en la Pagina sin fila (#190,
      #189, #178, #232). Ahora las 7 publicaciones de la Pagina tienen fila, asi
      que la restriccion unica las protege a todas

## Ronda 35: el reparto solo cubre 3 o 4 notas

Reportado: "desde ayer solo como 4 notas se han publicado, necesito publicar de
todos los tipos de notas". Coincide con lo visto en socialPosts: siempre los
mismos tres articulos. Hay que revisar por que la piscina de candidatas es tan
pequeña y repartir entre secciones.

- [x] Diagnosticar: hay 100 notas libres de 8 secciones. No falta material.
      La causa es el orden `rating DESC`: decenas empatadas en 5, el desempate
      elegia siempre la misma nota y al fallar volvia a salir en el tick siguiente
- [x] Repartir entre secciones: se prefiere la seccion que lleva mas tiempo sin
      salir, y dentro de ella manda calificacion y luego lo mas reciente
- [x] Memoria de rotacion = 9 (mayor que las 8 secciones) para que ninguna se
      repita antes de completar el ciclo
- [x] Cubrir con vitest (7 pruebas de rotacion + 5 de duplicados)
- [x] Exponer los tres valores en server/\_core/env.ts
- [x] Nuevas claves en CONFIG_KEYS: socialEnabled, socialMaxPerDay,
      socialMinGapMinutes, socialLinkInComment, socialToFacebook, socialToInstagram

### Esquema de la cola de publicacion

- [x] Tabla socialPosts: articleId, network, status, hookText, linkUrl,
      imageUrl, remotePostId, remoteCommentId, error, scheduledFor, postedAt
- [x] Indice unico (articleId, network) para no repetir una nota en la misma red
- [x] Migracion generada con drizzle-kit y aplicada con webdev_execute_sql

### Seleccion de noticias

- [x] Seleccion por calificacion, vistas y frescura; solo notas con imagen
- [x] Carga inicial: las 10 mas llamativas del historial, una cada 30 minutos
- [x] Operacion diaria: entre 10 y 20 notas por dia, separacion minima 20 minutos
- [x] Nunca republicar una nota ya publicada en esa misma red
- [x] Respetar el tope de 25 publicaciones por 24 h de Instagram

### Publicador de Meta

- [x] server/socialMeta.ts: publicar foto en la Pagina de Facebook
- [x] Enlace como primer comentario (POST /{post_id}/comments)
- [x] Publicar en Instagram por contenedor + publish
- [x] Primer comentario en Instagram con el enlace
- [x] Imagen subida como bytes (multipart) en Facebook, evitando URLs firmadas
      que caducan; Instagram usa URL publica porque la API lo exige
- [x] Texto gancho generado con LLM: 2-3 lineas, sin revelar el desenlace
- [x] El gancho invita a ver el enlace en el primer comentario
- [x] Verificacion anti-pantallazo antes de enviar la imagen a redes
- [x] Errores de Meta registrados en forma legible para el panel
- [x] Publicacion real verificada en la Pagina (nota del dolar, id 2820001)

### Trabajos programados

- [x] Endpoint /api/scheduled/social que publica una nota por invocacion
- [x] Cron unico de reparto cada 10 minutos (`social-reparto`, task_uid QM8WzSfk2PiEa55si37qJj); el gate interno decide historial (una cada 30 min, se detiene al completar 10) u operacion diaria (separacion minima de 20 min)
- [x] Primera ejecucion verificada en produccion: HTTP 200 y responde "apagado" mientras el interruptor esta en off

### Panel de control

- [x] Router admin server/routers/social.ts: ajustes, contadores, bitacora,
      sonda de credenciales, tick manual y publicacion puntual
- [x] Pagina /dashboard/redes con historial, estado y errores
- [x] Boton para publicar una nota puntual a mano
- [x] Controles de encendido/apagado y de limites diarios
- [x] Enlace "Redes sociales" en la navegacion del panel

### Pruebas

- [x] Pruebas vitest de seleccion de notas, limites y separacion minima
      (server/socialQueue.test.ts, 15 pruebas)
- [x] Prueba vitest que valida las credenciales de Meta contra la API
      (server/socialMeta.test.ts, verifica que el token sea de tipo PAGE)
- [x] Pruebas vitest del formato del texto gancho y del comentario (server/socialHook.test.ts, 19 casos)
- [x] Pruebas vitest del manejo de errores de la API de Meta (server/socialMeta.publish.test.ts, 16 casos)

### Regla editorial por fuente (pedido del usuario)

- [x] digital506.com con calificacion 2 en las notas nuevas
      (shared/sourceRatings.ts, aplicado en ratingForSlot)
- [x] Recalificar a 2 las notas ya existentes de digital506.com (13 notas)
- [x] Al quedar en 2 no alcanza el minimo de 4, asi que no se distribuye en redes
- [x] Prueba vitest de la calificacion tope por fuente
      (shared/sourceRatings.test.ts)
- [x] El tope tambien se aplica al crear, editar y recalificar a mano desde el
      panel (createArticle, updateArticle, setStatus, setRating)
- [x] Verificado en base: 13 notas de digital506.com, calificacion maxima 2

### Aviso de vencimiento del token (Ronda 23)

- [x] Consultar la fecha de expiracion del token con debug_token y guardarla
- [x] Mostrar en el panel de Redes la fecha de vencimiento del token de la Pagina
- [x] Avisar de forma visible cuando falten 5 dias o menos para el vencimiento
- [x] Enviar aviso al dueno cuando el token entre en la ventana de 5 dias
- [x] Evitar avisos repetidos: un mensaje al dia como maximo
- [x] Omitir las verificaciones en vivo de Meta cuando el token no esta vigente
- [x] Pruebas del calculo de dias restantes y de los estados del aviso

### Google Analytics (Ronda 23)

- [x] Instalar el tag de Google Analytics G-1RV42TWQVY en client/index.html

## Ronda 25: la nota 184 no aparecia para publicar

- [x] Ordenar las notas disponibles por fecha de publicacion (mas recientes
      primero) en vez de por calificacion, que es lo que un editor espera
- [x] Buscador por numero o titular para llegar a cualquier nota, no solo a las
      primeras 25
- [x] Caducar las reservas "pending" viejas tambien en la ruta manual (#190,
      #178, #183 llevan horas bloqueadas por intentos interrumpidos)
- [x] Pruebas vitest del nuevo orden, del buscador y de la caducidad
      (server/socialDb.manual.test.ts, 12 pruebas; 287 en total)

## Ronda 26: las notas salen escuetas y no se parecen a la original

El editor pide que la nota siga practicamente la nota original, cambiando solo
ligeramente el fraseo, no reescribiendola desde cero ni recortandola.

- [x] El extractor conserva el desarrollo completo del original (todos los
      parrafos, datos, citas textuales y su orden), no un resumen en prosa
      (BRIEF_SCHEMA.facts pide transcripcion completa; ventana de lectura de la
      pagina de 12k a 24k caracteres)
- [x] El redactor manual se cine a la estructura, el orden y la extension del
      original, cambiando solo el fraseo
      (REGLA CRITICA DE FIDELIDAD en manualWriter; maxTokens 8000 -> 16000)
- [x] El redactor automatico deja de exigir "reescribe desde cero" y "cambia el
      angulo de entrada"
- [x] La extension del cuerpo se ata al largo del original en vez de un rango
      fijo de 4 a 6 parrafos
- [x] El flujo automatico lee el articulo completo del enlace del feed, no solo
      el resumen de 400 caracteres
      (server/feedArticle.ts: descarga con concurrencia 4, timeout 12 s, tope de
      6000 caracteres por nota, respaldo al resumen cuando la pagina no se lee;
      MATERIAL_READ_LIMIT = 10 notas leidas por corrida)
- [x] La extraccion descarta el titular repetido del inicio de la pagina y el
      boilerplate de cookies, suscripciones y "lea tambien"
- [x] Pruebas vitest de los nuevos criterios de redaccion y del enriquecedor
      (server/feedArticle.test.ts y server/writerFidelity.test.ts, 35 pruebas;
      total 322)
- [x] Se mantienen las reglas de no enlaces, no hechos inventados y atribucion
      solo en sourceName
- [x] Pruebas vitest de los nuevos criterios de fidelidad y extension

## Ronda 27 — fotos de personas equivocadas y notas truncadas

- [x] La busqueda de fotos libres deja de resolver por coincidencia de nombre
      propio (nota 218 uso la foto de un homonimo estadounidense de "Fernando
      Cruz", credito "YES Network")
      (gsrlimit 1 -> 5, se exige >=2 palabras compartidas entre la biografia y
      la nota excluyendo el propio nombre; verificado contra Wikipedia en vivo:
      ahora resuelve Fernando Cruz Castro)
- [x] Las notas no usan retratos de personas reales sin verificacion de
      identidad; se respeta el imagePrompt de contexto que ya pedia "sin
      personas" (nota 217 uso el retrato de un ministro que ya no esta en el
      cargo)
      (promptExcludesPeople en newsroom.ts corta la via del retrato)
- [x] El redactor automatico deja de publicar cuerpos truncados a media palabra
      (nota 217 termina en "Hacienda no brindo aut")
      (ARTICLE_TEXT_LIMIT 6000 -> 14000 y trimAtBoundary corta en frontera de
      parrafo/oracion/palabra; el prompt avisa cuando el material viene
      recortado y exige cierre propio)
- [x] Se detecta el corte antes de publicar y la nota se retiene en revision en
      vez de salir cortada (bodyLooksTruncated + nota en factCheckNote)
- [x] El material descarta el carril de "mas noticias" del sitio, que entraba
      como parrafos finales de la nota (dropRelatedRail + pie de pagina en
      NOISE_PATTERNS); verificado con seis notas reales de crhoy, sinart y
      semanariouniversidad
- [x] Reparar las dos notas ya publicadas (218 y 217)
      (218: retrato correcto de Fernando Cruz Castro con credito de la Sala
      Constitucional y cuerpo reescrito 5836 -> 12860 car.; 217: portada de
      contexto sin personas y cuerpo reescrito 5762 -> 6998 car., ya cierra con
      frase completa)
- [x] Pruebas vitest de la seleccion de imagen y de la deteccion de corte
      (freeImages.identity.test.ts, truncation.test.ts y ampliacion de
      feedArticle.test.ts; 365 pruebas en total)
- [x] sanitizeBody quita los pies de foto heredados del medio original
      ("(Foto: Kattia Alvarado)"), que ahora entraban al seguir el original de
      cerca

## Ronda 28 — autorreferencias del medio de origen dentro del cuerpo

- [x] El cuerpo no reproduce el nombre editorial del medio de origen hablando en
      primera persona (nota 217: "una grabacion a la que UNIVERSIDAD tuvo
      acceso" y "UNIVERSIDAD tambien pregunto al funcionario")
      (nuevo server/outletVoice.ts con catalogo de firmas por dominio; se aplica
      en el flujo automatico y en el de enlaces del panel)
- [x] Los prompts de ambos redactores prohiben copiar el nombre del medio y
      hablar en su nombre
- [x] Reparar las notas publicadas que arrastran la autorreferencia
      (barrido de las 132 notas: 4 afectadas, 197 y 209 de nacion.com y 217 y
      218 de semanariouniversidad.com; verificado que no queda ningun nombre de
      medio ni la contraccion "a el medio")
- [x] Pruebas vitest con los casos de UNIVERSIDAD, CRHoy, La Nacion, Diario
      Extra y Delfino (server/outletVoice.test.ts, 16 pruebas)
- [x] La sustitucion respeta la ortografia: tilde en "revelo" y contracciones
      "a el" -> "al", "de el" -> "del"
- [x] Cuando el sujeto de la frase ya es la fuente oficial, se elimina la
      mencion en vez de sustituirla ("confirmo a La Nacion el Ministerio" ->
      "confirmo el Ministerio")

## Ronda 29 — token nuevo y tanda de publicaciones cada 15 minutos

- [x] Guardar el token de Pagina derivado del token de usuario nuevo
      (canjeado desde /me/accounts; hereda la caducidad del token de usuario:
      vence hoy 05-ago 14:00 CST)
- [x] Verificar que Facebook vuelve a publicar con ese token
- [x] Configurar la separacion en 15 minutos para la tanda
- [x] Lanzar la tanda y verificar las publicaciones en la Pagina

## Ronda 30 — legibilidad: notas entendibles para cualquier lector

- [x] Los redactores explican en la misma frase todo termino juridico o tecnico
      la primera vez que aparece (nota 228 usa "sobreseimiento" cinco veces sin
      explicarlo nunca)
- [x] Revisor de legibilidad que LEE cada nota terminada antes de publicarla y
      la devuelve reescrita si no la entiende un lector promedio
      (server/readability.ts, dos pasos: inventario de terminos y reescritura)
- [x] El revisor corre en el flujo automatico y en el de enlaces del panel
- [x] El revisor nunca bloquea la publicacion: si falla, la nota sale como se
      escribio; si la reescritura pierde cifras o acorta la nota, se descarta
- [x] Repasar las notas ya publicadas con jerga sin explicar, empezando por 228
      (el dueno pidio detener el barrido retroactivo: la revision aplica de aqui
      en adelante. Quedaron revisadas 233 a 173; las anteriores se dejan como
      estan)
- [x] Guarda que impide dejar una explicacion encajada antes de un nombre propio
      (hasDanglingApposition / unwedgeAppositions, con clases Unicode porque las
      tildes rompian la deteccion)
- [x] Filtro de palabras corrientes que nunca se explican (penal, deuda, credito,
      expediente, bonos, podio, sencillo) y tope de 4 terminos por nota
- [x] Limpieza de las explicaciones innecesarias que dejo el primer barrido
      (13 notas) y correccion de puntuacion en 208, 214 y 227
- [x] El limpiador determinista de palabras corrientes queda integrado en la
      revision (server/needlessExplanations.ts), no solo como script de barrido

## Ronda 31: tanda de publicaciones en Facebook cada 15 minutos

- [x] Guardar el token de Pagina derivado del token de usuario entregado
- [x] Verificar el token contra la Graph API (CADUCO a las 13:00 PDT del 5 de
      agosto, minutos antes de la prueba; el token de usuario entregado era de
      corta duracion y su token de Pagina heredo la caducidad)
- [x] Bajar el piso de separacion de 20 a 15 minutos (SOCIAL_MIN_GAP_MIN) y
      guardar socialMinGapMinutes=15 en la configuracion
- [x] Explicar por que no se puede generar un token permanente sin el App Secret
- [x] Token de Pagina PERMANENTE obtenido: el dueno entrego el App Secret, con el
      se canjeo el token de usuario por uno de 60 dias y de ahi por el token de
      Pagina, que Meta reporta con expires_at=0 (sin caducidad). Pagina "Patria CR"
      (1626707244243538). Validado con server/metaToken.live.test.ts
- [x] Modulo de canje reutilizable: server/metaTokenExchange.ts
- [x] El cron social-reparto ya corre cada 10 minutos (`0 */10 * * * *`), mas
      seguido que la separacion de 15, asi que la puerta de separacion es la que
      manda: cada intento dentro de los 15 min se salta y publica una nota cada
      15 min exactos. No hace falta cambiar el cron
- [x] Primera publicacion de la tanda SALIO en Facebook: post
      1626707244243538_1587281236523606 ("Salvador Padilla presenta amparo contra
      el MEP"), con el enlace en el primer comentario. Separacion 15 min, tope
      diario 18, fase historial
- [x] Post verificado en la Pagina: texto, imagen y el enlace en el primer
      comentario. permalink facebook.com/1586655103252886/posts/1587281236523606
- [x] Falso positivo del detector de capturas corregido: el bisel, el teclado, el
      reflejo y el desenfoque del fondo ahora cuentan como prueba de FOTOGRAFIA
      (una captura no puede contener el aparato que la muestra). La foto del rack
      pasa de rechazada a publicable; se conserva el rechazo cuando la pantalla es
      el tema (celular con una conversacion, monitor con la nota de otro medio)
- [x] Pruebas vitest del revisor y del criterio de lenguaje llano
      (server/readability.test.ts, 22 pruebas)

## Ronda 47: ubicacion del video dentro de la nota

- [x] El video ya no queda pegado a la imagen: el cuerpo se reparte en tramos y el
      reproductor entra despues de los primeros 2 parrafos, asi el lector recibe
      la nota antes del video y no lo lee como un segundo encabezado
- [x] Separacion del anuncio: entre el video y el bloque in-article van al menos 2
      parrafos. Cuando la nota es demasiado corta para separarlos, se omite el
      anuncio en vez de dejarlo contra el reproductor
- [x] Ubicacion decidida en un solo lugar (planBody), porque video y anuncio
      interrumpen la misma lectura; antes eran dos reglas independientes y de ahi
      salia el problema
- [x] La imagen destacada sigue arriba, el anuncio nunca cierra la nota y ningun
      parrafo se pierde en el reparto (verificado para 1, 2, 3, 5, 6, 9 y 20
      parrafos, con y sin video)
- [x] Verificado en escritorio y en movil con la nota real de video propio
- [x] 13 pruebas nuevas, 634 en total

## Ronda 48: sin generacion de imagenes y aprobacion obligatoria

- [x] Sin ilustracion automatica: ni busqueda de fotografia libre ni creacion de
      imagen de contexto. Nueva preferencia imageGenerationEnabled, apagada por
      defecto y guardada asi en la base; editable en Automatizacion
- [x] autoPublish tambien queda apagado por defecto, de modo que toda nota nueva
      espera en la cola
- [x] Una nota sin portada no se puede publicar por ningun camino: corrida
      automatica, flujo desde enlace, guardado del editor, atajo de la cola y
      aprobar en lote (requireCoverToPublish en el servidor, no solo en la UI)
- [x] El aprobar en lote salta las notas sin imagen en vez de abortar la tanda, e
      informa cuantas quedaron esperando
- [x] La cola explica el motivo ("Falta la imagen: subala antes de publicar"), el
      hueco de la portada es un boton que lleva al editor, y el boton de publicar
      queda inhabilitado sin imagen
- [x] Crear nota desde enlace avisa que falta la imagen y ya no promete
      "publicada" cuando el servidor retuvo la nota
- [x] Verificado en el panel; 19 pruebas nuevas, 653 en total

## Ronda 48 · La automatizacion seguia ilustrando las notas

- [x] Causa raiz: la corrida programada (`server/scheduled.ts`) pasaba
      `withImages: true` de forma fija, y ese argumento explicito pisaba la
      preferencia guardada. La ronda 47 solo cambio el valor efectivo dentro de
      `runNewsroom`, asi que la preferencia mandaba en la corrida manual del panel
      pero nunca en la automatica, que es la que produce casi todas las notas
- [x] Quitado el argumento: la corrida programada ya no opina, `runNewsroom` lee
      `imageGenerationEnabled` y esa es la unica decision
- [x] `runAutomation` del panel tenia `withImages: z.boolean().default(true)`, que
      reactivaba la ilustracion cuando la UI omitia el campo; ahora es opcional y
      cae en la preferencia
- [x] Pruebas de regresion: ningun invocador puede forzar la ilustracion, y solo
      hay una lectura de la preferencia en todo el codigo. 657 pruebas, 4 nuevas
- [x] Token de Meta invalidado: la Graph API responde "Cannot call API for app ...
      on behalf of user". Falta un token nuevo del dueno para reanudar Facebook

## Ronda 49 · La calificacion de digital506 era un techo y debia ser un inicio

- [x] Causa: applySourceCeiling se aplicaba en los cuatro caminos del panel
      (createArticle, updateArticle, setStatus y setRating), asi que el servidor
      recortaba a 2 cada valor que el editor escribia y la pantalla volvia a 2 sin
      explicar nada. La instruccion original era que naciera en 2, no que quedara fija
- [x] SOURCE_RATING_CEILINGS pasa a SOURCE_INITIAL_RATINGS y applyInitialSourceRating
      queda invocado solo por el redactor automatico, en ratingForSlot
- [x] Los cuatro caminos del panel guardan la calificacion tal cual; se elimino
      tambien el recalculo al editar el medio de una nota existente (effectiveSource)
- [x] Se mantienen alias de los nombres viejos para no romper importaciones
- [x] Pruebas reescritas al nuevo criterio, incluida una de regresion que verifica
      que ningun camino del panel recorte. 661 pruebas, 14 en este archivo

## Ronda 50 · Segunda causa: el listado no repintaba la calificacion

- [x] Con el servidor ya corregido, el clic seguia sin verse. La mutacion llamaba
      `utils.admin.articles.invalidate()` sin argumentos, que no coincidia con la
      entrada de cache del listado (la consulta lleva status, seccion, busqueda,
      rango de fechas y pagina), asi que la tabla seguia pintando el valor viejo
- [x] La consulta y la mutacion comparten ahora un unico `listInput`, y se hace
      escritura optimista en `onMutate` con reversion en `onError` y reconciliacion
      en `onSettled`: la estrella se pinta al instante
- [x] Quitado `disabled={setRating.isPending}`, que congelaba las estrellas de
      TODAS las filas mientras se guardaba una
- [x] Aplicado igual en el listado y en la cola de revision
- [x] Comprobado aparte que la capa de datos si guardaba: subir la 507 a 5 con
      updateArticle persiste y se relee como 5
- [x] 15 pruebas nuevas, 676 en total

## Ronda 51 · OpenAI en el editor, bajo control editorial

- [x] Guardar la clave de OpenAI como secreto del proyecto y verificarla sin exponerla
- [x] Añadir una acción manual para mejorar el titular, bajada y cuerpo sin incorporar
      ningún hecho, cifra, cita, fecha o conclusión que no esté en la fuente entregada
- [x] Añadir una acción manual para generar una imagen contextual desde el texto completo,
      sin texto incrustado, rostros inventados de personas reales, logos ni hechos no confirmados
- [x] Exigir revisión y aceptación explícita del editor antes de reemplazar texto o portada
- [x] Cubrir los controles de fidelidad con pruebas y verificar la interfaz en escritorio y móvil
- [x] Validar una respuesta real de texto: OpenAI devolvió título, bajada, cuerpo y
      post estructurados sin alterar la cifra de la nota de prueba
- [x] Validar una generación real de imagen contextual: OpenAI creó y guardó un JPEG
      de prueba sin asociarlo a ninguna nota

## Ronda 52: dos notas de Tecnología para revisión del editor

- [x] Correr el flujo real de Tecnología y obtener dos notas con fuente verificable
- [x] Pasarlas por la revisión editorial de OpenAI (título, bajada, cuerpo con
      subtítulos ## y negritas, más el post de redes)
- [x] Generar la portada de cada nota con OpenAI desde el texto completo (decisión del
      editor para esta corrida), sin texto incrustado, logos ni rostros inventados
- [x] Dejarlas en Pendiente de aprobar; la publicación sigue siendo decisión del editor
- [x] Verificar el resultado en el panel y avisar al editor con los números de nota

### Hallazgos de la corrida (defectos reales, no solo de esta prueba)

- [x] Reuters (401) y PCMag (403) bloquean la descarga del artículo, así que sus notas
      se escribían con el resumen del feed: cuerpos de un párrafo
- [x] The Hacker News se leía por el puente de Google News, que devolvía un solo
      titular al día y enlaces de redirección ilegibles; con su feed propio entrega
      50 items y entre 5.700 y 7.900 caracteres de artículo
- [x] La selección de sección ordena solo por hora, así que las ofertas comerciales
      de PCMag (aspiradoras, laptops, transmisiones de fútbol) desplazaban al material
      periodístico legible
- [x] Descartar las piezas comerciales y preferir el material que sí se puede leer

### Alcance ampliado por el editor

- [x] Pedir a OpenAI título, descripción y cuerpo mejorados en un único resultado,
      con **negritas** y subtítulos `##` dentro del cuerpo
- [x] Contrastar los hechos contra el texto fuente guardado cuando exista; si la nota
      no trae fuente verificable, informar la limitación y nunca afirmar que quedó comprobada
- [x] Generar además un post revisable para redes, con el cierre exacto
      "Ver la nota en el siguiente link:" antes de las etiquetas
- [x] Añadir el área de post de redes al editor sin publicar ni guardar cambios sin
      una acción expresa del editor
- [x] Mantener toda nota generada o mejorada por OpenAI en estado Pendiente; solo el
      editor puede aprobarla y publicarla después de revisar el texto, imagen y post

## Ronda 53 · Imágenes faltantes en las notas 580 y 581

- [x] Verificar por qué las notas 580 y 581 no tenían imagen mientras 578 y 579 sí
- [x] Generar y asociar portadas de OpenAI sin cambiar texto ni estado pendiente
- [x] Regenerar la portada 580 sin personas ni rostros inventados
- [x] Verificar visualmente la portada 581 y confirmar que corresponde al tema
- [x] Verificar en la base que ambas notas tienen imagen y siguen pendientes

## Ronda 54 · Relevancia visual y fidelidad de portadas

- [x] Reforzar el prompt para prohibir personas, siluetas y cuerpos cuando la nota nombra personas
- [x] Añadir prueba de regresión del prompt visual
- [x] Ejecutar la prueba específica de OpenAI: 14 pruebas exitosas
- [x] Guardar checkpoint y avisar al editor

## Ronda 55 · Auditoría de desaparición de portadas en notas 580 y 581

- [x] Consultar el estado exacto en la base de datos de las notas 580 y 581 (imageUrl, imageSource, status)
- [x] Revisar los registros de servidor y tRPC para detectar si algún guardado o reescritura limpió el campo imageUrl
- [x] Revisar el comportamiento del componente ArticleEditor al abrir notas sin imagen o con imagen persistida
- [x] Identificar si la pérdida ocurre al guardar desde el panel o al procesar la entidad
- [x] Aplicar solución definitiva y registrar prueba de regresión
      EOF

## Ronda 56 · Auditoría de notas 580 a 595 en el dashboard

- [x] Consultar el listado completo de artículos en la base con su número, título, estado e imagen
- [x] Verificar si las notas entre 580 y 595 existen en la base o si fueron borradas
- [x] Revisar si la paginación o el filtro del dashboard oculta graders o sin imagen
- [x] Diagnosticar el motivo exacto por el cual el usuario no las ve en el panel
      EOF

## Ronda 57 · Clarificación de la política de imágenes de OpenAI

- [x] Aclarar la diferencia: la automatización masiva no crea imágenes por defecto, pero el botón manual de OpenAI en el editor debe generar y proponer la portada con OpenAI cuando el editor lo solicite
- [x] Mantener todas las notas generadas en estado Pendiente para revisión y aprobación manual
- [x] Confirmar con el usuario si desea que se ejecute la generación por OpenAI para las notas 580 a 595 desde el panel o script auxiliar
      EOF

## Ronda 58 · Botón manual “Solicitar a OpenAI”

- [x] Revisar el flujo actual de generación manual y el componente de imagen
- [x] Agregar debajo de la imagen el botón “Solicitar a OpenAI”
- [x] Generar usando título y descripción solo al presionar el botón
- [x] Mantener la imagen como propuesta local hasta que el editor guarde
- [x] Verificar que no exista generación masiva automática
- [x] Añadir pruebas y publicar checkpoint

## Ronda 59 · Separación de acciones: “Mejorar nota” y “Generar post”

- [x] Auditar por qué el botón anterior no rellenaba los campos o dejaba inglés
- [x] Dividir en dos botones independientes en el editor: “Mejorar nota” y “Generar post”
- [x] Asegurar que “Mejorar nota” llene título, descripción y cuerpo en español con negritas y subtítulos ##
- [x] Asegurar que “Generar post” llene únicamente el post para redes
- [x] Pruebas unitarias de separación y fidelidad en español
- [x] Guardar checkpoint y publicar

## Ronda 60 · Verificación del botón único en el editor

- [x] Revisar si ArticleEditor.tsx tiene múltiples secciones de IA o si el cambio se hizo en otro archivo
- [x] Comprobar si hay componentes duplicados o vistas de edición separadas (crear vs editar)
- [x] Asegurar que ambos botones (“Mejorar nota” y “Generar post”) aparezcan tanto al crear como al editar una nota
- [x] Verificar con captura de pantalla interna y prueba de compilación
- [x] Guardar checkpoint y confirmar al usuario

## Ronda 61 · Corrección del validador del botón “Generar post”

- [x] Auditar `socialPostGuard` y `normalizeSocialPost` en `openaiEditorial.ts`
- [x] Asegurar que si el modelo omite o varía ligeramente la frase de llamada, el normalizador la asegure de forma determinista antes de validarla
- [x] Ajustar el prompt para que el modelo incluya obligatoriamente "Ver la nota en el siguiente link:"
- [x] Añadir prueba unitaria para verificar la normalización robusta del post
- [x] Guardar checkpoint y publicar

## Ronda 62 · Desacoplamiento total entre Mejorar nota y Generar post

- [x] Eliminar cualquier validación o dependencia de socialPost en improveArticleWithOpenAi
- [x] Ajustar EDITORIAL_SCHEMA para que solo pida title, description, body, summary, verificationStatus y verificationNote
- [x] Asegurar que el botón "Mejorar nota" mejore exclusivamente el texto editorial sin requerir formato de redes sociales
- [x] Ejecutar suite de pruebas y TypeScript
- [x] Guardar checkpoint y publicar

## Ronda 63 · Auditoría del error persistente en “Mejorar nota”

- [x] Revisar `.manus-logs/` o rastro tRPC para ver qué procedimiento exacto lanzó la excepción "El post no contiene la llamada al enlace..."
- [x] Verificar si ArticleEditor.tsx sigue llamando aimproveWriting esperando `socialPost` o si otro archivo ejecuta la mejora combinada
- [x] Asegurar que ninguna función auxiliar de OpenAI valide `socialPost` cuando solo se mejora el texto
- [x] Guardar checkpoint y confirmar al usuario

## Ronda 79 · Diagnóstico de notificaciones de noticias

- [x] Revisar programación, configuración, destinatarios y ejecuciones recientes
- [x] Identificar y corregir la causa sin enviar notificaciones de prueba
- [x] Verificar que la próxima ejecución quede habilitada y publicar el resultado

## Ronda 80 · Auditoría completa de automatizaciones

- [x] Revisar tareas programadas, autenticación de callbacks y registros del servidor
- [x] Aislar la respuesta exacta de la generación automática sin asumir un problema de créditos
- [x] Corregir el componente técnico que impide crear noticias o notificaciones
- [x] Verificar la próxima ejecución habilitada y publicar el diagnóstico

## Ronda 81 · Ejecución manual completa de newsroom

- [x] Ejecutar las tandas A y B solicitadas para las ocho secciones
- [x] Verificar las notas creadas, su estado pendiente y los posibles bloqueos
- [x] Informar el resultado de la ronda manual

## Ronda 82 · Desactivación del modal de leads

- [x] Desactivar el renderizado público del modal sin eliminar el componente ni suscripciones
- [x] Verificar la portada sin modal y publicar el cambio reversible

## Ronda 83 · Consulta de clics publicitarios

- [x] Identificar si Cloud Learning Center registra eventos de clic en la analítica actual
- [x] Consultar y comunicar el total disponible de clics registrados

## Ronda 84 · Ocultación temporal de publicidad

- [x] Desactivar el renderizado de todos los espacios publicitarios y su altura reservada
- [x] Verificar las vistas públicas sin publicidad y publicar el cambio reversible

## Ronda 85 · Tipo de cambio y bloque central

- [x] Restaurar el widget actualizado dólar–colón en el encabezado público
- [x] Ocultar el bloque central restante de Cloud Learning Center sin dejar espacio reservado
- [x] Verificar escritorio y móvil y publicar el ajuste

## Ronda 86 · Vigencia extendida por sección

- [x] Mantener visibles Tecnología y Negocios durante 14 días
- [x] Conservar la vigencia actual en las demás secciones
- [x] Validar listados y archivo y publicar el ajuste

## Ronda 87 · Actualización de “También hoy”

- [x] Identificar la fuente y la causa de notas desactualizadas en el bloque
- [x] Corregir la consulta o caché para mostrar notas recientes
- [x] Validar portada y publicar el ajuste

## Ronda 88 · Estado editorial semiaprobada

- [x] Añadir el estado semiaprobada al modelo y procedimientos editoriales
- [x] Incorporar un toggle y filtros visuales en el dashboard de notas
- [x] Garantizar que las notas semiaprobadas no se publiquen automáticamente
- [x] Validar y publicar el flujo de trabajo compartido

## Ronda 89 · Estado editorial trabajada

- [x] Añadir trabajada al modelo y procedimientos de estado de las notas
- [x] Mostrar trabajada en los dropdowns y filtros del dashboard
- [x] Garantizar que trabajada siga siendo un estado interno no publicado
- [x] Validar y publicar el ajuste

## Ronda 90 · Indicador visual de notas trabajadas

- [x] Añadir un punto verde a las notas trabajadas en el Resumen
- [x] Añadir un punto verde a las notas trabajadas en Todas las notas
- [x] Validar y publicar el indicador visual

## Ronda 91 · Encabezado móvil y tipo de cambio

- [x] Separar visualmente el logo y la cotización dólar–colón en móvil
- [x] Verificar el encabezado en móvil y escritorio y publicar el arreglo

## Ronda 92 · Separación final del logo móvil

- [x] Bajar únicamente el logo móvil sin mover la cotización USD/BCCR
- [x] Verificar visualmente la separación y publicar el ajuste

## Ronda 93 · Incidencia de disponibilidad

- [x] Confirmar el estado público y de los servicios del sitio
- [x] Identificar la incidencia de enrutamiento externo y ejecutar recuperaciones disponibles
- [x] Informar el bloqueo externo y la ruta de escalamiento posterior al mantenimiento

## Ronda 94 · Respaldo privado en GitHub

- [x] Revisar el repositorio local y confirmar la exclusión de secretos
- [x] Crear un repositorio privado de respaldo y subir el código
- [x] Verificar el respaldo remoto y compartir el enlace

## Ronda 95 · Miniaturas propias de video

- [x] Eliminar la imagen de portada de la nota como respaldo visual del video
- [x] Conservar solo la miniatura propia del video o la que entrega YouTube
- [x] Validar y publicar el ajuste

## Ronda 96 · Revisión de video en nota 1137

- [x] Revisar los datos y el renderizado de video de la nota 1137
- [x] Eliminar cualquier uso residual de la portada como imagen del video
- [x] Validar la nota 1137 y publicar la corrección

## Ronda 97 · Verificación HTML de Search Console

- [x] Insertar la etiqueta de verificación de Google Search Console en el encabezado
- [x] Verificar que la etiqueta esté disponible y publicar el cambio

## Ronda 98 · Reparación de optimización de imágenes

- [x] Auditar la generación, persistencia y selección de variantes WebP
- [x] Corregir la ruta que impide optimizar nuevas imágenes
- [x] Reparar variantes faltantes de las notas afectadas y validar la publicación

## Ronda 99 · Límite de reparación manual de imágenes

- [x] Restringir el reparador manual a un máximo de las seis notas más recientes
- [x] Validar y guardar el límite solicitado

## Ronda 100 · Restauración de Cloud Learning Center

- [x] Revisar la prioridad de los interruptores de publicidad propia
- [x] Mostrar Cloud Learning Center cuando esté activado desde el dashboard
- [x] Verificar las ubicaciones públicas y publicar el ajuste

## Ronda 101 · Curaduría de inteligencia artificial en Tecnología

- [x] Priorizar fuentes oficiales de OpenAI, Anthropic, AWS/Bedrock, OpenRouter y Microsoft
- [x] Mantener fuentes secundarias confiables para tecnología no relacionada con IA
- [x] Validar actualidad, deduplicación y selección editorial automatizada

## Ronda 102 · Portada siempre completa

- [x] Revisar el criterio actual de notas vigentes en portada
- [x] Completar los espacios faltantes con las notas publicadas más recientes
- [x] Validar la portada sin afectar el archivo y publicar el ajuste

## Ronda 103 · Continuidad editorial de portada

- [x] Revisar por qué la portada muestra exclusivamente notas de hoy
- [x] Mezclar notas recientes anteriores sin desplazar las novedades principales
- [x] Validar la continuidad de secciones y publicar el ajuste

## Ronda 104 · Imagen de nota individual

- [x] Revisar la imagen y variantes de la nota sobre rotación territorial de policías
- [x] Confirmar que la tarjeta y la página individual reciben correctamente la misma portada
- [x] Validar públicamente la disponibilidad de la imagen y sus variantes

## Ronda 105 · Publicaciones relacionadas de redes sociales

- [x] Añadir un campo opcional de enlace de Facebook o Instagram a cada nota
- [x] Validar dominios y formatos públicos permitidos
- [x] Mostrar la publicación integrada dentro del artículo sin afectar el video
- [x] Validar el flujo en el dashboard y publicar la función

## Ronda 106 · Copiar post para redes

- [x] Añadir un botón para copiar el texto del post de redes sociales en el editor
- [x] Mostrar confirmación de copiado y validar el comportamiento

## Ronda 107 · Integración de Facebook en nota específica

- [x] Verificar el enlace relacionado guardado en la nota de extorsión
- [x] Corregir la persistencia o el renderizado que impida mostrarlo
- [x] Validar la publicación integrada en la nota pública

## Ronda 108 · Revisión posterior al segundo guardado

- [x] Confirmar que el enlace de Facebook actualizado quedó persistido
- [x] Corregir el punto de integración que aún impida mostrarlo
- [x] Volver a guardar el enlace en la nota y validar su publicación integrada

## Ronda 109 · Depuración de guardado de enlace social

- [x] Capturar el enlace recibido por el procedimiento de actualización
- [x] Corregir la ruta que lo vacía antes de persistirlo
- [x] Confirmar el bloque de Facebook visible en la nota 2402

## Ronda 110 · Enlace de video de Facebook no embebible

- [x] Verificar si el enlace compartido redirige a un permalink público
- [x] Evitar el cuadro de video no disponible cuando Facebook no permita insertarlo
- [x] Validar el comportamiento de la nota 2402 en móvil

## Ronda 111 · Asignación editorial por correo

- [x] Guardar el correo de la persona asignada en cada nota, sin cambiar sus permisos de acceso
- [x] Mostrar y cambiar la asignación desde Todas las notas, la cola de revisión y el editor
- [x] Permitir filtrar el listado por persona asignada y limpiar una asignación
- [x] Validar la migración, el flujo de guardado y la interfaz del dashboard
      (5 pruebas específicas, TypeScript y build correctos; la sesión del navegador de validación no estaba autenticada)

## Ronda 112 · Equipo editorial con acceso restringido

- [x] Gestionar correos de usuarios editoriales desde el dashboard
- [x] Permitir inicio de sesión con Manus solo a correos agregados por un administrador
- [x] Restringir a cada editor a las notas que tenga asignadas
- [x] Mantener para administradores la vista y las acciones completas
- [x] Validar migración, permisos, interfaz y publicación
      (9 pruebas específicas y TypeScript/build correctos; suite completa: 727 aprobadas, 3 fallos externos conocidos de Meta por token invalidado)

## Ronda 113 · Copiar descripción de nota

- [x] Añadir un botón Copiar descripción en el editor administrativo y el editor asignado
- [x] Confirmar el resultado al portapapeles y validar la interfaz
      (4 pruebas específicas, TypeScript y build correctos)

## Ronda 114 · Flujo de trabajo de editores

- [x] Permitir que editores creen notas propias en estado Trabajada
- [x] Mantener en Trabajada las notas asignadas que guarden
- [x] Corregir el botón para copiar el prompt editorial más el cuerpo de la nota
- [x] Validar permisos, contenido copiado, compilación y publicación
      (16 pruebas específicas y TypeScript/build correctos; suite completa: 734 aprobadas, 3 fallos externos conocidos de Meta por token invalidado)

## Ronda 115 · Borrar cuerpo de nota

- [x] Añadir un control de borrado con confirmación junto al cuerpo de la nota
- [x] Mantener la acción disponible para administradores y editores restringidos
- [x] Validar el flujo, la compilación y la publicación
      (4 pruebas específicas y TypeScript/build correctos; suite completa: 738 aprobadas, 3 fallos externos conocidos de Meta por token invalidado)

## Ronda 116 · Ficha completa para editores
- [x] Permitir que un editor complete metadatos, fuente y enlaces de una nota asignada o propia
- [x] Permitir cargar o vincular imagen y video solo en sus propias notas asignadas
- [x] Conservar el estado Trabajada y la aprobación/publicación exclusiva del administrador
- [x] Validar permisos, cargas, interfaz y publicación
      (24 pruebas específicas y TypeScript/build correctos; suite completa: 742 aprobadas, 3 fallos externos conocidos de Meta por token invalidado)
