# MCPConnexions en PatriaCR

PatriaCR incorpora una conexión MCP sencilla para usar OpenAI, Claude y DeepSeek con las mismas funciones editoriales. La conexión se ejecuta en el servidor y no expone las claves al navegador.

## Funciones disponibles

El servidor MCP expone tres herramientas:

| Herramienta | Resultado | Proveedores |
|---|---|---|
| `improve_note` | Mejora título, descripción y cuerpo sin inventar hechos. | OpenAI, Claude y DeepSeek |
| `create_social_post` | Genera el texto para Facebook e Instagram. | OpenAI, Claude y DeepSeek |
| `generate_image` | Solicita una portada editorial en JPEG. | OpenAI |

La función de imagen requiere OpenAI porque esta conexión usa la API de imágenes de OpenAI. Claude y DeepSeek pueden recibir texto e imágenes como entrada en algunos modelos, pero no generan la portada mediante esta implementación.

Las respuestas de mejora no se guardan automáticamente. El editor las coloca en los campos de la nota para que una persona las revise y presione **Guardar**. La imagen tampoco se publica automáticamente.

## Archivo y comando

El servidor MCP está en:

```text
server/MCPConnexions.ts
```

Para iniciarlo manualmente:

```bash
pnpm mcp
```

El protocolo usa `stdio` y JSON-RPC. No abre un puerto público.

El catálogo compartido de modelos está en:

```text
shared/mcpModels.ts
```

Las pruebas están en:

```text
server/MCPConnexions.test.ts
```

## Obtener la clave de OpenAI

