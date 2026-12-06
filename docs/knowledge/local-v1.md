# Local V1 constraints

Automated verification uses a temporary SQLite database, canned model replies, and loopback application traffic. The test environment must bypass local dotenv files and prevent selection of the live gateway adapter. A developer may choose the real server-side gateway adapter for manual use. `AI_API` or `AI_GATEWAY_API_KEY` is an ignored server environment setting. The proposed low-cost default is `google/gemini-2.5-flash-lite`.

The final Docker slice should attempt the local PostgreSQL and SeaweedFS path. The local Docker daemon and cached service images were available at kickoff. That observation does not establish that the adapters have passed their contract tests. Keep disposable SQLite for browser tests and a local fallback. Production targets Vercel, Neon, R2, and one Better Auth email/password account.

## Docker service probe

A disposable loopback probe passed for cached `chrislusf/seaweedfs:4.54` and `postgres:18.7-alpine`. Start SeaweedFS with `mini -ip.bind=0.0.0.0 -dir=/data`, a fixture access key and secret, and `S3_BUCKET` for the bucket. Publish only S3 port 8333 on host loopback. The AWS CLI created and read an object with matching bytes. The PostgreSQL endpoint accepted a password-authenticated SQL connection and returned the expected result. The probe containers were removed. Application adapter verification belongs to R3.

## Playwright storage

Use `npm run test:e2e` for the disposable on-disk SQLite path. The wrapper injects `LAB_TEST_DB_PATH`; direct Playwright defaults to in-memory SQLite. Test mode disregards the developer `LAB_DB_PATH`, dotenv files, and gateway credentials. R0 verified both forms independently and reproduced isolation with an unusable developer database path. Node 22.13 or newer in the 22.x series provides unflagged `node:sqlite`.

## Reading and chat

Text and Markdown are retained as immutable blobs. A reading retry reuses the same client ID and succeeds only for the same content and metadata. The conversation validates cited passage IDs against the passages actually passed to its provider. A failed turn is kept and retried under the same ID with a new attempt. Versioned answers safely omit invalid widgets or show a text summary when one is supplied. The gateway adapter is buffered and opt-in. Tests exercised the fixture provider and made no external calls.

## Investigation integrity

An investigation is updated with compare-and-swap in SQLite. A proposal preserves its original base revision while the view refetches. A reviewed gate is scoped to the exact design version, experiment brief version, project commit and run used for the verdict. Reissuing the brief with a different criterion makes the earlier result stale, even when the design and commit stay the same. The browser suite exercises proposal rebase across two contexts and checks the reviewed synthesis after reload.

Engineering Items and Lab use the same persisted investigations as the conversation detail. Lab shows investigations before and after a brief is saved and links directly to the brief and project evidence editors. The authenticated index returns summaries, and investigation writes invalidate the cached list.

The SeaweedFS probe also drove five concurrent pairs of conditional PUTs with `If-None-Match: *` and distinct fixture content. Each pair selected one creator, and the bytes read back matched that creator. The app adapter can use conditional PUT plus exact byte comparison on replay. This probe covers the cached SeaweedFS build and loopback configuration.

## Owner access

The provisioning CLI writes the one owner and the Better Auth credential atomically. Runtime signup is disabled, and the persisted owner ID is checked before the private API runs. Playwright uses the actual sign-in flow with an independently seeded disposable owner. The fixture initializer checks the existing test credential on database reopen. Developer secrets are kept in ignored local files.

## Docker application verification

The app supports PostgreSQL for conversation and auth state plus SeaweedFS through the S3 reading adapter. Select those adapters explicitly with the server configuration in the README. The SQLite/filesystem defaults remain useful for offline use and Playwright. Adapter selection opens a different data store and does not implicitly migrate prior local records.

Astra ran the Docker app smoke with canned model output, verifying owner sign-in, conditional upload replay and conflict, one winner in a concurrent revision update, and cited text recovery after the app and both services were restarted. The Docker test uses a disposable project and volumes. Hosting on Vercel and connecting Neon/R2 remain separate deployment work.

