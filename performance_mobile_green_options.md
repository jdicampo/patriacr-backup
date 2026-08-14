# Opciones para llevar PageSpeed móvil a verde

## Línea base posterior a las optimizaciones compartidas

- Rendimiento móvil: 70/100.
- FCP: 2.13 s.
- LCP: 4.51 s.
- TBT: 32 ms.
- CLS: 0.18.
- Speed Index: 5.18 s.

La puntuación ya no está limitada por bloqueo de JavaScript. Los principales cuellos de botella son la entrega de la imagen LCP, la carga de imágenes que todavía se anticipa por debajo del primer bloque de lectura, la hoja CSS crítica y un cambio de geometría menor ligado a fuentes.

## Alternativas propuestas

| Opción | Mejora esperada | Consecuencia |
|---|---|---|
| Imagen principal móvil 768w WebP/AVIF mediante picture | Reduce LCP y bytes del titular principal | Menor resolución solo si se amplía mucho la imagen en móvil |
| Carga por intersección de imágenes estrictamente bajo el primer bloque | Evita descargas fuera de pantalla y mejora Speed Index | Una tarjeta puede tardar una fracción de segundo al hacer desplazamiento rápido |
| Diferir importaciones secundarias sin modulepreload | Reduce JS inicial no usado | Primera apertura de suscripción o pie puede tardar un instante adicional |
| CSS crítico de cabecera y portada, resto diferido | Recorta el bloqueo CSS estimado | Riesgo controlado de transición breve de estilos en conexiones muy lentas |
| Variante WebP del logo y promo secundaria | Reduce el ahorro de imágenes aún señalado | Ningún cambio perceptible en tamaño normal |
| Cargar tipo de cambio tras la primera pintura | Reduce la dependencia de datos inicial | El valor BCCR puede aparecer un poco después |

## Medición posterior provisional

El análisis iniciado a las 02:46 UTC aún mostró 70/100, FCP 2.1 s, LCP 4.5 s y CLS 0.18. Su traza seguía solicitando `portada-web/nota-641` en vez de la variante `portada-movil`; antes de interpretar el resultado definitivo debe verificarse la propagación de la API y repetirse la medición con una corrida nueva.

## Medición posterior confirmada

La repetición posterior a la propagación confirmó la variante `portada-movil` y elevó la puntuación de 70 a 85. Métricas: FCP 2.1 s, LCP 3.8 s, TBT 15 ms, CLS 0.02 y Speed Index 3.7 s. Para superar 90, PageSpeed aún estima 300 ms por CSS bloqueante, 116 KiB de imágenes por optimizar y 113 KiB de JavaScript no utilizado.

## Medición final en curso

La nueva corrida se inició a las 02:58 UTC después de publicar las variantes móviles compactas de 640 px / calidad 76. La API pública ya expone la nueva URL de `portada-movil` para la nota principal; falta registrar el resultado consolidado de PageSpeed.

La corrida posterior iniciada a las 03:05 UTC incorpora además el logo WebP y el diferimiento de notificaciones. Al último sondeo, PageSpeed seguía procesando las métricas; no se interpreta ningún puntaje hasta que Google entregue el resultado consolidado.

## Resultado de la última corrida

Google consolidó la corrida de las 03:05 UTC en 85/100: FCP 2.1 s, LCP 3.75 s, TBT 0 ms, CLS 0.02 y Speed Index 4.21 s. Las oportunidades restantes reportadas son 300 ms de CSS bloqueante, 108 KiB de entrega de imágenes y 113 KiB de JavaScript sin usar. La traza todavía lista `sonner`, pero la versión publicada ya expone el logo WebP; el siguiente diagnóstico localizó imports estáticos de `sonner` en el pie y la suscripción diferidos.

La medición iniciada a las 03:09 UTC corresponde al pie y la suscripción diferidos por separado. Google todavía no había consolidado el valor al último sondeo, por lo que se mantiene pendiente antes de cerrar la ronda.

Google consolidó esa corrida en 89/100: FCP 2.1 s, LCP 3.31 s, TBT 0 ms, CLS 0.02 y Speed Index 3.54 s. La diferencia para verde es marginal. Permanecen 310 ms de CSS bloqueante, 50 KiB de imágenes optimizables y 113 KiB de JavaScript señalado como no usado; se priorizará reducir la variante móvil del titular y del logo sin cambiar la composición.

La corrida iniciada a las 03:15 UTC incluye la portada móvil de 576 px / calidad 72 y sigue procesándose al último sondeo. El resultado se registrará únicamente cuando PageSpeed entregue las métricas consolidadas.

La corrida consolidada marcó 87/100: FCP 2.13 s, LCP 3.45 s, TBT 0 ms, CLS 0 y Speed Index 4.30 s. Aun con menor peso de imágenes, el reporte conserva 300 ms de CSS bloqueante y 118 KiB de JavaScript no utilizado en el paquete inicial. La siguiente acción debe enfocarse en el CSS crítico y en la separación real de dependencias públicas, no en comprimir más las fotografías.
