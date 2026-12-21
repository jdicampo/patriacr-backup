# PatriaCR

PatriaCR es un portal de noticias costarricense con una portada editorial, secciones temáticas, archivo histórico, noticias individuales y un dashboard protegido para administrar el flujo de redacción. El proyecto combina una interfaz React, un servidor Express con tRPC, una base de datos MySQL/TiDB mediante Drizzle ORM y almacenamiento de archivos para imágenes y videos.

Sitio publicado: [patriacr.com](https://patriacr.com)  
Repositorio de respaldo: [github.com/jdicampo/patriacr-backup](https://github.com/jdicampo/patriacr-backup)

## Qué resuelve el proyecto

El portal organiza noticias de Costa Rica y cobertura internacional en ocho secciones:

- Sucesos
- Nacionales
- Deportes
- Internacionales
- Tecnología
- Política
- Entretenimiento
- Negocios

La portada ordena las notas según una calificación editorial interna de 1 a 5 y aplica reglas de actualidad, vigencia, sección y disponibilidad. La calificación sirve para ordenar el contenido y no se muestra al público.

Cada nota puede incluir título, descripción o entradilla, cuerpo en Markdown, imagen de portada, derivados optimizados para distintos tamaños, video de YouTube o MP4/WEBM, una publicación relacionada de Facebook o Instagram, fuente, autor, etiquetas y texto para redes sociales.

El sistema mantiene una separación entre la preparación editorial y la publicación. Las notas de La Nación y CRhoy pasan por aprobación. Los editores restringidos trabajan notas asignadas y no pueden publicarlas ni modificar su calificación interna.

## Funciones principales

### Sitio público

- Portada con selección editorial y bloques por sección.
- Rutas de sucesos, nacionales, deportes, internacionales, tecnología, política, entretenimiento y negocios.
- Página individual de cada nota.
- Archivo histórico.
- Datos estructurados, sitemap, `robots.txt` y `ads.txt` para buscadores.
- Video compatible con buscadores mediante datos de video y reproducción de YouTube o archivos propios.
- Inserciones de publicidad de AdSense y espacios publicitarios configurables.
- Formulario de contacto.
- Suscripción a noticias y promociones.
- Pixel de Meta y analítica configurada en el cliente.
- Indicador del tipo de cambio cuando el dato está disponible desde la fuente configurada.

### Dashboard administrativo

El dashboard completo está disponible únicamente para cuentas con rol `admin`. Incluye:

- Resumen operativo.
- Creación manual de notas.
- Todas las notas con filtros y búsqueda.
- Cola de revisión.
- Edición de texto, imagen, video y publicación relacionada.
- Calificación editorial interna de 1 a 5.
- Aprobación, rechazo y publicación.
- Asignación de notas a correos del equipo editorial.
- Automatización del newsroom.
- Administración de publicaciones sociales.
- Suscriptores y mensajes de contacto.
- Configuración del sitio y del equipo editorial.
- Registro de solicitudes MCP y costos estimados en archivos operativos del servidor.

### Dashboard de editores asignados

Las cuentas con rol `editor` solo ven sus notas asignadas. El acceso se valida en el servidor usando el correo autenticado, no mediante un `articleId` enviado por el cliente.

Un editor puede:

- Ver la lista de notas asignadas a su correo.
- Crear una nota nueva, que queda autoasignada a su cuenta.
- Editar título, descripción, cuerpo, sección, autor, etiquetas y fuente.
- Subir o cambiar una imagen de portada.
- Agregar un enlace de YouTube o subir un video MP4/WEBM.
- Agregar una publicación relacionada de Facebook o Instagram.
- Editar y copiar el post para redes.
- Usar las herramientas MCP de mejora editorial, generación de post y solicitud explícita de imagen.
- Guardar la nota en estado `trabajada` para revisión administrativa.

Un editor no puede publicar, rechazar, aprobar, asignar notas ni cambiar la calificación interna.

## Asistente editorial MCP

La integración MCP está implementada en `server/MCPConnexions.ts`. Usa las mismas herramientas para OpenAI, Claude y DeepSeek, con las claves guardadas únicamente en el entorno del servidor.

| Herramienta | Resultado | Proveedores |
|---|---|---|
| `improve_note` | Mejora título, descripción y cuerpo conservando los hechos verificables. | OpenAI, Claude y DeepSeek |
| `create_social_post` | Genera un post para Facebook e Instagram con la frase que permite agregar el enlace de la nota. | OpenAI, Claude y DeepSeek |
| `generate_image` | Genera una portada editorial en JPEG. | OpenAI |

Las acciones MCP del editor asignado están separadas en tres botones. La mejora, el post y la imagen se colocan primero en el formulario local. La nota no se actualiza ni se publica automáticamente por usar MCP. El editor debe revisar el resultado y pulsar **Guardar trabajo**.

La mejora editorial solicita:

- Español claro para una persona promedio.
- Conservación de los hechos y del detalle original.
- Uso de `*texto*` para énfasis y `##` para subtítulos.
- Verificación en línea cuando existe una fuente disponible.
- Contexto adicional únicamente cuando es verificable y relevante.
- Ausencia de párrafos completos en inglés.
- Ausencia de nombres, cifras, fechas, citas o consecuencias inventadas.

La imagen se solicita mediante un botón explícito. El editor puede agregar instrucciones adicionales de hasta 2.000 caracteres. La conexión usa un modelo de imagen de OpenAI y calidad media para controlar el costo. Claude y DeepSeek no generan imágenes dentro de esta implementación.

### Configuración MCP

Variables de claves:

```text
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
DEEPSEEK_API_KEY=...
```

Variables opcionales:

```text
MCP_OPENAI_MODEL=gpt-5.4-mini
MCP_ANTHROPIC_MODEL=claude-sonnet-5-5
MCP_DEEPSEEK_MODEL=deepseek-flash
MCP_OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_BASE_URL=https://api.openai.com/v1
ANTHROPIC_BASE_URL=https://api.anthropic.com
DEEPSEEK_BASE_URL=https://api.deepseek.com
MCP_LOG_PATH=/ruta/opcional/mcp-requests.jsonl
MCP_MODEL_PRICING_JSON={}
```

El catálogo del selector de costo se mantiene en `shared/mcpModels.ts`. Sus niveles son una guía operativa para elegir modelos de costo bajo, medio o alto. Los nombres, precios y disponibilidad de los proveedores pueden cambiar.

El servidor MCP se puede iniciar por stdio con:

```bash
pnpm mcp
```

Ejemplo de configuración para un cliente MCP:

```json
{
  "mcpServers": {
    "patriacr": {
      "command": "pnpm",
      "args": ["mcp"],
      "cwd": "/home/ubuntu/patriacr"
    }
  }
}
```

## Registro de solicitudes MCP

Las solicitudes se registran en el servidor, normalmente en:

```text
.manus-logs/mcp-requests.jsonl
.manus-logs/mcp-requests.log
```

El archivo JSONL sirve para procesamiento automático. El archivo `.log` está pensado para lectura humana. Los registros incluyen acción, proveedor, modelo, noticia, estado, duración, uso reportado y costo estimado cuando se puede calcular.

Los logs no deben subirse al repositorio. El proyecto los excluye mediante `.gitignore`. Las claves API y el cuerpo completo de las notas tampoco se escriben en el log.

## Arquitectura

### Cliente

La interfaz está en `client/src` y usa:

- React 19.
- TypeScript.
- Vite.
- Wouter para rutas.
- Tailwind CSS 4.
- Radix UI para controles accesibles.
- TanStack React Query a través de tRPC.
- `lucide-react` para iconos.

Rutas principales:

| Ruta | Uso |
|---|---|
| `/` | Portada |
| `/seccion/:slug` | Sección temática |
| `/noticia/:slug` | Nota pública |
| `/archivo` | Archivo histórico |
| `/contacto` | Formulario de contacto |
| `/principios-editoriales` | Principios editoriales |
| `/dashboard` | Dashboard según el rol autenticado |
| `/dashboard/noticias` | Todas las notas para administradores |
| `/dashboard/noticias/nueva` | Creación administrativa |
| `/dashboard/noticias/:id` | Edición administrativa |
| `/dashboard/mis-notas/:id` | Edición restringida de una nota asignada |
| `/dashboard/revision` | Cola de revisión |
| `/dashboard/automatizacion` | Configuración y ejecuciones automáticas |
| `/dashboard/redes` | Distribución social |
| `/dashboard/suscriptores` | Suscriptores |
| `/dashboard/mensajes` | Mensajes de contacto |
| `/dashboard/configuracion` | Ajustes y equipo editorial |
| `/crearnoticia` | Flujo de creación desde una fuente |

### Servidor

El servidor está en `server` y se ejecuta con Express. Expone:

- tRPC en `/api/trpc`.
- OAuth y autenticación de Manus.
- Proxy de almacenamiento.
- Endpoints de sitemap, robots y `ads.txt`.
- Callbacks protegidos para la automatización.
- Archivos estáticos en producción.

Los routers principales son:

- `server/routers/public.ts`: consultas públicas y formularios.
- `server/routers/admin.ts`: operaciones administrativas.
- `server/routers/editor.ts`: operaciones restringidas por asignación.
- `server/routers/crearNoticia.ts`: creación desde fuentes.
- `server/routers/social.ts`: control de publicaciones sociales.

### Datos y almacenamiento

La definición de datos está en `drizzle/schema.ts`. Las migraciones están en `drizzle/`.

La tabla `articles` contiene, entre otros campos:

- Número consecutivo visible y `slug` público.
- Título, descripción y cuerpo.
- Imagen original y derivados hero, card y mobile.
- Video y publicación social relacionada.
- Sección, autor, etiquetas y fuente.
- Calificación interna y estado editorial.
- Correo del editor asignado.
- Estado de verificación factual.
- Fechas de creación, actualización y publicación.

Los estados editoriales disponibles son:

```text
pending
semiaprobada
trabajada
published
rejected
```

Las cargas de imágenes pasan por validación y pueden generar derivados WebP. Los videos aceptados son YouTube, MP4 y WEBM según el flujo usado.

## Automatización editorial

Los callbacks están en `server/scheduled.ts` y usan rutas bajo `/api/scheduled/`:

```text
POST /api/scheduled/newsroom
POST /api/scheduled/social
```

El callback del newsroom acepta ediciones como mañana, mediodía y noche. Divide las secciones en dos lotes para mantener cada ejecución dentro del límite de tiempo del servidor. También existe una ronda ejecutiva para Política y Nacionales.

Los callbacks aceptan solicitudes de Heartbeat o de un administrador autenticado. Cada ejecución se registra en `automation_runs` con estado, cantidad de notas, secciones procesadas y detalle del resultado.

La automatización respeta la configuración editorial almacenada en la base de datos. No debe forzarse la generación de imágenes desde el cron si la opción de imágenes está desactivada.

## Variables de entorno

El servidor usa `dotenv/config` en desarrollo. En producción, las variables deben configurarse como secretos del entorno y nunca deben escribirse en el cliente o en GitHub.

Variables principales:

```text
DATABASE_URL=...
JWT_SECRET=...
VITE_APP_ID=...
OAUTH_SERVER_URL=...
OWNER_OPEN_ID=...
BUILT_IN_FORGE_API_URL=...
BUILT_IN_FORGE_API_KEY=...
```

Integración con Meta:

```text
META_PAGE_ID=...
META_PAGE_TOKEN=...
META_IG_ID=...
META_APP_ID=...
META_APP_SECRET=...
```

Integración MCP:

```text
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
DEEPSEEK_API_KEY=...
```

No se deben incluir valores reales en este README, en el código del cliente, en archivos de configuración versionados ni en mensajes públicos. Si una clave llega a publicarse, debe revocarse y reemplazarse desde el proveedor correspondiente.

## Instalación local

Requisitos:

- Node.js compatible con el proyecto.
- pnpm 10.
- MySQL o TiDB accesible mediante `DATABASE_URL`.
- Secretos de autenticación y almacenamiento configurados.
- Claves de terceros solo cuando se vaya a usar la función correspondiente.

Instalación:

```bash
git clone https://github.com/jdicampo/patriacr-backup.git
cd patriacr
pnpm install
```

Configure las variables de entorno en el entorno local. No cree un archivo con claves dentro del repositorio si puede usar el gestor de secretos de su entorno.

Para generar y aplicar migraciones en un entorno autorizado:

```bash
pnpm db:push
```

Para iniciar el servidor en desarrollo:

```bash
pnpm dev
```

El servidor busca el puerto 3000 y usa el siguiente disponible si ese puerto está ocupado.

## Comandos del proyecto

```bash
pnpm dev       # Desarrollo con Vite y servidor Express
pnpm build     # Build del cliente y bundle del servidor
pnpm start     # Ejecuta el bundle de producción
pnpm check     # Verificación de TypeScript
pnpm test      # Suite completa de Vitest
pnpm format    # Formatea el proyecto con Prettier
pnpm db:push   # Genera y aplica migraciones Drizzle
pnpm mcp       # Inicia el servidor MCP por stdio
```

Pruebas focalizadas de las áreas más sensibles:

```bash
pnpm vitest run \
  server/MCPConnexions.test.ts \
  server/openaiEditorial.test.ts \
  server/editorFullWorkspace.test.ts \
  server/editorAccess.test.ts
```

Las pruebas en archivos con sufijo `.live.test.ts` requieren credenciales y se ejecutan únicamente cuando sus variables de activación están configuradas. No deben activarse por accidente en una validación que deba evitar consumo de APIs.

## Flujo recomendado de desarrollo

1. Trabaje en una rama o en la copia autorizada del proyecto.
2. Revise los archivos relacionados antes de cambiar un flujo editorial.
3. Mantenga la validación de permisos en el servidor, aunque el cliente oculte un botón.
4. Ejecute `pnpm check` después de cambios TypeScript.
5. Ejecute pruebas focalizadas y luego la suite completa cuando el cambio lo permita.
6. Ejecute `git diff --check` antes de crear el commit.
7. No incluya `.manus-logs/`, `.project-config.json`, `dist/`, `node_modules/` ni secretos.
8. Verifique el commit y el estado de publicación después de subirlo.

## Publicación

El proyecto se administra como un sitio Webdev con publicación automática configurada. Una publicación debe partir de un commit confirmado en `main`. El repositorio de respaldo de GitHub se mantiene en:

```text
https://github.com/jdicampo/patriacr-backup
```

La publicación del sitio público actual es:

```text
https://patriacr.com
```

Antes de anunciar una publicación, compruebe:

- Que `pnpm check` pase.
- Que las pruebas afectadas pasen.
- Que `git diff --check` no reporte errores.
- Que el commit esté en `main`.
- Que no haya claves o artefactos ignorados añadidos al commit.
- Que Webdev confirme el estado final de publicación.

## Archivos importantes

| Archivo | Responsabilidad |
|---|---|
| `client/src/App.tsx` | Rutas del cliente |
| `client/src/pages/Home.tsx` | Portada |
| `client/src/pages/Article.tsx` | Nota pública |
| `client/src/pages/admin/ArticleEditor.tsx` | Editor administrativo |
| `client/src/pages/editor/EditorArticle.tsx` | Editor restringido |
| `client/src/components/admin/AdminShell.tsx` | Acceso y navegación del dashboard |
| `server/routers.ts` | Composición de routers tRPC |
| `server/routers/admin.ts` | Procedimientos administrativos |
| `server/routers/editor.ts` | Procedimientos por asignación |
| `server/MCPConnexions.ts` | Servidor MCP y proveedores de IA |
| `server/mcpRequestLog.ts` | Registro de solicitudes y costos MCP |
| `server/newsroom.ts` | Reglas de creación y selección editorial |
| `server/newsroomDb.ts` | Acceso de datos del newsroom |
| `server/scheduled.ts` | Callbacks de automatización |
| `server/socialMeta.ts` | Integración de publicación en Meta |
| `server/imageVariants.ts` | Derivados y optimización de imágenes |
| `server/videoSeo.ts` | Datos y reglas SEO para video |
| `shared/mcpModels.ts` | Catálogo de proveedores y modelos MCP |
| `shared/sections.ts` | Secciones, estados y constantes editoriales |
| `drizzle/schema.ts` | Esquema MySQL/TiDB |
| `docs/MCPConnexions.md` | Guía detallada de MCP |

## Documentación complementaria

- [Guía de MCP](docs/MCPConnexions.md)
- [Integración de Meta](docs/meta-integracion.md)
- [Fuentes y API de OpenAI](docs/openai-api-sources.md)
- [Redes sociales](docs/redes-sociales.md)
- [Guía de redes](GUIA-REDES.md)

## Licencia

El proyecto declara licencia MIT en `package.json`. Las imágenes, fuentes, marcas y credenciales de terceros tienen sus propias condiciones de uso. La licencia del código no concede derechos sobre esos recursos externos.
