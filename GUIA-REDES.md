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

El token guardado hoy funciona, pero los tokens de Página heredan la caducidad del
token de usuario con que se generaron. Cuando caduque, el reparto empezará a
fallar con el mensaje "El token de la Página caducó o fue revocado" en la bitácora.
Para evitarlo hay que canjearlo por uno de larga duración, y ese canje exige la
**clave secreta de la app**, que solo el dueño de la cuenta puede ver.

1. Entre a <https://developers.facebook.com/apps> y abra su app.
2. Vaya a **Configuración → Básica** y copie el **Identificador de la app** y la
   **Clave secreta de la app** (hay que pulsar "Mostrar").
3. Abra <https://developers.facebook.com/tools/explorer>, seleccione su app, pida
   los permisos `pages_manage_posts`, `pages_manage_engagement`, `pages_read_engagement`
   e `instagram_basic`, y genere un token de usuario.
4. Canjéelo por uno de larga duración pegando esta dirección en el navegador, con
   sus propios valores:

   ```
   https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id=SU_APP_ID&client_secret=SU_CLAVE_SECRETA&fb_exchange_token=SU_TOKEN_DE_USUARIO
   ```

5. Con el token largo que devuelve, pida el token de la Página:

   ```
   https://graph.facebook.com/v21.0/me/accounts?access_token=EL_TOKEN_LARGO
   ```

6. Copie el `access_token` de **Patria CR** y páselo por el chat. Yo lo guardo
   como `META_PAGE_TOKEN` y verifico que quede sirviendo.

Este paso ya es urgente: el token anterior caducó, así que Facebook no publicará
nada hasta completarlo. El token que se obtiene por esta vía no caduca mientras la
app y los permisos sigan vigentes.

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
