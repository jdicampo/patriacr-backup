# Diagnóstico: "no me funciona el 184"

Datos leídos de la base (05 ago 2026):

- Nota 184 → id interno `2700001`, `published`, rating 4, con imagen
  `/manus-storage/generated/1785892713472_36b91115.png`, slug
  `alianza-open-secure-ai-avanza-y-presenta-propuestas-para-defenderse-de-agentes-de-ia`.
  Existe y es publicable, así que la resolución por número no es el problema.
- `socialPosts` completo (7 filas): 180001/#190 pending, 150001/#178 pending,
  120001/#183 pending, 90001/#182 failed, 60001/#183 failed, 1/#188 posted.
  Ninguna fila corresponde a la 184, es decir el intento manual **ni siquiera
  llegó a crear la fila del libro**: falló antes de `claimSocialPost`.

Puntos que pueden abortar antes de la fila, en orden dentro de
`publishArticleToNetwork`:
1. `article.imageUrl` vacío → "La nota no tiene imagen" (no aplica, tiene).
2. `inspectPublishableImage` → si cree que es captura de pantalla devuelve
   `skipped` con el motivo. **Candidato principal.**
3. `generateCaption` → si el LLM falla, la excepción sube sin fila creada y el
   panel solo muestra el mensaje crudo.

Además: tres filas quedaron en `pending` (#190, #178, #183). `reapStalePending`
solo corre dentro de `runSocialTick`, no en la publicación manual, y esas filas
bloquean esas notas para siempre en el listado de candidatas.

## Prueba directa (probe184.ts)

- `findPublishableArticleByNumber(184)` → encuentra la nota (id 2700001).
- `inspectPublishableImage` → `isScreenshot: false`, así que no la bloquea.
- `generateCaption` → funciona.
- `listManualCandidates({network:"facebook"})` → 183, 182, 178, 176, 170, 169,
  167, 166. **La 184 NO aparece** aunque está publicada y con imagen.

Conclusión: la resolución y las compuertas están bien; el problema está en la
lista/estado que ve el editor. La 184 falta en las candidatas y las filas
`pending` viejas (#190, #178, #183) siguen bloqueando notas sin caducar.

## Causa real (probe184b.ts)

Con `limit: 100` la 184 **sí** aparece: es la candidata número 35, porque el
orden es `rating DESC, publishedAt DESC` y hay 34 notas con rating 5 delante.
Con el `limit: 25` que usa el panel la 184 queda fuera de la vista, y el editor
concluye (razonablemente) que "no funciona".

Dos defectos de diseño en `listManualCandidates`:
1. Ordena por calificación, no por recencia. Para una publicación manual el
   editor casi siempre quiere una nota **reciente**, no la mejor calificada del
   archivo. Debe ordenarse por `publishedAt DESC`.
2. El límite de 25 corta en silencio; hace falta un buscador por número o
   titular para llegar a cualquier nota.

Y el bloqueo aparte: `reapStalePending` nunca corre en la ruta manual, así que
#190 sigue "reservada" desde hace horas por un intento interrumpido.
