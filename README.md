# Systems Engineering Lab

A personal workspace for studying distributed systems, developing designs, and linking experiments and implementation evidence.

| Start here | Contents |
| --- | --- |
| [Platform brief](systems-engineering-lab-platform.md) | Product direction and illustrative architecture |
| [Supported flows](docs/flows.md) | Learner journeys, outcomes and recovery paths |
| [View inventory](docs/views.md) | Screens, panels and prototype walkthroughs |
| [Vertical slices](docs/vertical-slices.md) | Connected prototype walkthroughs and device acceptance checks |
| [Delivery sequence](docs/delivery.md) | Workflow from fake-data views to schemas, API and implementation |
| [Shared-library RAG plan](docs/rag-plan.md) | Source ingestion, embeddings, and follow-up work for larger libraries |
| [Notebook archive](archive/README.md) | The previous reading room, learning guides, notes and projects |
| [Archived design tutorials](archive/design/README.md) | Tutorial schema, sample content and authoring guide |

## Run locally

Use Node.js 22.13+ or 24+. Run `make` to list the local commands.

| Command | Purpose |
| --- | --- |
| `make auth-secret` | Generate a fresh Better Auth secret for `LAB_AUTH_SECRET`. |
| `make owner-prod` | Prompt for the production Neon URL, email, and password, then create the owner once. |
| `make install browsers` | Install dependencies and Playwright Chromium. |
| `make dev` | Start the SQLite workspace with canned answers. |
| `make dev-docker` | Start PostgreSQL, SeaweedFS, and the app with canned answers. |
| `make dev-gateway` | Start the Docker-backed workspace with the configured AI Gateway. |
| `make check` | Build and run unit, property, and SQLite browser tests. |
| `make test-pgvector` | Verify exact cosine retrieval in a disposable pgvector container. |
| `make test-docker` | Verify the Docker-backed app with disposable services and canned answers. |
| `make services-status` | Check the persistent local Docker services. |
| `make seed-archive` | Import the archived notebook into the Docker workspace Library. |
| `make rag-seed-prod` | Import the archive and index it in the hosted Library using a complete production env file. |
| `make kb-reindex` | Refresh the knowledge index. |

The Docker targets default to `.env.docker.local` and the `systems-engineering-lab` Compose project. Use `DOCKER_ENV_FILE=.env.development.local` if the Docker settings below are in that file. Use `PORT=5182` or `SQLITE_PORT=5174` to change the app port. Stop the current app server before switching modes in the same checkout. For first-time owner setup, `make owner-sqlite` and `make owner-docker` use the same credentials described below.

See [the sample environment file](.env.example) for the AI Gateway token and owner authentication settings. Put your Gateway token and other app settings in the ignored `.env.local`. Use `AI_GATEWAY_API_KEY` or `AI_API`. Keep local container settings and connection strings in `.env.docker.local`. `make dev-gateway` reads both files.

```sh
npm ci
npm run owner:provision
npm run dev
```

Before provisioning, run `make auth-secret` (or `openssl rand -hex 32`) and set its output as `LAB_AUTH_SECRET` in the ignored `.env.local` file. For production, generate a separate secret and put it in the server environment. Keep each environment’s secret stable across deployments so existing sessions stay valid. Supply `LAB_OWNER_EMAIL` and `LAB_OWNER_PASSWORD` for the bootstrap command. Use a password between 12 and 128 characters, then remove the bootstrap password from the environment or file. Provisioning is a one-time operation for the configured SQLite database.

Sign in with that owner account to open Conversations, Engineering Items, Library, and Lab. Create an engineering item from a conversation, reopen its design or synthesis in Engineering Items, or use Lab to plan an experiment and open linked runs, project revisions, and evidence. Direct links return to their original view after sign-in. Development also has a Demo workspace with walkthroughs.

