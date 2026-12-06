import { loadServerEnvironment, parseServerConfig, workspaceTestMode } from "./config.ts";
import { postgresConnection, sqliteConnection, withWorkspaceInitialization } from "./database.ts";
import { createConversationRepository } from "./conversations.ts";
import { createDiscussionRepository } from "./discussions.ts";
import { createDiscussionService } from "./discussion-service.ts";
import { createInvestigationStore } from "./investigation-store.ts";
import { createArchiveLibrary } from "./archive-library.ts";
import { createModelCatalog } from "./model-catalog.ts";
import { createAnswerModel } from "./model.ts";
import { createWorkspaceAuth, ensureTestOwner, readAuthSecret, readOwnerCredentials } from "./owner-auth.ts";
import { localByteBlobs, textReadingBlobs } from "./readings.ts";
import { s3ReadingBlobs } from "./s3-readings.ts";
import { createOcrLibrary, createGatewayOcrRunner, fixtureOcrRunner } from "./rag/ocr-library.ts";
import { createRemotePageRenderer } from "./rag/remote-ocr.ts";
import { openConfiguredRag } from "./rag/configured.ts";

async function openWorkspace() {
  const root = process.cwd();
  const test = workspaceTestMode();
  const mode = test ? "test" : process.env.NODE_ENV === "production" ? "production" : "development";
  const vars = loadServerEnvironment(mode, root);
  const env = parseServerConfig(vars, mode, root);
  const hosted = vars.VERCEL === "1" || Boolean(env.publicOrigin);
  if (hosted && (!env.publicOrigin || !env.postgresUrl || !env.s3)) {
    throw new Error("Hosted workspaces require LAB_PUBLIC_ORIGIN, PostgreSQL, and S3-compatible storage.");
  }
  const secret = readAuthSecret(vars, mode);
  const connection = env.postgresUrl ? postgresConnection(env.postgresUrl) : sqliteConnection(env.databasePath);
  const s3 = env.s3 ? s3ReadingBlobs(env.s3) : undefined;
  async function initialize() {
    const repository = await createConversationRepository(connection.sql);
    const ownerAuth = await createWorkspaceAuth(connection, secret, test, env.publicOrigin);
    if (test) await ensureTestOwner(connection, readOwnerCredentials(vars, mode));
    const blobs = s3?.bytes ?? localByteBlobs(env.blobRoot);
    const rag = await openConfiguredRag(connection.sql, blobs, env.rag);
    const remote = env.ocr.mode === "remote" && env.ocr.rendererOrigin && env.ocr.rendererSecret
      ? createRemotePageRenderer(env.ocr.rendererOrigin, env.ocr.rendererSecret) : undefined;
    const ocrRunner = env.ocr.mode === "fixture" ? fixtureOcrRunner
      : env.ocr.apiKey && (env.ocr.mode === "gateway" || remote) ? createGatewayOcrRunner(env.ocr.apiKey, remote) : undefined;
    const ocr = await createOcrLibrary(connection.sql, blobs, rag, ocrRunner, Boolean(remote));
    const discussion = createDiscussionService(repository, await createDiscussionRepository(connection.sql),
      textReadingBlobs(blobs), createAnswerModel(env.model), env.model, createModelCatalog(env.model), rag);
    const investigations = await createInvestigationStore(connection.sql, repository);
    const archiveLibrary = await createArchiveLibrary(connection.sql);
    return { ownerAuth, repository, discussion, investigations, archiveLibrary, rag, ocr };
  }
  try {
    return await withWorkspaceInitialization(connection, initialize);
  } catch (error) {
    s3?.close();
    await connection.close();
    throw error;
  }
}

const runtime = globalThis as typeof globalThis & { labWorkspace?: ReturnType<typeof openWorkspace> };

export function getWorkspace() {
  runtime.labWorkspace ??= openWorkspace().catch((error) => {
    delete runtime.labWorkspace;
    throw error;
  });
  return runtime.labWorkspace;
}