## Starting the persistent local workspace

Run `make dev-gateway` for the persistent Docker workspace with gateway answers or `make dev-docker` for canned answers. Both commands use `.env.docker.local` and the `systems-engineering-lab` Compose project by default. `make services-down` stops that project and retains its volumes. Run `make dev` to use SQLite and local files.

## Archived notebook Library

`make seed-archive` loads the archived notebook into the persistent PostgreSQL workspace. The seed validates unique catalog IDs and ordered queue references, preserves original record fields and document text, and accepts an exact replay without adding another snapshot. The seeded data is read-only in the authenticated Library. The seed stores reading references and archived notebook files locally.

The RAG CLI also indexes the archive through the shared Library service. It reuses the same embedding space and backend-specific readiness marker as the UI. A retry can reuse the SQL embeddings after a failed vector upsert. Catalog entries contain saved metadata and links, so full text requires a separate article or file import.

## Conversation models and web search

The public Gateway catalog supplies canonical IDs and current base token rates. The chatbox offers a short list of suggested models and an advanced search across eligible text and tool-capable models. Selection is persisted per conversation and checked at send time. A retry keeps the original turn’s model.

Gateway chat uses model knowledge and can use Perplexity search via AI SDK. The search-enabled generation receives only the current question. Attached passages and recent conversation history are passed separately to an answer step without search tools. Fixture mode uses a local catalog and canned answers for offline tests.

## Searchable readings

The owner Library accepts pasted text, text/Markdown files, PDFs with selectable text, and public HTTPS articles. Import stores original bytes through the private blob adapter, keeps page or heading provenance on versioned passages, and writes validated Gateway embeddings to SQL. A backend-specific readiness marker gates retrieval until writes complete. A retry or change of retrieval backend can reuse the SQL vectors. The app can start with turbopuffer, use pgvector against an extension-enabled database, or save sources while retrieval is off. Chat retrieval defaults on when configured. The web search step still sees only the current question. [Setup](../../README.md#searchable-readings) · [Plan](../rag-plan.md)

The OCR experiment sends one page image per request with bounded concurrency. It stores successful page checkpoints in ignored local data and emits Markdown in page order. A live test on two synthetic image-only pages matched all six known lines. Complex scans have yet to be evaluated. [OCR experiment](../../README.md#standalone-pdf-ocr-experiment)

Local Docker with Gateway answers defaults to the PostgreSQL 18 Alpine image with pgvector. Production-mode configuration selects turbopuffer when the Gateway key, turbopuffer key and namespace are present. Explicit `LAB_RAG_BACKEND` overrides either choice. The Alpine test container passed exact-cosine retrieval. A live turbopuffer test verified ranking for two synthetic vectors in a disposable namespace.

The Library keeps image-only PDFs as private drafts. A confirmed range runs in batches of up to three page images, with a durable lease and per-page checkpoints. Approval saves corrections and creates a page-cited Library source. Local Gateway mode uses Poppler from the app host. Production OCR stays off by default pending a worker with Poppler. [Library setup](../../README.md#searchable-readings)

## Hosted workspace and OCR renderer

Next.js App Router handlers serve Better Auth and tRPC. The hosted workspace requires one explicit HTTPS origin and PostgreSQL/private S3-compatible storage. Local starts allow loopback and keep the existing SQLite/PostgreSQL and filesystem/SeaweedFS choices. The existing client views and hash links carry forward. A PostgreSQL transaction advisory lock serializes initial setup across separate function instances.

The hosted OCR adapter delegates PDF-to-JPEG rendering to a separately deployable Cloudflare Worker and Container. Neon keeps the application's existing page leases and checkpoint semantics. The renderer receives bounded original PDF bytes over authenticated HTTPS and the Gateway receives just the selected page images. Production OCR is disabled until remote OCR settings are present. [Deployment guide](../../README.md#vercel-deployment) · [Renderer](../../workers/ocr/README.md)
