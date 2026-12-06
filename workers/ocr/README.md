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

### Cloudflare Worker secret

The only value to set on the `learning-platform-ocr` Worker is **`OCR_RENDER_SECRET`**. Generate it once with `openssl rand -hex 32`. Enter it at the `make ocr-secret` prompt, or add it as type **Secret** under **Cloudflare → Workers & Pages → learning-platform-ocr → Settings → Variables and Secrets** and select **Deploy**. Save the value in your password manager for the Vercel step. [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

### Cloudflare R2 bucket and credentials

Create a private R2 bucket. Under **R2 → Account Details → API Tokens → Manage**, create an **Object Read & Write** token scoped to that bucket. Save its **Access Key ID** and **Secret Access Key** when Cloudflare displays them. Copy the bucket name and S3 API endpoint. These values go into the Vercel app, which reads the original PDFs from R2. [Cloudflare R2 credentials](https://developers.cloudflare.com/r2/api/tokens/)

### Vercel Production environment

After the renderer is deployed, copy its HTTPS URL from Wrangler's deploy output or the Worker's dashboard. Give the service time to provision and smoke-test it with a synthetic PDF. In **Vercel → your project → Settings → Environment Variables**, select **Production** for each of these server-side settings. Add these alongside the rest of the [production app settings](../../README.md#vercel-deployment), then redeploy.

```dotenv
LAB_BLOBS=s3
LAB_S3_ENDPOINT=https://<cloudflare-account-id>.r2.cloudflarestorage.com
LAB_S3_BUCKET=<private-r2-bucket-name>
LAB_S3_ACCESS_KEY_ID=<r2-token-access-key-id>
LAB_S3_SECRET_ACCESS_KEY=<r2-token-secret-access-key>

LAB_OCR_MODE=remote
LAB_OCR_RENDERER_ORIGIN=https://learning-platform-ocr.<your-workers-subdomain>.workers.dev
OCR_RENDER_SECRET=<exact-same-secret-as-on-the-cloudflare-worker>
```

Use the exact S3 API endpoint Cloudflare shows if your bucket has a jurisdiction-specific endpoint. For the renderer origin, use the base URL without `/v1/render`. OCR also uses the app's existing `AI_GATEWAY_API_KEY` or `AI_API` on Vercel.

The server submits the original PDF and one physical page number per render. Cloudflare receives the complete bounded PDF on each request. AI Gateway receives only the selected JPEGs. The renderer accepts PDFs up to 2 MiB and up to three simultaneous renders. It keeps no private files after a request completes.
