# Referencias de la integración editorial de OpenAI

La integración del editor usa la API de Respuestas con salida JSON estructurada para
devolver título, bajada, cuerpo, post de redes y estado de cotejo en una forma que el
servidor puede validar. La documentación oficial de OpenAI indica que el formato se
declara como `text.format` con `type: json_schema` y `strict: true`.

Fuente: https://developers.openai.com/api/docs/guides/structured-outputs

La portada contextual se genera por la API de Imágenes, método `POST
/v1/images/generations`, que puede devolver el resultado como `b64_json`. El modelo
de imágenes requiere que la organización complete la verificación cuando OpenAI lo
solicite; el editor muestra el mensaje de la API en ese caso.

Fuente: https://developers.openai.com/api/docs/guides/image-generation

La clave se comprobó el 12 de agosto de 2026 contra `GET /v1/models`, con el encabezado
`Authorization: Bearer`. Este chequeo no genera texto ni imágenes.

Fuente: https://developers.openai.com/api/reference/resources/models/methods/list/
