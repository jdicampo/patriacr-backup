# Facebook repite las mismas notas

Reportado por el dueño: "estas publicando lo mismo una y otra vez en facebook".

## Lo que muestra socialPosts

Solo tres articulos rotando desde las 19:24 hasta las 22:13, cada ~10 minutos:

    22:13  art=3570002  pending
    22:09  art=3600001  pending
    21:54  art=3570002  failed
    21:44  art=3600001  failed
    21:36  art=3570002  failed
    21:23  art=3600001  failed
    21:13  art=3570002  failed
    21:07  art=3570001  failed   <- este es el post que SI salio
    21:01  art=3600001  failed
    20:53  art=3570002  failed
    ... (mismo ciclo hacia atras hasta 19:24)

## Dos hechos que no cuadran

1. Casi todo esta en `failed`, pero el dueño VE las publicaciones en Facebook. O
   sea: el post se crea en Facebook y despues algo falla, y al quedar `failed` la
   nota vuelve a la piscina de candidatas. El siguiente tick la reintenta y publica
   de nuevo. Eso es exactamente el sintoma reportado.
2. `remotePostId` esta vacio en TODAS menos la de 21:07. Si el post se creo pero el
   id no se guardo, el sistema no tiene forma de saber que ya publico.

## Hipotesis principal

El fallo ocurre DESPUES de crear el post: probablemente al publicar el comentario
con el enlace, o al guardar el registro. La excepcion revierte el estado a `failed`
sin conservar el `remotePostId`, y la puerta de separacion no protege porque
`getLastPostedAt` solo mira filas `posted`.

## Causa raiz CONFIRMADA

El error guardado es "Publicación interrumpida; se reintentará", que NO viene de
Meta: lo escribe `reapStalePending` (socialDb.ts:400). El ciclo es:

1. `publishArticleToNetwork` crea la fila en `pending` y llama a Facebook.
2. Facebook CREA el post. Pero el proceso muere antes de `updateSocialPost`
   (el tick corre en serverless y la ruta hace inspectPublishableImage +
   generateCaption + fetchImageBytes + 2 llamadas a Meta).
3. La fila queda en `pending` sin `remotePostId`.
4. El siguiente tick llama `reapStalePending`, que la pasa a `failed`.
5. `getClaimedArticleIds` EXCLUYE `failed`, asi que el articulo vuelve a la
   piscina de candidatas.
6. Se publica otra vez. Y otra. Cada 10 minutos.

Ademas la puerta de separacion no frena nada porque `getLastPostedAt` solo mira
filas `posted`, y casi ninguna llega a ese estado.

## Correcciones a aplicar

1. Guardar el `remotePostId` INMEDIATAMENTE al recibirlo de Meta, antes de
   intentar el comentario. Es el cambio que corta el problema de raiz.
2. Un fallo al comentar no debe volver toda la operacion `failed`: el post ya
   existe.
3. `failed` con intentos previos debe contar como reclamado, para que un articulo
   no vuelva a la piscina eternamente.
4. La puerta de separacion debe mirar cualquier intento con `postedAt`, no solo
   `posted`.
5. Unicidad en base por (articleId, network) para que un duplicado sea imposible
   aunque la logica falle.
## Magnitud real (consulta de duplicados)

Filas por (articulo, red) con mas de un intento, todas en facebook:

    art=3300003  15 filas   conPost=0
    art=2850002  13 filas   conPost=0
    art=2850001  12 filas   conPost=0
    art=3300002  12 filas   conPost=0
    art=3570002  11 filas   conPost=0
    art=3570001   7 filas   conPost=0
    art=3420001   5 filas
    art=3600001   5 filas
    art=2940001   5 filas
    ...

`conPost=0` en TODAS: ninguna guardo el remotePostId. Confirma que el proceso
moria siempre antes del update, no de forma esporadica. El fallo es sistematico,
lo que explica que el dueño vea "lo mismo una y otra vez".

Nota: no se puede imponer un UNIQUE(articleId, network) sobre la tabla tal como
esta, porque ya contiene esos duplicados historicos. Primero hay que consolidar.
## Verificacion contra la Pagina real (Graph API)

Solo hay 6 posts publicados, SIN repeticiones:

    21:36  Le contamos: avanzan movimientos de tierras en la punta sur...
    21:07  Conozca la situacion: mas de 200 estudiantes del Colegio Oma...
    07:07  Comerciantes reportan que Miranda prometio revisar un reglam...
    06:53  Pueblo Soberano presento una iniciativa para limitar los con...
    06:34  Imagenes muestran un dron persiguiendo a un vendedor ucrania...
    05:20  En ventanilla, el dolar se compra en torno a ¢445...