1. Abra [API Keys de OpenAI](https://platform.openai.com/api-keys).
2. Inicie sesión en la cuenta de OpenAI que pagará el consumo.
3. Seleccione **Create new secret key**.
4. Asigne un nombre reconocible, por ejemplo `PatriaCR-MCP`.
5. Copie la clave inmediatamente. OpenAI normalmente no vuelve a mostrar el valor completo.
6. Revise [Billing](https://platform.openai.com/settings/organization/billing/overview) y los límites de uso de la organización.

Variable utilizada por PatriaCR:

```text
OPENAI_API_KEY
```

Modelos que aparecen en el selector:

- Bajo: `gpt-5.4-mini`.
- Medio: `gpt-5.4`.
- Alto: `gpt-5.5`.
- Imagen: `gpt-image-2`, con calidad media para controlar el costo. El botón de imagen usa este modelo dedicado, independientemente del modelo de texto seleccionado.

La generación de imágenes puede requerir verificación de la organización y facturación habilitada. Los modelos disponibles pueden cambiar; el selector se debe mantener alineado con la respuesta de `GET https://api.openai.com/v1/models`.

## Obtener la clave de Claude

1. Abra [API Keys de Claude](https://console.anthropic.com/settings/keys).
2. Inicie sesión o cree una cuenta de Anthropic.
3. Seleccione el espacio de trabajo correcto.
4. Cree una nueva clave desde **Create Key**.
5. Copie el valor y guárdelo en un gestor de contraseñas. No se muestra completo otra vez.
6. Verifique que el espacio de trabajo tenga créditos o facturación activa.

Variable utilizada por PatriaCR:

```text
ANTHROPIC_API_KEY
```

Modelos del selector:

- Bajo: `claude-haiku-5-5`.
- Medio: `claude-sonnet-5-5`.
- Alto: `claude-opus-5-5`.

Anthropic puede cambiar alias, precios o disponibilidad. Si un modelo deja de estar disponible, se debe reemplazar en `shared/mcpModels.ts`.

## Obtener la clave de DeepSeek

1. Abra [DeepSeek Platform](https://platform.deepseek.com/).
2. Regístrese o inicie sesión.
3. Abra [API Keys](https://platform.deepseek.com/api_keys).
4. Seleccione la opción para crear una clave nueva.
5. Copie la clave y guárdela de inmediato.
6. Revise el saldo y los límites de la cuenta antes de usar automatizaciones.

Variable utilizada por PatriaCR:

```text
DEEPSEEK_API_KEY
```

Modelos del selector:

- Bajo: `deepseek-flash`.
- Alto: `deepseek-v4-pro`.

DeepSeek indica que los nombres antiguos como `deepseek-chat` y `deepseek-reasoner` pueden estar retirados o ser alias heredados. La implementación usa los nombres vigentes publicados en su documentación.

## Configurar las claves de forma segura

Nunca coloque las claves en:

- Archivos `.tsx`, `.ts` o `.json` del cliente.
- El repositorio de GitHub.
- Mensajes públicos.
- Capturas de pantalla.
- El archivo `.env` enviado por correo o chat.

En el entorno del servidor deben existir estas variables:

```text
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
DEEPSEEK_API_KEY=...
```

El código solo lee los nombres de las variables. Los valores deben configurarse como secretos del entorno del proyecto. Si una clave aparece accidentalmente en GitHub, debe revocarse y reemplazarse desde el proveedor.

## Usar las funciones en el editor

En el dashboard, abra una nota en **Noticias → Editar**. El panel **Asistencia editorial por MCP** permite seleccionar:

1. Nivel de costo: bajo, medio o alto.
2. Modelo disponible para ese nivel.
3. Acción que se desea ejecutar.

### Mejorar nota

Pulse **Mejorar nota**. El resultado reemplaza localmente:

- Título.
- Descripción o entradilla.
- Cuerpo.

La pantalla muestra también el resultado del cotejo cuando el proveedor lo devuelve. Revise todos los campos antes de guardar.

### Generar post

Pulse **Generar post**. El texto se coloca en el campo **Post para redes sociales**. El post incluye la frase:

```text
Ver la nota en el siguiente link:
```

El enlace se agrega después mediante el flujo de publicación. Esta acción no publica directamente en Facebook ni Instagram.

### Solicitar imagen

Seleccione un modelo de OpenAI y pulse **Solicitar imagen por MCP**. La imagen se coloca en el campo de portada para revisión. Claude y DeepSeek aparecen para las funciones de texto, pero el botón de imagen se desactiva cuando se selecciona uno de ellos.

Antes de solicitarla, puede escribir instrucciones adicionales en **Instrucciones adicionales para la imagen**. El servidor las combina con el prompt base construido a partir del título y la descripción, con un límite de 2.000 caracteres. Las reglas de relevancia, seguridad y ausencia de texto incrustado se mantienen activas.

La imagen solo queda asociada a la nota después de revisar y guardar. No se genera ninguna imagen en segundo plano.

## Niveles de costo

Los niveles son una guía editorial del selector, no una garantía de precio. Los proveedores pueden cambiar precios y modelos.

| Nivel | Uso recomendado |
|---|---|
| Bajo | Posts, ajustes de claridad y notas sencillas. |
| Medio | Mejoras completas de notas con contexto más largo. |
| Alto | Revisiones complejas o textos que requieren mayor capacidad de razonamiento. |

Para controlar el gasto, use **Bajo** para el primer borrador y reserve **Alto** para los casos que realmente lo necesiten.

## Registro de solicitudes y costo

Cada llamada desde el dashboard se registra en el servidor en:

```text
.manus-logs/mcp-requests.jsonl
```

Para lectura humana también se genera:

```text
.manus-logs/mcp-requests.log
```

El archivo `.log` usa una línea por solicitud y separa los campos con `|`, por lo que puede abrirse directamente como texto.

El archivo usa una línea JSON por solicitud e incluye fecha, acción, ID y título de la noticia, proveedor, modelo, estado (`success` o `error`), duración, tokens reportados y `costUsd`. No guarda claves API ni el cuerpo completo de la nota. Los errores se limitan y se limpian antes de escribirse.

El costo solo se calcula cuando el proveedor devuelve tokens de uso y existe una tarifa configurada para ese modelo mediante el secreto de entorno `MCP_MODEL_PRICING_JSON`. La estructura esperada es:

```json
{
  "deepseek:deepseek-flash": {
    "inputPerMillion": 0,
    "outputPerMillion": 0,
    "perRequest": 0
  }
}
```

Las tarifas son dólares por millón de tokens; `perRequest` es un cargo fijo opcional en dólares. No se deben colocar valores inventados: use las tarifas vigentes publicadas por cada proveedor. Si no existe la tarifa o no se reciben tokens, el registro usa `costUsd: null` y explica la razón en `costStatus`.

Se puede cambiar la ubicación del archivo con `MCP_LOG_PATH`. Los logs son datos operativos del servidor y deben rotarse o eliminarse periódicamente según la política de privacidad del proyecto.

## Integración MCP para un cliente externo

Un cliente MCP puede iniciar el servidor con esta configuración. Ajuste `cwd` a la ruta real del proyecto:

```json
{
  "mcpServers": {
    "patriacr": {
      "command": "pnpm",
      "args": ["mcp"],
      "cwd": "/home/ubuntu/patriacr"
    }
  }
}
```

Las claves deben existir en el entorno del proceso que inicia el servidor. No es necesario incluirlas en el JSON del cliente.

## Comprobación local sin gastar créditos

Para comprobar que MCP responde sin llamar a ningún proveedor:

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | pnpm mcp
```

Para ejecutar las pruebas del proyecto:

```bash
pnpm vitest run server/MCPConnexions.test.ts
pnpm check
```

## Fuentes oficiales

- [OpenAI API Keys](https://platform.openai.com/api-keys)
- [OpenAI API Docs](https://developers.openai.com/api/docs)
- [Anthropic API Keys](https://console.anthropic.com/settings/keys)
- [Claude Models](https://docs.anthropic.com/en/docs/about-claude/models/overview)
- [DeepSeek API Keys](https://platform.deepseek.com/api_keys)
- [DeepSeek API Docs](https://api-docs.deepseek.com/)
- [DeepSeek Models and Pricing](https://api-docs.deepseek.com/quick_start/pricing/)
