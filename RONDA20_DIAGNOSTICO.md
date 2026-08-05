# Ronda 20 — por que un pantallazo legible se rechazaba

## Sintoma

Con la captura real (maestra detenida, OIJ Cartago), `/crearnoticia` respondia:

> No se pudo leer texto noticioso en el material subido.

La imagen tiene titular, cuatro parrafos y una fotografia. El modelo no era el
problema.

## Causa

Reproducido con `scripts/probe-screenshot.mjs` contra el mismo modelo y el mismo
esquema. El modelo **si lee todo**: devuelve el titular completo, los cuatro
parrafos literales, `readable: true`, `people: ["Quesada Arias"]` y una escena
utilizable.

El problema es el presupuesto de tokens:

```
usage: completion_tokens 2314, de los cuales reasoning_tokens 1920
```

`gpt-5-mini` es un modelo de razonamiento: consume el presupuesto pensando antes
de emitir el JSON. Con `maxTokens: 4000` la respuesta se corta a media cadena —
en la sonda el JSON termina sin cerrar, justo dentro de `scene`. Entonces:

1. `JSON.parse` falla sobre el JSON truncado.
2. `parseBrief` devuelve `{}` por su `catch`.
3. `briefIsUsable({})` es false porque `facts` esta vacio.
4. Los dos intentos sobre la misma imagen fallan igual, y como el `{}` no trae
   `problem`, `lastProblem` queda vacio y `ingestUploads` devuelve `undefined`.
5. `ingestSource` cae en su mensaje genérico: "No se pudo leer texto noticioso".

El fallo era silencioso por diseño equivocado: un `catch {}` que convierte una
respuesta truncada en "no habia nada legible".

## Confirmacion en la referencia de modelos

La guia de modelos internos lo dice explicitamente para la familia GPT-5:

> **GPT:** Use `max_completion_tokens` to cap visible output while leaving
> reasoning unconstrained.

`server/_core/llm.ts` traduce nuestro `maxTokens` a `max_tokens`, que en GPT-5
**incluye** los tokens de razonamiento. Por eso 4000 no alcanzaba: 1920 se iban
en pensar y el JSON se cortaba. La otra mitad del remedio es bajar el esfuerzo
de razonamiento con `reasoning: { effort: "low" }`, ya que transcribir un
pantallazo no requiere deliberacion profunda.

## Correcciones

1. **Presupuesto suficiente.** Subir `maxTokens` para la lectura de imagen y
   video, que es donde el razonamiento se dispara.
2. **No perder una respuesta truncada.** `parseBrief` debe intentar recuperar
   los campos de un JSON incompleto en lugar de devolver `{}`.
3. **Distinguir los dos fracasos.** "No pude leer la imagen" y "la respuesta se
   corto" son problemas distintos y el editor merece saber cual ocurrio.
4. **Segundo intento util.** Si la primera pasada se trunca, la segunda debe
   pedir una respuesta mas corta, no repetir la misma peticion.
Verificado en el codigo: `invokeLLM` hace `payload.max_tokens = maxTokens` y no
conoce `max_completion_tokens`. Si acepta `reasoning`, que se reenvia tal cual,
asi que el esfuerzo bajo si es aplicable sin tocar el nucleo.
## Correccion del diagnostico tras medir cuatro veces

La primera sonda mostro el JSON cortado, pero al repetir con varios
presupuestos **las cuatro configuraciones devolvieron JSON completo**:

```
A max_tokens=4000  reasoning=1984 completion=2449 parseOK=true facts=1082  33s
B max_tokens=12000 reasoning=1408 completion=1812 parseOK=true facts=1011  22s
C max_tokens=12000 effort=low  reasoning=1728 completion=2128 parseOK=true 27s
D max_tokens=6000  effort=minimal reasoning=2048 completion=2452 parseOK=true 32s
```

Conclusiones que cambian el arreglo:

1. El razonamiento consume 1400-2050 tokens y **varia entre corridas**. Con
   `max_tokens: 4000` el margen para el JSON es de apenas ~1500-2600 tokens: a
   veces alcanza y a veces no. Eso explica que el editor viera el fallo de forma
   intermitente y que mi primera sonda lo capturara y la segunda no.
2. `effort: "minimal"` **no reduce** el razonamiento (2048 tokens, el mas alto de
   los cuatro). No sirve como remedio.
3. Subir el presupuesto es el arreglo real: elimina el margen estrecho sin
   cambiar la calidad de la lectura.
4. La lectura tarda 22-33 segundos por pasada. Dos pasadas secuenciales mas la
   redaccion se acercan al limite de 180s de produccion: el segundo intento debe
   ejecutarse solo cuando el primero fallo de verdad.
## LA CAUSA REAL (sonda de extremo a extremo)

Con el flujo completo, `ingestSource` rechaza la captura en **2153 ms**. Ese
tiempo es la prueba: una lectura de imagen tarda 22-33 segundos. En 2 segundos
**el modelo nunca vio la imagen**; las dos pasadas fallaron de inmediato.

