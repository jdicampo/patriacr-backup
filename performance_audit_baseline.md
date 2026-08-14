# Línea base de rendimiento — 14 de agosto de 2026

## PageSpeed Insights: patriacr.com

| Métrica | Escritorio | Móvil |
|---|---:|---:|
| Rendimiento | 43 | 33 |
| First Contentful Paint | 1.3 s | 6.8 s |
| Largest Contentful Paint | 5.1 s | 27.6 s |
| Total Blocking Time | 10 ms | 33 ms |
| Cumulative Layout Shift | 0.735 | 1.01 |
| Speed Index | 2.9 s | 8.0 s |

## Hallazgos confirmados

1. **Imágenes**: PageSpeed estima 20,062 KiB de ahorro potencial en escritorio y 9,351 KiB en móvil. El peso total de red reportado fue 22,145 KiB. La portada descarga imágenes de notas y creatividades publicitarias PNG de gran tamaño, aunque varias se presentan como miniaturas.
2. **Estabilidad visual**: el CLS es 0.735 en escritorio y 1.01 en móvil. Las fuentes remotas, imágenes sin dimensiones intrínsecas conocidas y bloques de anuncios de altura dinámica aparecen como los principales candidatos.
3. **Recursos de bloqueo**: se reportan 210 ms de ahorro en escritorio y 1,020 ms en móvil por recursos bloqueantes; la hoja principal y dos familias de Google Fonts se cargan en el camino crítico.
4. **JavaScript y terceros**: Lighthouse reporta 628 KiB de JavaScript sin usar. Analytics, Meta Pixel, AdSense y Umami contribuyen a la carga inicial; Meta Pixel genera también 13 KiB de JavaScript heredado y parte de los problemas de caché.
5. **No modificar aún**: esta línea base se guardó antes de cualquier cambio de rendimiento, tal como solicitó el editor.
