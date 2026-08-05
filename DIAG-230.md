# Nota 230: el pie de foto se convirtio en la nota

Estado en base: `pending` (en revision, NO publicada), seccion tecnologia,
fuente forbes.com, cuerpo de solo 603 caracteres.

## Que salio mal

Titular: "Imagen: componentes de Nvidia en una feria tecnologica (contexto)".
Cuerpo: la descripcion de una fotografia de agencia, con credito incluido
"(Foto de Thomas SAMSON / AFP via Getty Images)".

O sea: el extractor no tomo el articulo de Forbes, tomo el **pie de foto** de la
imagen que acompaña ese articulo, y el redactor lo trato como si fuera la nota.
De ahi que sea diminuta: el material de partida eran dos oraciones de caption.

## Prueba de que es asi

- `sourceUrl` = forbes.com/sites/jonmarkman/2026/08/05/nvidia-open-sourced-cufile...
  El tema real es que Nvidia libero cuFile como codigo abierto.
- La `description` SI habla del tema real (Micron, 230 millones de lecturas por
  segundo, H100, SSD Gen6), asi que el material completo si existia en algun paso.
- El `body` en cambio es puro caption de AFP/Getty.

## Causa verificada (reproducida contra forbes.com)

No era muro de pago. La extraccion "funciono": 17.829 caracteres crudos, 8.337
tras limpiar. El problema es QUE texto quedo. El material entregado al redactor
empieza asi:

    Sign Up For Newsletters Games Share a News Tip
    7 New Rules For Success In The First Year Of Your Career
    2026 Forbes World's Most Influential CMOs List
    Humanity At The Heart Of Work: ... | Paid Program
    How Midsize Companies Get Trapped Between AI Promise And AI Reality | Paid Program
    ...

O sea: el menu de navegacion y el carrusel de contenido patrocinado de Forbes.
Son lineas largas (pasan el piso de 40 caracteres), estan en ingles (los patrones
de ruido son en español) y no forman el patron de "carril de notas relacionadas"
porque estan al PRINCIPIO, no al final. `dropRelatedRail` solo mira la cola.

CORRECCION IMPORTANTE: el articulo SI se extrajo completo. Las 42 lineas del
material son:

    [0]-[20]  menu + carrusel de contenido patrocinado (21 lineas de basura)
    [21]      el titular real
    [22]-[25] boilerplate de autor y fecha
    [26]      resumen del articulo
    [27]      PIE DE FOTO (AFP/Getty)  <-- lo que se volvio la nota
    [28]-[41] EL ARTICULO REAL, 14 parrafos de prosa periodistica

El redactor tenia el articulo entero disponible y escogio la linea [27]. Con 21
lineas de titulares promocionales antes, el material parece un indice de portada
y no una nota; el modelo perdio el hilo y agarro la unica linea que "describia
algo" concreto cerca del inicio.

## Tres defectos que se suman

1. Los patrones de ruido son solo en español: `NOISE_PATTERNS` no reconoce
   "Sign Up For Newsletters", "Paid Program", "Share a News Tip", etc.
2. `dropRelatedRail` limpia el final pero nunca el ENCABEZADO: un carril de
   titulares al principio pasa intacto.
3. No hay guarda de largo minimo ni de coherencia: una nota de 603 caracteres
   escrita sobre un caption se guarda igual.
4. Los pies de foto con credito de agencia no se descartan, asi que quedan
   mezclados con la prosa del articulo.

## Pendiente

- Descartar captions de agencia del material extraido.
- Rechazar material demasiado corto en vez de redactar sobre el.
- Que el titular nunca empiece con "Imagen:".
- Reescribir o descartar la 230 (esta en revision, no llego al publico).
