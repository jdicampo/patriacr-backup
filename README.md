# PatriaCR

PatriaCR is a Costa Rican news portal with an editorial homepage, thematic sections, an archive, public article pages, and a protected newsroom dashboard. The project combines a React client, an Express server with tRPC, a MySQL/TiDB database managed with Drizzle ORM, and file storage for images and videos.

Live site: [patriacr.com](https://patriacr.com)

Backup repository: [github.com/jdicampo/patriacr-backup](https://github.com/jdicampo/patriacr-backup)

## What the project does

The portal organizes Costa Rican and international news into eight sections:

- Crime and public safety (`sucesos`)
- National news (`nacionales`)
- Sports (`deportes`)
- International news (`internacionales`)
- Technology (`tecnologia`)
- Politics (`politica`)
- Entertainment (`entretenimiento`)
- Business (`negocios`)

The homepage ranks stories using an internal editorial score from 1 to 5 and applies rules for freshness, section coverage, expiration, and availability. The score controls editorial placement and is not shown on the public site.

Each article can contain a title, description or lede, a Markdown body, a cover image, responsive image derivatives, a YouTube or MP4/WEBM video, a related Facebook or Instagram publication, source information, an author, tags, and social copy.

The system separates editorial preparation from publication. Stories from La Nación and CRhoy go through an approval workflow. Restricted editors work only on assigned stories and cannot publish them or change their internal score.

## Main features

### Public site

- Editorial homepage with section blocks and ranked stories.
- Thematic section pages.
- Individual article pages.
- Historical archive.
- Structured data, sitemap, `robots.txt`, and `ads.txt` support for search engines.
- Search-friendly video metadata for YouTube and uploaded MP4/WEBM files.
- Configurable AdSense units and advertising spaces.
- Contact form.
- News and promotions subscription form.
- Meta Pixel and analytics integration on the client.
- A Costa Rican exchange-rate indicator when the configured source provides current data.

### Administrative dashboard

The full dashboard is available only to accounts with the `admin` role. It includes:

- Editorial overview.
- Manual article creation.
- Full article list with filters and search.
- Review queue.
- Article editing for text, images, videos, and related social publications.
- Internal editorial scoring from 1 to 5.
- Approval, rejection, and publication controls.
- Assignment of articles to authorized editorial email addresses.
- Newsroom automation.
- Social publishing management.
- Subscriber and contact-message management.
- Site and editorial-team settings.
- MCP request and estimated-cost logs on the server.

### Restricted editor dashboard

Accounts with the `editor` role can see only articles assigned to their authenticated email address. The server validates ownership from the session; access does not depend on an `articleId` supplied by the client.

A restricted editor can:

- View articles assigned to their email address.
- Create a new article, which is automatically assigned to their account.
- Edit the title, description, body, section, author, tags, and source.
- Upload or replace a cover image.
- Add a YouTube link or upload an MP4/WEBM video.
- Add a related Facebook or Instagram publication.
- Edit and copy social-media text.
- Use MCP tools to improve an article, generate social copy, and explicitly request an image.
- Save the article in `trabajada` status for administrative review.

A restricted editor cannot publish, reject, approve, assign, or score articles.

## MCP editorial assistant

The MCP integration is implemented in `server/MCPConnexions.ts`. It exposes the same editorial tools through OpenAI, Claude, and DeepSeek, while keeping provider keys on the server only.

| Tool | Result | Providers |
|---|---|---|
| `improve_note` | Improves the title, description, and body while preserving verifiable facts. | OpenAI, Claude, and DeepSeek |
| `create_social_post` | Generates copy for Facebook and Instagram. | OpenAI, Claude, and DeepSeek |
| `generate_image` | Generates an editorial JPEG cover image. | OpenAI |

The restricted editor dashboard has three separate MCP actions. Improvements, social copy, and images are first placed in the local form. MCP does not automatically update or publish an article. The editor must review the result and click **Save work**.

The editorial improvement prompt requests:

- Clear Spanish for an average reader.
- Preservation of the original verified facts and level of detail.
- `*text*` for emphasis and `##` at the beginning of subtitle lines.
- Online verification when a source is available.
- Additional context only when it is relevant and verifiable.
- No complete paragraphs in English.
- No invented names, figures, dates, quotations, or consequences.

Images are requested through an explicit button. The editor may add instructions of up to 2,000 characters. The connection uses an OpenAI image model with medium quality to control cost. Claude and DeepSeek do not generate images in this implementation.

### MCP configuration

Required provider keys:

```text
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
DEEPSEEK_API_KEY=...
```

Optional configuration:

```text
MCP_OPENAI_MODEL=gpt-5.4-mini
MCP_ANTHROPIC_MODEL=claude-sonnet-5-5
MCP_DEEPSEEK_MODEL=deepseek-flash
MCP_OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_BASE_URL=https://api.openai.com/v1
ANTHROPIC_BASE_URL=https://api.anthropic.com
DEEPSEEK_BASE_URL=https://api.deepseek.com
MCP_LOG_PATH=/optional/path/mcp-requests.jsonl
MCP_MODEL_PRICING_JSON={}
```

The selectable model catalog is maintained in `shared/mcpModels.ts`. Its low, medium, and high cost levels are operational guidance for choosing models. Provider names, prices, aliases, and availability can change.

Start the MCP server over stdio with:

```bash
pnpm mcp
```

Example MCP client configuration:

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

## MCP request logs

MCP requests are logged on the server, normally in:

```text
.manus-logs/mcp-requests.jsonl
.manus-logs/mcp-requests.log
```

The JSONL file is intended for automated processing. The `.log` file is intended for human reading. Entries include the action, provider, model, article reference, status, duration, reported usage, and estimated cost when available.

Logs must not be committed to the repository. The project excludes them through `.gitignore`. API keys and the complete article body are not written to the log.

## Architecture

### Client

The client lives in `client/src` and uses:

- React 19.
- TypeScript.
- Vite.
- Wouter for routing.
- Tailwind CSS 4.
- Radix UI for accessible controls.
- TanStack React Query through tRPC.
- `lucide-react` for icons.

Main routes:

| Route | Purpose |
|---|---|
| `/` | Homepage |
| `/seccion/:slug` | Thematic section |
| `/noticia/:slug` | Public article |
| `/archivo` | Historical archive |
| `/contacto` | Contact form |
| `/principios-editoriales` | Editorial principles |
| `/dashboard` | Dashboard selected by authenticated role |
| `/dashboard/noticias` | All articles for administrators |
| `/dashboard/noticias/nueva` | Administrative article creation |
| `/dashboard/noticias/:id` | Administrative article editing |
| `/dashboard/mis-notas/:id` | Restricted editing of an assigned article |
| `/dashboard/revision` | Review queue |
| `/dashboard/automatizacion` | Automation settings and runs |
| `/dashboard/redes` | Social distribution |
| `/dashboard/suscriptores` | Subscribers |
| `/dashboard/mensajes` | Contact messages |
| `/dashboard/configuracion` | Settings and editorial team |
| `/crearnoticia` | Source-based article creation flow |

### Server

The server lives in `server` and runs on Express. It provides:

- tRPC under `/api/trpc`.
- Manus OAuth and session authentication.
- Storage proxy routes.
- Sitemap, robots, and `ads.txt` endpoints.
- Protected scheduled-newsroom callbacks.
- Static files in production.

Main routers:

- `server/routers/public.ts`: public queries and forms.
- `server/routers/admin.ts`: administrative procedures.
- `server/routers/editor.ts`: assignment-scoped procedures.
- `server/routers/crearNoticia.ts`: source-based article creation.
- `server/routers/social.ts`: social publishing controls.

### Data and storage

The data definition is in `drizzle/schema.ts`. SQL migrations are stored in `drizzle/`.

The `articles` table includes, among other fields:

- A human-facing consecutive number and a public `slug`.
- Title, description, and body.
- Original image and hero, card, and mobile derivatives.
- Video and related social publication.
- Section, author, tags, and source.
- Internal rating and editorial status.
- Assigned editor email.
- Fact-check status and notes.
- Creation, update, and publication timestamps.

Available editorial statuses are:

```text
pending
semiaprobada
trabajada
published
rejected
```

Image uploads are validated and can generate WebP derivatives. Accepted videos are YouTube links and MP4 or WEBM files, depending on the workflow used.

## Editorial automation

Scheduled callbacks are implemented in `server/scheduled.ts` and use routes under `/api/scheduled/`:

```text
POST /api/scheduled/newsroom
POST /api/scheduled/social
```

The newsroom callback supports morning, midday, and night editions. It divides sections into two batches so each request stays within the server execution limit. An executive round is also available for Politics and National news.

Callbacks accept Heartbeat requests or authenticated administrator requests. Each run is recorded in `automation_runs` with its status, article count, processed sections, and result detail.

Automation follows the editorial configuration stored in the database. Scheduled runs must not force image generation when the image-generation setting is disabled.

## Environment variables

The server loads `dotenv/config` in development. In production, variables must be configured as environment secrets and must never be written into client code or committed to GitHub.

Core variables:

```text
DATABASE_URL=...
JWT_SECRET=...
VITE_APP_ID=...
OAUTH_SERVER_URL=...
OWNER_OPEN_ID=...
BUILT_IN_FORGE_API_URL=...
BUILT_IN_FORGE_API_KEY=...
```

Meta integration:

```text
META_PAGE_ID=...
META_PAGE_TOKEN=...
META_IG_ID=...
META_APP_ID=...
META_APP_SECRET=...
```

MCP integration:

```text
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
DEEPSEEK_API_KEY=...
```

Do not include real values in this README, client code, versioned configuration files, or public messages. If a key is exposed, revoke it and issue a replacement from the provider.

## Local installation

Requirements:

- A Node.js version supported by the project.
- pnpm 10.
- A MySQL or TiDB database reachable through `DATABASE_URL`.
- Authentication, storage, and application secrets configured.
- Third-party keys only when the corresponding feature is needed.

Install the project:

```bash
git clone https://github.com/jdicampo/patriacr-backup.git
cd patriacr
pnpm install
```

Configure environment variables locally. Do not create a file containing secrets inside the repository when the environment's secret manager is available.

In an authorized environment, generate and apply Drizzle migrations with:

```bash
pnpm db:push
```

Start the development server with:

```bash
pnpm dev
```

The server first tries port 3000 and uses the next available port if 3000 is busy.

## Project commands

```bash
pnpm dev       # Start Vite and the Express server in development
pnpm build     # Build the client and bundle the server
pnpm start     # Run the production bundle
pnpm check     # Run the TypeScript check
pnpm test      # Run the full Vitest suite
pnpm format    # Format the project with Prettier
pnpm db:push   # Generate and apply Drizzle migrations
pnpm mcp       # Start the MCP server over stdio
```

Focused tests for sensitive areas:

```bash
pnpm vitest run \
  server/MCPConnexions.test.ts \
  server/openaiEditorial.test.ts \
  server/editorFullWorkspace.test.ts \
  server/editorAccess.test.ts
```

Files ending in `.live.test.ts` require credentials and run only when their activation variables are configured. Do not enable them accidentally in a validation intended to avoid API usage.

## Recommended development workflow

1. Work on an authorized branch or project copy.
2. Read the related files before changing an editorial workflow.
3. Keep permission checks on the server even when the client hides a button.
4. Run `pnpm check` after TypeScript changes.
5. Run focused tests and then the full suite when the change permits it.
6. Run `git diff --check` before creating a commit.
7. Do not commit `.manus-logs/`, `.project-config.json`, `dist/`, `node_modules/`, or secrets.
8. Verify the commit and publication status after pushing it.

## Deployment

The project is managed as a Webdev site with automatic publication configured. A deployment should start from a confirmed commit on `main`. The GitHub backup repository is:

```text
https://github.com/jdicampo/patriacr-backup
```

The current public site is:

```text
https://patriacr.com
```

Before announcing a deployment, verify:

- `pnpm check` passes.
- Affected tests pass.
- `git diff --check` reports no errors.
- The commit is on `main`.
- No secret or ignored artifact was added to the commit.
- Webdev reports the final publication status.

## Important files

| File | Responsibility |
|---|---|
| `client/src/App.tsx` | Client routes |
| `client/src/pages/Home.tsx` | Homepage |
| `client/src/pages/Article.tsx` | Public article |
| `client/src/pages/admin/ArticleEditor.tsx` | Administrative editor |
| `client/src/pages/editor/EditorArticle.tsx` | Restricted editor |
| `client/src/components/admin/AdminShell.tsx` | Dashboard access and navigation |
| `server/routers.ts` | tRPC router composition |
| `server/routers/admin.ts` | Administrative procedures |
| `server/routers/editor.ts` | Assignment-scoped procedures |
| `server/MCPConnexions.ts` | MCP server and provider calls |
| `server/mcpRequestLog.ts` | MCP request and cost logging |
| `server/newsroom.ts` | Newsroom creation and selection rules |
| `server/newsroomDb.ts` | Newsroom data access |
| `server/scheduled.ts` | Automation callbacks |
| `server/socialMeta.ts` | Meta publishing integration |
| `server/imageVariants.ts` | Image derivatives and optimization |
| `server/videoSeo.ts` | Video SEO metadata and rules |
| `shared/mcpModels.ts` | MCP provider and model catalog |
| `shared/sections.ts` | Editorial sections, statuses, and constants |
| `drizzle/schema.ts` | MySQL/TiDB schema |
| `docs/MCPConnexions.md` | Detailed MCP guide |

## Related documentation

- [MCP guide](docs/MCPConnexions.md)
- [Meta integration](docs/meta-integracion.md)
- [OpenAI API and source guide](docs/openai-api-sources.md)
- [Social networks](docs/redes-sociales.md)
- [Social media guide](GUIA-REDES.md)

## License

The project declares the MIT license in `package.json`. Images, fonts, trademarks, and third-party credentials have their own terms of use. The code license does not grant rights to those external resources.