Asi que la lectura correcta es OTRA: el post casi nunca se creaba. Los 15, 13, 12
intentos por articulo fallaban ANTES de llegar a Meta (por eso conPost=0 y por eso
solo 6 posts existen). El sintoma que ve el dueño no es el mismo post repetido en
la Pagina, sino que el sistema **insiste con las mismas 3 o 4 notas** y no avanza a
las demas: cada tick reintenta las mismas y casi siempre falla.

Eso conecta directamente con el segundo reporte: "desde ayer solo como 4 notas se
han publicado, necesito publicar de todos los tipos de notas".

Falta averiguar POR QUE falla antes de llegar a Meta. Candidatos: fetchImageBytes
(imagen no accesible), inspectPublishableImage (rechazo por captura), o timeout.
## Por que solo salen 3 o 4 notas: el ORDEN

Diagnostico contra la base real:

    reclamados: 2
    ventana 2d : 101 elegibles, 100 LIBRES
    secciones libres: politica 11, tecnologia 19, internacionales 19,
                      sucesos 14, negocios 12, deportes 8, nacionales 11,
                      entretenimiento 6

Hay 100 notas disponibles de 8 secciones. El problema no es escasez.

`listDailyCandidates` ordena por `desc(rating), desc(publishedAt)` y el tick toma
SIEMPRE la primera. Como el rating es 4 o 5 y hay decenas empatadas, la primera es
casi siempre la misma nota. Si su publicacion falla (y no queda `remotePostId`,
asi que el articulo se libera), el siguiente tick vuelve a escoger exactamente esa
misma nota. Ahi esta el bucle: no avanza nunca.

Ademas el orden por rating concentra todo en las secciones con notas de rating 5,
de ahi que el dueño pida "publicar de todos los tipos de notas".

Las dos pruebas de imagen y la descarga funcionan bien (200, ~2.5 MB), asi que el
fallo previo estaba en otra parte de la cadena y ya quedo blindado con el registro
inmediato del post.

## Correccion para la seleccion

- Repartir por seccion: rotar entre secciones en vez de ordenar solo por rating.
- Preferir lo mas reciente dentro de cada seccion.
- Nunca reintentar en el mismo tick la nota que acaba de fallar.
## LA CAUSA REAL, por fin (tick ejecutado a las 22:36)

El tick reporto `estado=posted post=1626707244243538_1587325103185886`. El post SI
se creo en la Pagina. Pero la fila en la base quedo asi:

    2910001 | art=3600001 | politica | pending | post=(vacio) | -

Es decir: `onPostCreated` NO escribio nada. La publicacion funciona, el registro
no. Y sin `remotePostId` la fila se marca `failed` a los 15 minutos y el articulo
vuelve a la piscina -> ese es el bucle de los 15 intentos.

Sospecha: `rowId` es null cuando se llama `recordPost`, o `claimSocialPost`
devuelve null porque `insertId` no viene como number con esta version de driver.
Los ids son gigantes (2910001, 3600001) porque TiDB reparte en bloques, y ahi cabe
un desbordamiento o un string.

Verificar: que devuelve `claimSocialPost` exactamente.
## CAUSA RAIZ CONFIRMADA

`db.insert(...)` con mysql2 devuelve un ARREGLO `[ResultSetHeader, null]`, no el
header suelto:

    JSON: [{"affectedRows":1,"insertId":2910002,...}, null]
    result.insertId      = undefined   <-- lo que leia claimSocialPost
    result[0].insertId   = 2910002     <-- donde esta de verdad

Por eso `claimSocialPost` SIEMPRE devolvia null, `rowId` siempre era null y toda
escritura posterior (`if (rowId)`) se saltaba en silencio. La fila nacia `pending`
y ahi se quedaba; a los 15 minutos el reaper la pasaba a `failed` y el articulo
volvia a la piscina.

Esto explica TODO de una sola vez:
- por que ninguna fila tenia remotePostId (conPost=0 en las 15 filas)
- por que el mismo articulo se reintentaba una y otra vez
- por que solo 4 notas salieron en un dia
- por que la Pagina si tenia posts pero la base no los conocia

Nota: la sonda dejo una fila `skipped` art=3600001 id=2910002, hay que borrarla.
## Estado tras la correccion

El tick ya respeta la separacion correctamente ("Faltan 30 minutos"), lo que
confirma que `getLastPostedAt` ahora SI ve la publicacion anterior — antes no la
veia porque la fila nunca llegaba a `posted`.

Ojo: son 30 minutos, no 15, porque el sistema esta en fase `backlog`
(SOCIAL_BACKLOG_GAP_MINUTES = 30). Al terminar el backlog pasa a los 15 pedidos.
Verificar cuantas van del backlog (SOCIAL_BACKLOG_MAX = 10).

Reconciliadas a mano las dos filas de los posts que si salieron:
  2910001 politica  -> 1626707244243538_1587325103185886
  2940002 nacionales -> 1626707244243538_1587326119852451
Y el reparto por seccion ya se nota: politica, luego nacionales.
