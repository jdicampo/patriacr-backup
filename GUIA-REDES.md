# Guía de redes sociales de PatriaCR

Este documento describe el estado del reparto automático a Facebook e Instagram, y
los dos pasos que solo usted puede completar dentro de Meta.

## Estado actual

| Pieza | Estado |
| --- | --- |
| Página de Facebook (Patria CR) | Conectada y verificada con una publicación real |
| Token de la Página | **CADUCADO** el 4 de agosto de 2026 a las 23:00 (Pacífico). Hay que generar el permanente (Paso 1) |
| Instagram (@patriacr) | Sin vincular; el reparto a esa red está apagado |
| Reparto automático | Encendido. Publicará en cuanto el token esté vigente |
| Tarea programada | Activa, revisa cada 10 minutos |
| Aviso de vencimiento | Automático: alerta en el panel y notificación al dueño desde 5 días antes |

El interruptor general está en el panel, en **Redes sociales → Reparto automático**.
Hoy está encendido, pero ninguna publicación saldrá mientras el token esté caducado:
cada intento queda anotado en la bitácora con el motivo.

## Aviso de vencimiento del token

El sistema consulta la fecha de caducidad del token en cada revisión de la tarea
programada. Con esa fecha hace dos cosas:

- **En el panel:** la tarjeta *Conexión con Meta* muestra cuántos días faltan. A
  partir de los 5 días la tarjeta pasa a amarillo, y en rojo si ya caducó.
- **Por notificación:** desde 5 días antes le llega un aviso, y se repite una vez
  al día conforme baja la cuenta, nunca más de un mensaje diario.

Si el token es permanente, la tarjeta lo indica y no vuelve a molestarle.

## Cómo funciona una vez encendido

Al encenderlo, el sitio primero completa un historial de **10 notas fuertes**, una
cada 30 minutos, para que la Página no se vea recién nacida. Terminado ese
historial entra en operación diaria: hasta 18 publicaciones por día (ajustable
entre 10 y 20), nunca a menos de 20 minutos una de otra, y solo con notas de
calificación 4 o 5.

Cada publicación lleva la imagen de la nota, un texto gancho de dos o tres líneas
que no revela el desenlace, las etiquetas de la sección, y el enlace a la nota
**en el primer comentario**. El enlace va en el comentario porque Facebook reduce
el alcance de las publicaciones que llevan enlaces en el texto.

Antes de enviar cualquier imagen, el sistema la revisa para descartar capturas de
pantalla de otros medios. Si la imagen parece una captura, la nota se salta y
queda anotada en la bitácora con el motivo.

## Paso 1: token permanente de la Página

El token que se guardó era de **corta duración**: venció a las 23:00 del 4 de
agosto. El canje por uno de larga duración se intentó en su momento pero falló con
"Error validating client secret", porque la clave secreta enviada pertenecía a la
app `1967077070623502` mientras que el token venía de la app `2017002815872008`.
El `client_id` y el `client_secret` **deben ser de la misma app** que emitió el
token de usuario. Ese es el único detalle que hay que corregir.

### Datos de la app que corresponde

| Dato | Valor |
| --- | --- |
| Identificador de la app (`client_id`) | `2017002815872008` |
| Identificador de la Página | `1626707244243538` |

### Los tres movimientos

**1. Token de usuario nuevo.** No se puede reutilizar el token vencido: la
documentación de Meta lo dice expresamente ("You can not use an expired token to
request a long-lived token"). Entre a
<https://developers.facebook.com/tools/explorer>, seleccione en el desplegable la
app **2017002815872008**, conceda los permisos `pages_show_list`,
`pages_manage_posts`, `pages_manage_engagement`, `pages_read_engagement` e
`instagram_basic`, y pulse **Generar token de acceso**.

**2. Clave secreta de esa misma app.** En
<https://developers.facebook.com/apps>, abra la app `2017002815872008` (no la
otra) y en **Configuración → Básica** pulse *Mostrar* junto a **Clave secreta de
la app**.

**3. Páseme ambos valores por el chat** (el token de usuario y la clave secreta) y
yo hago el canje del lado del servidor, que es como Meta recomienda hacerlo para
no exponer la clave. El canje son dos llamadas:

```
GET https://graph.facebook.com/v21.0/oauth/access_token
    ?grant_type=fb_exchange_token
    &client_id=2017002815872008
    &client_secret=SU_CLAVE_SECRETA
    &fb_exchange_token=SU_TOKEN_DE_USUARIO

GET https://graph.facebook.com/v21.0/me/accounts
    ?access_token=EL_TOKEN_DE_USUARIO_LARGO
```

La primera devuelve un token de usuario de unos 60 días; la segunda devuelve, en
la fila de **Patria CR**, el token de Página definitivo. Según la documentación,
los tokens de Página de larga duración **no tienen fecha de caducidad**: solo se
invalidan si cambia su contraseña de Facebook, revoca permisos, pierde el rol en
la Página o la app se da de baja.

Si prefiere no compartir la clave secreta, puede hacer usted mismo las dos
llamadas pegándolas en el navegador (una sola línea, sin los saltos) y pasarme
únicamente el token final. El resultado es idéntico.

Este paso es urgente: mientras no se complete, Facebook no publica nada.

## Paso 2: vincular Instagram

Instagram solo acepta publicaciones por API desde una cuenta **profesional**
vinculada a la Página de Facebook. Si @patriacr aún no existe o no está vinculada:

1. Cree la cuenta @patriacr en Instagram y conviértala en cuenta de empresa
   (**Configuración → Tipo de cuenta → Cambiar a cuenta profesional**).
2. En Facebook, entre a la Página Patria CR, vaya a **Configuración de la Página →
   Cuentas vinculadas → Instagram** y vincúlela.
3. Avíseme y yo consulto el identificador con el token de la Página, lo guardo
   como `META_IG_ID` y enciendo el interruptor de Instagram en el panel.

Mientras eso no exista, Facebook opera con normalidad y el interruptor de
Instagram permanece apagado.

## Cuando algo falle

La bitácora del panel muestra cada intento con su estado y, si falló, el motivo en
español. Los mensajes de Meta más comunes ya vienen traducidos: token caducado,
permiso faltante, tope de 24 horas alcanzado, o límite de llamadas superado.
