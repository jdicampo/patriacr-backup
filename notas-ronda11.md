# Ronda 11 — publicidad propia en los espacios de AdSense

## Creatividades (CloudLearningCenter.lat)

| Espacio | Ruta servida | Proporción |
|---|---|---|
| Banner superior | `/manus-storage/clc-ad-leaderboard-trim_af3e93f5.png` | 5.062 / 1 |
| Lateral | `/manus-storage/clc-ad-sidebar_5268ae40.png` | 0.8 / 1 |
| Dentro del contenido | `/manus-storage/clc-ad-incontent_d74d11d5.png` | 2.333 / 1 |

Originales en `/home/ubuntu/webdev-static-assets/clc-ad-*.png`; el recorte de
márgenes blancos se hace con `trim_ads.py` en esa misma carpeta.

## Estado verificado

- 77 pruebas vitest pasando (14 nuevas en `server/houseAds.test.ts`), tipos limpios.
- Portada y sección muestran las tres creatividades con la etiqueta
  «PUBLICIDAD · CloudLearningCenter.lat».
- Nota individual verificada en
  `/noticia/prodhab-obliga-al-tse-a-pedir-consentimiento-por-uso-de-datos-biometricos-el-tribunal-anuncia-recursos`:
  banner superior, lateral y dentro del contenido con creatividad propia.
- Rutas públicas: `/`, `/seccion/:slug`, `/noticia/:slug`, `/archivo`,
  `/contacto`, `/principios-editoriales`. (`/nota/1` no existe.)
- Pendiente resuelto: en móvil (375 px) el banner 5:1 quedaba ilegible, por lo
  que el espacio superior usa la creatividad vertical de menor relación de
  aspecto por debajo de `sm`.

## Relevo automático

`resolveAdFill` en `client/src/lib/houseAds.ts` decide por espacio:
AdSense activo + ID de cliente + ID de bloque → anuncio real; si falta alguno y
`houseAdsEnabled` está activo → creatividad propia; si no → marco vacío.
