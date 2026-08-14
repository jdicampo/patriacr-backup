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