Open [127.0.0.1:5173](http://127.0.0.1:5173). The default local setup stores conversations, turns and takeaways in `.data/workspace.sqlite`. Add readings by pasting text or uploading a UTF-8 text or Markdown file up to 64 KiB. Select a reading for a grounded question or leave the selection blank for a source-free question. Open citations to inspect the passages. A conversation can open one engineering item with accepted design history, pinned experiment briefs, reported or illustrative runs, evidence gate reviews and a learner-reviewed synthesis. Project links record a repository and exact commit. Reported runs are manually supplied.

Brief exports contain the saved brief and its exact accepted design version. The SHA-256 in the export is computed over the UTF-8 bytes of `JSON.stringify(content)`. The demo walkthroughs store their changes in the current browser.

The Next.js App Router serves the UI, tRPC and Better Auth. Use `npm run build` followed by `npm start` for a local production build. Local development and local production builds bind to loopback.

### Vercel deployment

Use the **Next.js** preset and the repository root on `main`. Leave the output directory at its Next.js default. Set `LAB_PUBLIC_ORIGIN=https://www.nickstrad-learning-platform.app` in Vercel's Production environment. The bare domain redirects to this host. The auth and tRPC routes accept the configured origin. Use the production domain when testing authenticated routes.

Provide `LAB_AUTH_SECRET`, the live Gateway settings, `LAB_DATABASE=postgres` with the Neon URL in `LAB_POSTGRES_URL`, and the [Cloudflare R2 variables](workers/ocr/README.md#vercel-production-environment). The same guide shows where to set the [Worker secret](workers/ocr/README.md#cloudflare-worker-secret) if you enable hosted OCR. Set the turbopuffer values to enable Library retrieval. Keep the credentials and server settings out of `NEXT_PUBLIC_*` variables.

#### Create the production owner

Run `make owner-prod` from the repository root in a terminal. Paste the same production Neon connection URL you put in Vercel as `LAB_POSTGRES_URL`. Then enter your sign-in email and a password of 12–128 characters. The command hides the connection URL and password and sends the owner account directly to Neon. Keep the existing `LAB_AUTH_SECRET` in Vercel. The owner email and password are only needed at the prompt.

Set server configuration in the environment or `.env.local`. `LAB_DB_PATH` overrides the SQLite path. Reading originals use a `readings` directory next to the database unless `LAB_BLOB_ROOT` is set. `LAB_MODEL_MODE` defaults to `fixture`. The gateway configuration accepts `AI_GATEWAY_API_KEY` or `AI_API` and defaults to `google/gemini-2.5-flash-lite` through `LAB_MODEL_ID`. `LAB_MODEL_TIMEOUT_MS`, `LAB_MODEL_MAX_OUTPUT_TOKENS`, and `LAB_MODEL_MAX_INPUT_CHARS` control model limits. Fixture mode answers locally with canned examples. Set `LAB_MODEL_MODE=gateway` to use the chosen Gateway model’s general knowledge and web search when useful. Choose from the top models in the chatbox or open **Advanced** for the searchable live catalog, base token prices, and capabilities. The selected model is saved per conversation and recorded on new turns. The search-enabled step receives the current question only. Recent replies and optional reading excerpts are added separately for the answer. Answers appear after generation completes.

Run `npm test` for repository and API tests. Run `npx playwright install chromium` once, then `npm run test:e2e` for the browser walkthrough against temporary SQLite and reading storage with a test-only owner and fixture answers.

## Searchable readings

In **Library → Add a searchable reading**, upload a PDF or text/Markdown file, paste a transcript, or enter a public HTTPS article URL. Imports run one at a time. PDFs are capped at 2 MiB and 250 pages, with an additional limit of 180 extracted passages per source. Split a large book by chapter. The app keeps original bytes in the configured private object store or local filesystem and records PDF page numbers for citations. Chat searches indexed readings automatically. Open **Web search and context** in the chatbox to skip Library retrieval for a message. For public web research, you can also paste article titles or links directly into chat and ask Perplexity to look them up.

**Local Docker** selects pgvector when started with `make dev-gateway`. The Docker image extends the existing PostgreSQL 18 Alpine base with pgvector. Keep the existing Compose project and volumes. Plain SQLite development and canned-answer Docker start without a live search backend. Use `LAB_RAG_BACKEND=off` to save readings without indexing them.

**Production mode** selects turbopuffer when the server environment contains the Gateway key and the following settings. For Vercel, put these in the project’s server environment.

```dotenv
TURBOPUFFER_API_KEY=<your-turbopuffer-key>
LAB_TURBOPUFFER_REGION=gcp-us-central1
LAB_TURBOPUFFER_NAMESPACE=<unique-name-for-this-workspace>
```

Set `LAB_RAG_BACKEND=pgvector`, `turbopuffer`, or `off` to override the environment default. To try turbopuffer locally, set the three settings above in `.env.local` plus `LAB_RAG_BACKEND=turbopuffer`. Use a dedicated namespace per workspace. The app adds an embedding-space suffix. Gateway embeds passage text and chat questions. turbopuffer receives opaque chunk IDs and vectors. PostgreSQL or SQLite retains passage text and cached embeddings. After switching backends, select **Index reading** on previously saved sources to reuse the embeddings.

### Transcribe a scanned PDF

Upload an image-only PDF in **Library → Add a searchable reading**. In **PDF transcription**, select a two-page preview or confirm a range of up to 20 physical pages. The local server sends up to three selected page images to AI Gateway concurrently and saves completed pages as they finish. Reopen the Library to resume interrupted pages or retry failures. When the range is ready, open **Review transcript**, correct any text, and select **Approve and save transcript**. Approval saves the corrected text and makes it eligible for indexing. Citations retain the physical PDF page numbers.

In-app transcription requires Poppler (`brew install poppler` on macOS) on the machine running the workspace API. It defaults on in local Gateway mode. Use `LAB_OCR_MODE=off` to disable it. Production defaults to OCR off. To enable it, deploy the [Cloudflare Poppler renderer](workers/ocr/README.md) and set `LAB_OCR_MODE=remote` and its two renderer settings. The CLI supports larger page ranges if a scan exceeds the single-source Library limits.

### Standalone PDF OCR experiment

The Library extracts selectable PDF text. For an image-only PDF, try the OCR script with Poppler (`brew install poppler` on macOS) and your AI Gateway key.

```sh
mkdir -p .data
npm run --silent ocr:pdf -- "/path/to/book.pdf" --pages 1-3 --concurrency 3 > .data/book-transcript.md
```

The default is page 1 using Gemini 2.5 Flash Lite. Check a few pages before running a longer range or passing `--pages all`. Each request sends one rendered page image and the output is ordered by PDF page. The default concurrency is three and the supported range is one through eight. Progress and provider token counts go to stderr. Completed pages are checkpointed in ignored `.data/ocr/` and reused on an identical rerun. Review formatting, equations and unclear words before importing the transcription as a Markdown file or pasting it into Library. Add `--fixture` to exercise page rendering and concurrency offline with canned transcripts.

## PostgreSQL and SeaweedFS

SQLite and local reading files are the defaults. To start the Docker-backed workspace, set the following variables in the ignored `.env.docker.local` or in the shell. Use locally generated credentials in place of the placeholders. The credentials in the PostgreSQL URL and the two S3 settings must match those supplied to their containers. URL-encode the PostgreSQL password if it contains reserved characters.

```dotenv
LAB_DOCKER_POSTGRES_PASSWORD=<postgres-password>
LAB_DOCKER_S3_ACCESS_KEY_ID=<s3-access-key>
LAB_DOCKER_S3_SECRET_ACCESS_KEY=<s3-secret>
LAB_DATABASE=postgres
LAB_POSTGRES_URL=postgresql://engineering_lab:<postgres-password>@127.0.0.1:55431/engineering_lab
LAB_BLOBS=s3
LAB_S3_ENDPOINT=http://127.0.0.1:58333
LAB_S3_BUCKET=engineering-lab-readings
LAB_S3_ACCESS_KEY_ID=<s3-access-key>
LAB_S3_SECRET_ACCESS_KEY=<s3-secret>
```

Retain your `LAB_AUTH_SECRET`. Supply the bootstrap email and password for this database on first setup, then run:

```sh
docker compose --env-file .env.development.local up -d --wait
npm run owner:provision
npm run dev
```

If you exported the variables in your shell, `docker compose up -d --wait` is sufficient. The services listen on loopback. The named volumes retain the database and readings when the containers are stopped or recreated. Switching adapters opens a separate workspace. Existing SQLite records and local reading files are left in their original storage.

Run `npm run test:docker` with Docker and Playwright Chromium installed. It uses temporary loopback ports, disposable credentials and volumes, cached images and fixture answers. It checks authentication, upload replay and conflict, concurrent item updates, and reopening work after recreating the containers. The regular Playwright suite uses SQLite.

## Notebook archive

Run `make seed-archive` to import a read-only snapshot of the reading catalogs, queue order, notes and other archived documents into the local PostgreSQL workspace. Open **Library** after signing in. Re-running the seed verifies the existing snapshot without changing it. This import keeps the original metadata and stores reading references rather than fetching source files.

### Searchable archive and RAG maintenance

`npm run rag -- seed-archive --dry-run` previews the import without connecting to any services. The actual seed preserves the browseable archive and indexes catalog records, reading queues, and the notebook documents already in the repository. Catalog entries describe and link to the original readings. Upload full-text files or add a public article URL separately.

The CLI uses the same Library ingestion path as the app. It stores original bytes in S3-compatible storage, records passages and cached embeddings in PostgreSQL, and sends only chunk IDs and vectors to turbopuffer. Rerunning the seed skips ready entries and retries incomplete ones without duplicating readings. With the same environment as the app, use:

```bash
npm run rag -- add --title "Design notes" --file ./design-notes.md
npm run rag -- add --title "System design overview" --url https://slatedb.io/docs/design/overview/
npm run rag -- status
npm run rag -- reindex
```

For the hosted Library, add `--production` and pass the hosted environment. `make rag-seed-prod` reads `.env.vercel.production.local` by default. Vercel's env pull omits sensitive values, so use a complete ignored env file or run the same CLI in Vercel with the configured production secrets. Keep the namespace, region, embedding model and dimensions identical to the app.

The archive preserves the reading catalogs and queues, notes, engineering guidance, templates, design tutorials, and the old Vite reader with its original directory relationships. To build the archived reader locally:

```sh
npm --prefix archive/pages ci
npm --prefix archive/pages run build
```

The legacy Pages deployment workflow is stored under `archive/.github/workflows/`. GitHub Actions discovers workflows at the repository root, so this archived copy is inactive on branches with the new layout.
