# Ronda 19 — Diagnostico del flujo solo-pantallazo

## Por que el pantallazo no producia la nota

1. **Umbral de hechos demasiado alto para un pantallazo.**
   `ingestUploads` exige `facts.length > 80`. Un pantallazo de un post de
   Facebook o de un titular con bajada muchas veces rinde 40-70 caracteres de
   hechos reales. Con eso el intento se descarta en silencio y el flujo cae al
   texto pegado, que tambien exige `> 120`. Resultado: error "No se pudo leer el
   material de la fuente" aunque el pantallazo si era legible.

2. **Un solo intento de lectura, sin reintento.**
   `briefFromImage` corre una vez con `detail: "high"`. Si el modelo devuelve
   `readable: false` por prudencia (encabezados de interfaz, texto recortado),
   no hay segunda pasada con instrucciones mas explicitas.

3. **`readable` es un veto absoluto.**
   El modelo puede marcar `readable: false` y aun asi haber transcrito hechos
   utiles en `facts`. Hoy ese contenido se tira.

4. **El pantallazo no aporta nada visual.**
   El extractor solo devuelve texto. No hay descripcion de la escena, asi que
   cuando el editor no sube imagen propia la portada se genera desde el titular,
   sin relacion con lo que se veia en la captura.

## Cambios acordados

- Umbral propio y mas bajo para material subido, con reintento explicito.
- `readable: false` deja de ser veto cuando hay hechos sustanciales; se conserva
  como advertencia para el editor.
- El extractor de imagen devuelve tambien `scene`: descripcion en prosa de lo
  que se ve (lugar, hora del dia, clima, objetos, tipo de plano), sin rostros
  identificables ni elementos de interfaz.
- Casilla en la interfaz para generar la portada a partir de esa escena.

## Estado de implementacion

### Hecho en server/sourceIngest.ts

- `SourceBrief` ahora incluye `scene?: string` y `warning?: string`.
- `BRIEF_SCHEMA` pide `scene` (escena fotografica, sin interfaz ni rostros).
- `briefFromImage(imageUrl, insist)` acepta un segundo intento mas insistente.
- `briefFromVideo` tambien pide `scene`.
- `MIN_UPLOAD_FACTS = 40` y `briefIsUsable()` exportados: umbral propio para
  material subido; `readable: false` deja de vetar cuando hay el doble del
  umbral en hechos.
- `ingestUploads` encola dos pasadas del pantallazo, conserva `lastProblem` y
  devuelve un brief con `problem` cuando nada sirvio.
- `ingestSource` fusiona el problema del enlace con el resultado del pantallazo:
  si el pantallazo salvo la extraccion, el motivo del enlace baja a `warning`.
- El texto pegado tambien baja su umbral a `MIN_UPLOAD_FACTS`.

### Hecho en server/scenePrompt.ts (nuevo)

- `assessScene()` filtra por oracion: descarta las que hablan de la aplicacion
  (barras, botones, me gusta) y conserva las que describen el mundo. Exige al
  menos un termino de escena concreta (lugar, vehiculo, clima, hora).
- `buildScenePrompt()` arma el prompt en ingles como fotografia original, con
  prohibiciones explicitas de interfaz, rotulos, marcas de agua y rostros.

### Hecho en server/routers/crearNoticia.ts

- `extraer` devuelve `escena: { descripcion, disponible, motivo }` y propaga
  `brief.warning` en `aviso`.
- `publicar` acepta `generarDesdeEscena` y `escena`. Cuando aplica, pasa el
  prompt de escena a `renderCoverImage` y vacia `people` a proposito: buscar un
  retrato libre abandonaria la escena que el editor pidio.
- `imagePrompt` guarda la escena cuando se genero desde ella, para auditoria.

### Hecho en la interfaz

- Estado `scene` + `generateFromScene`; la casilla se marca sola cuando la
  escena es aprovechable y no hay imagen propia.
- `useSceneCover` respeta la jerarquia: una imagen propia verificada siempre
  gana sobre la recreacion generada.
- La casilla se desactiva con explicacion cuando no hay escena aprovechable o
  cuando ya hay imagen propia aceptada, y ofrece ver la escena a recrear.
- El resumen "Portada que se usara" refleja el modo de escena.

### Pruebas

- `server/scenePrompt.test.ts`: 19 casos sobre `briefIsUsable`, `assessScene` y
  `buildScenePrompt`. Total del proyecto: 180 pruebas pasando.