El motivo es la URL. `storagePut` devuelve una ruta **relativa** servida por el
propio sitio:

```
/manus-storage/probe/maestra-1785892078939_6810b268.png
```

Esa ruta se le pasa tal cual a `image_url.url`. El proveedor del modelo no puede
resolver una ruta sin host, asi que la llamada revienta, el `catch` de
`ingestUploads` la registra y el bucle sigue. Al terminar sin `lastProblem`,
`ingestSource` emite el mensaje genérico "No se pudo leer texto noticioso en el
material subido" — que culpa al pantallazo cuando el pantallazo estaba perfecto.

El truncamiento de tokens que investigue antes es real pero **secundario**: nunca
llego a ocurrir en produccion porque la lectura fallaba antes de empezar. El
presupuesto ampliado se queda como proteccion, y el arreglo central es entregarle
al modelo bytes que si pueda leer.

Arreglo: convertir el material subido a **data URL** (base64) antes de la
lectura, igual que hizo mi primera sonda, que si funciono. Asi no se depende de
que el almacenamiento sea publico ni de que el sitio este accesible desde fuera.
### Confirmacion directa

Le pedi al modelo el titular de la misma imagen con las tres formas de URL:

```
relativa   (/manus-storage/...): OK 1057ms -> contenido vacio (undefined)
presignada (storageGet)        : OK 1049ms -> contenido vacio (undefined)  [devuelve la MISMA ruta relativa]
data URL   (base64 inline)     : OK 4637ms -> "Maestra fue detenida por mantener relacion sentimental con estudiante."
```

Queda demostrado: con ruta relativa la llamada responde 200 pero **sin contenido**,
porque el proveedor no pudo descargar la imagen. Con data URL lee el titular
exacto. Ademas `storageGet` en este proyecto no entrega URL absoluta, asi que la
data URL es el unico camino viable.

Detalle a cuidar: un contenido vacio no lanza excepcion, de modo que el codigo
debe tratar "respuesta sin contenido" como fallo explicito y no como material
ilegible.
### La solucion elegida: URL firmada absoluta

`storageGetSignedUrl(key)` si devuelve una URL absoluta de CloudFront:

```
https://d36hbw14aib5lz.cloudfront.net/.../probe/m3-...png?Expires=...
firmada -> 5413ms | "Maestra fue detenida por mantener relacion sentimental con estudiante."
```

Se prefiere sobre la data URL porque no infla la peticion con el base64 completo
(la captura pesa varios MB) y porque el video de la fuente no cabria inline.
Plan: resolver la clave a URL firmada antes de cada lectura, con la data URL como
respaldo para imagenes si la firma falla.
## Resultado verificado

Misma sonda, mismo pantallazo, tras el arreglo:

```
--- ingestSource (23598ms) ---   <- ahora si tarda lo que tarda una lectura real
problem:  (ninguno)
headline: "Maestra fue detenida por mantener relacion sentimental con estudiante."
people:   ["Quesada Arias"]
facts:    1080 caracteres transcritos del pantallazo
scene:    "Fotografia en interior... chaleco oscuro con la leyenda POLICIA OIJ..."

--- writeManualDraft (34961ms) ---
title: "Maestra detenida en Cartago por presunto delito de relaciones sexuales con menor de 12 anos"
```

Los 2 s del rechazo pasaron a 23 s: la señal de que el modelo ahora si recibe la
imagen. Titulo, bajada, cuerpo, seccion y escena salen del pantallazo, sin enlace.

### Cambios aplicados

1. `server/mediaUrl.ts` (nuevo): `resolveModelMediaUrl()` firma las rutas de
   almacenamiento y deja pasar las URLs absolutas o data URLs.
2. `sourceIngest.ts`: las tres lecturas resuelven la URL antes de llamar al
   modelo y fallan con mensaje propio si no se puede preparar el material.
3. `assertModelAnswered()`: una respuesta sin contenido lanza error en vez de
   hacerse pasar por "material ilegible".
4. `screenshotDetector.ts`: misma correccion de URL; sin ella toda portada caia
   en "no se pudo revisar automaticamente".
5. `parseBrief` rescata JSON truncado y el presupuesto de tokens subio, como
   proteccion secundaria.
### El detector tambien estaba ciego

Antes de este arreglo, **ninguna** portada se revisaba de verdad: la lectura
devolvia vacio y el `catch` respondia "no se pudo revisar la imagen
automaticamente". Es decir, la promesa de bloquear pantallazos no se estaba
cumpliendo en produccion. Comprobado ya corregido, subiendo la misma captura como
portada y con nombre inocente (`foto-oij.png`) para forzar la via visual:

```
captura como portada -> 7590ms
isScreenshot: true, confidence: 92, via: "vision"
razon: enlace "Ver menos", bloque denso de texto, imagen incrustada, diseño de feed
```

Rechazada por los pixeles, no por el nombre.
