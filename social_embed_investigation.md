# Verificación de integración social — nota 2402

- Fecha de revisión: 2026-09-13.
- Enlace evaluado: `https://www.facebook.com/share/v/1EvxXBPiLY/`.
- Resultado: Facebook lo redirige a `story.php` y solicita iniciar sesión para ver el contenido.
- Conclusión: no es una publicación pública embebible; el mensaje “Video Unavailable” lo entrega Facebook, no PatriaCR.
- Acción de producto: el bloque debe evitar cargar un iframe de video para enlaces compartidos que requieren sesión y presentar un enlace externo sin dejar un área vacía.
