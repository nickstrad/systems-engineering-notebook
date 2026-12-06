# Poppler page renderer

This is a standalone Cloudflare Worker and Container. The Worker authenticates server-to-server calls and asks one Durable Object to start or reuse a private, non-root Linux Container. The container runs Poppler with outbound Internet disabled. It returns JPEG bytes. The application retains source access, SQL checkpoints, and AI Gateway credentials.

## Verify locally

Run these commands from this directory. Install Poppler on the host to run the renderer tests.

```sh
npm ci
npm run typecheck
npm test
DOCKER_BUILDKIT=1 npm run check:worker
```

Wrangler's dry run builds the image with Docker BuildKit and writes bundled output locally.

## Deploy

Cloudflare Containers require a Workers Paid account and Docker BuildKit. Wrangler is Cloudflare's CLI. Run these targets from the repository root. The login target opens a browser for Cloudflare authorization. The Worker uses a `workers.dev` URL and requires a dedicated bearer secret on all render requests.

```sh
make ocr-install
make ocr-login
make ocr-whoami
make ocr-deploy
make ocr-secret
```

Generate a distinct secret with `openssl rand -hex 32` and enter it at the `make ocr-secret` prompt. Keep the same value for the Vercel setting below.

The render endpoint remains closed until the secret is configured. Give the service time to provision and smoke-test with a synthetic PDF. Then set these **server-side** values in Vercel and redeploy the app.

```dotenv
LAB_OCR_MODE=remote
LAB_OCR_RENDERER_ORIGIN=https://learning-platform-ocr.<your-workers-subdomain>.workers.dev
LAB_OCR_RENDERER_SECRET=<same-value-as-OCR_RENDER_SECRET>
```

The server submits the original PDF and one physical page number per render. Cloudflare receives the complete bounded PDF on each request. AI Gateway receives only the selected JPEGs. The renderer accepts PDFs up to 2 MiB and up to three simultaneous renders. It keeps no private files after a request completes.
