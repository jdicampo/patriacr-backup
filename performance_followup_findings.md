# Verificación visual de optimización de terceros

- La captura de escritorio y la de móvil realizadas tras la ventana de espera mostraron que el modal de suscripción aún podía superponerse a la portada durante una medición lenta.
- Para preservar el diseño editorial y evitar que ese modal vuelva a competir con el LCP, la ventana pasiva se amplió a 60 segundos. Una interacción del lector mantiene el retraso corto de tres segundos.
- La misma ventana pasiva de 60 segundos se aplica a AdSense, Analytics y Meta Pixel; la interacción del lector los activa de inmediato.
- No se modificaron artículos, imágenes editoriales, contenido ni estructura visual de tarjetas.

## Medición posterior al despliegue

La auditoría móvil iniciada en PageSpeed el 14 de agosto de 2026 a las 01:54 CST permaneció en estado de procesamiento durante las comprobaciones iniciales. El documento publicado ya no incluye los tres scripts externos en el HTML inicial, lo cual confirma que el diferimiento se propagó; la puntuación nueva se registrará cuando Google termine la ejecución de laboratorio.

La medición finalmente completada reportó 35/100 en móvil, FCP de 5.0 s, LCP de 7.4 s, TBT de 119 ms y CLS de 1.01. Frente a la línea base móvil (33/100, LCP de 27.6 s), la velocidad de contenido principal mejoró de forma marcada, pero el CLS se mantuvo elevado. PageSpeed asoció los principales culpables de desplazamiento a fuentes web y mantuvo una oportunidad de 1,400 ms por solicitudes de CSS y fuentes que bloquean el renderizado.

La comprobación visual posterior confirmó que la portada termina de cargar con su contenido editorial. El modal de suscripción se ve únicamente en la captura de larga duración, coherente con la ventana pasiva de 60 segundos; no forma parte de la primera pintura.
