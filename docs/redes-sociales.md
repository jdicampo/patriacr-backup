# Distribución en redes sociales — estado y datos externos

## Credenciales de Meta (validadas contra la API)

| Dato | Valor |
| --- | --- |
| App de Meta | `PatriaCrAPI`, id `1967077070623502` |
| Página de Facebook | `Patria CR`, id `1626707244243538` |
| Tareas del token de Página | `MODERATE MESSAGING ANALYZE ADVERTISE CREATE_CONTENT MANAGE` |
| Instagram vinculado | `instagram_business_account: null` (aún no existe) |
| Dominio público | `https://patriacr.com` (verificado 200, sirve este proyecto) |

Permisos concedidos en el token: `pages_show_list`, `pages_read_engagement`,
`pages_read_user_content`, `pages_manage_posts`, `pages_manage_engagement`,
`instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`.

**Pendiente crítico:** el token de Página guardado en `META_PAGE_TOKEN` es de
corta duración. Para operación automática hay que canjearlo por uno permanente,
lo que requiere la clave secreta de la app `1967077070623502`
(panel de la app → Configuración → Básica → Clave secreta).

**Instagram:** la Página pertenece a un portafolio empresarial al que el usuario
no tiene acceso administrativo, así que la vinculación con @patriacr no se puede
completar por ahora. El código ya contempla Instagram: basta con guardar
`META_IG_ID` cuando exista y el sistema empieza a publicar ahí también.

## Publicación de prueba verificada

Nota del dólar (id `2820001`) publicada el 2026-08-05:
`https://www.facebook.com/1586655103252886/posts/1586654929919570`

Confirmado contra la API: imagen subida como bytes, texto completo, y el enlace
`https://patriacr.com/noticia/dolar-ronda-445-459-...` escrito como primer
comentario por la propia Página.

## Reglas de cadencia acordadas con el usuario

- Carga única del historial: las **10** notas más llamativas ya existentes, una
  cada **30 minutos**, para dar a la Página un historial creíble.
- Operación diaria: entre **10 y 20** notas por día, con separación mínima de
  **20 minutos**.
- El enlace va siempre en el **primer comentario**, nunca en el cuerpo.

## Reglas editoriales por fuente

- `digital506.com`: calificación **2**. Queda por debajo del mínimo de 4 que usa
  la cola social, así que no se distribuye en redes.
