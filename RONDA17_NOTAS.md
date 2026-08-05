# Ronda 17 — /crearnoticia (notas de trabajo)

## Hecho

- `server/sourceIngest.ts` — extractor: `fetchPage`, `htmlToText`, `ingestSource`,
  `isMetaUrl`, `META_BLOCKED_MESSAGE`, tipo `SourceBrief`. Prioridad: enlace →
  pantallazo → video → texto pegado. `INGEST_MODEL = "gpt-5-mini"`.
- `server/screenshotDetector.ts` — `inspectPublishableImage(url, fileName?)`,
  `looksLikeScreenshotName`, `REJECT_THRESHOLD = 70`, tipo `ScreenshotVerdict`.
- `drizzle/schema.ts` + base de datos: columna `videoUrl text` en `articles`
  (migración `drizzle/0006_daffy_radioactive_man.sql`, ya aplicada y verificada).

## Piezas que se reutilizan

- `server/newsroom.ts`: `NEWSROOM_MODEL`, `sanitizeBody`, `renderCoverImage(draft, section)`
  (draft necesita `imagePrompt`, `title`, `people`), tipo `CoverImage`
  (`url`, `provenance: "free-photo" | "generated"`, `credit`, `license`, `sourcePage`).
- `server/newsroomDb.ts`: `buildUniqueSlug(title, excludeId?)`, `insertArticle(values)`
  (asigna `numeroNota` solo).
- `shared/sections.ts`: `SECTION_KEYS`, `SECTIONS`, `normalizeSourceName`, `RATING_MIN/MAX`.
- `shared/editorialLine.ts`: `buildEditorialGuidelines`, `editorialNoteForSection`.
- `server/storage.ts`: `storagePut(key, data, contentType)` → `/manus-storage/{key}`.
- `server/_core/trpc.ts`: `adminProcedure`, `router`.
- `client/src/components/admin/AdminShell.tsx`: envoltura con puerta de rol admin
  (arreglo `NAV` en líneas ~23-32).
- `client/src/pages/admin/ArticleEditor.tsx`: patrón de formulario y mutaciones.

## Pendiente

1. `server/routers/crearNoticia.ts`: `subirArchivo`, `extraer`, `redactar`, `publicar`.
   Montar en `server/routers.ts` como `crearNoticia`.
2. `client/src/pages/admin/CrearNoticia.tsx` + ruta `/crearnoticia` en `App.tsx`.
3. Video publicable en la nota pública (`server/routers/public.ts` `toPublicArticle`,
   `client/src/pages/Article.tsx`).
4. Pruebas vitest + checkpoint.

## Reglas que el código debe respetar

- El enlace siempre manda como fuente de hechos.
- Pantallazo y video de la sección 1 son evidencia: nunca en `imageUrl` ni `videoUrl`.
- La imagen de la sección 2 pasa por `inspectPublishableImage` antes de aceptarse.
- Sin imagen publicable: foto libre de la persona nombrada, o arte de contexto sin rostros.
- `sanitizeBody` antes de guardar cuerpo y bajada. `origin: "manual"`.
- Enlaces de Facebook/Instagram: mensaje honesto, nunca contenido inventado.
