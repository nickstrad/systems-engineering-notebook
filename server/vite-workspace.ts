import { createHTTPHandler } from "@trpc/server/adapters/standalone";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Connect, Plugin, ResolvedConfig } from "vite";
import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { postgresConnection, sqliteConnection } from "./database.ts";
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
import { digest } from "./rag/chunk.ts";
import { fixtureRag, gatewayEmbedder, pgvectorIndex, turbopufferIndex } from "./rag/index.ts";
import { maxSourceRequest } from "./rag/input.ts";
import { createOcrLibrary, createGatewayOcrRunner, fixtureOcrRunner } from "./rag/ocr-library.ts";
import { createRagLibrary } from "./rag/library.ts";
import { appRouter } from "./router.ts";

const apiBasePath = "/api/trpc/";
const authEndpoints = new Set(["/api/auth/get-session", "/api/auth/sign-in/email", "/api/auth/sign-up/email", "/api/auth/sign-out"]);
const loopbackHost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;

export function workspaceServer(): Plugin {
  async function mount(config: ResolvedConfig, middlewares: Connect.Server, httpServer: NodeJS.EventEmitter | null) {
    const vars = loadServerEnvironment(config.mode, config.root);
    const env = parseServerConfig(vars, config.mode, config.root);
    const test = config.mode === "test";
    const secret = readAuthSecret(vars, config.mode);
    const connection = env.postgresUrl ? postgresConnection(env.postgresUrl) : sqliteConnection(env.databasePath);
    const s3 = env.s3 ? s3ReadingBlobs(env.s3) : undefined;
    const close = async () => {
      s3?.close();
      await connection.close();
    };
    const services = await (async () => {
      const repository = await createConversationRepository(connection.sql);
      const ownerAuth = await createWorkspaceAuth(connection, secret, test);
      if (test) await ensureTestOwner(connection, readOwnerCredentials(vars, config.mode));
      const blobs = s3?.bytes ?? localByteBlobs(env.blobRoot);
      const { backend, embeddingApiKey, embeddingModel, dimensions, turbopuffer } = env.rag;
      const fixture = backend === "fixture" ? fixtureRag() : undefined;
      const embedder = fixture?.embedder ?? (backend !== "off" && embeddingApiKey
        ? gatewayEmbedder(embeddingApiKey, embeddingModel, dimensions) : undefined);
      const index = fixture?.index ?? (backend === "pgvector" && embedder ? pgvectorIndex(connection.sql, embedder.space)
        : backend === "turbopuffer" && embedder && turbopuffer.apiKey && turbopuffer.namespace
          ? turbopufferIndex(turbopuffer.region, `${turbopuffer.namespace}-${digest(embedder.space).slice(0, 12)}`, turbopuffer.apiKey)
          : undefined);
      const rag = await createRagLibrary(connection.sql, blobs, embedder, index);
      const ocrRunner = env.ocr.mode === "fixture" ? fixtureOcrRunner
        : env.ocr.mode === "gateway" && env.ocr.apiKey ? createGatewayOcrRunner(env.ocr.apiKey) : undefined;
      const ocr = await createOcrLibrary(connection.sql, blobs, rag, ocrRunner);
      const discussion = createDiscussionService(repository, await createDiscussionRepository(connection.sql),
        textReadingBlobs(blobs), createAnswerModel(env.model), env.model, createModelCatalog(env.model), rag);
      const investigations = await createInvestigationStore(connection.sql, repository);
      const archiveLibrary = await createArchiveLibrary(connection.sql);
      return { ownerAuth, repository, discussion, investigations, archiveLibrary, rag, ocr };
    })().catch(async (error) => {
      await close();
      throw error;
    });
    const { ownerAuth, repository, discussion, investigations, archiveLibrary, rag, ocr } = services;
    httpServer?.once("close", () => void close().catch(() => {
      process.stderr.write("Workspace persistence did not close cleanly.\n");
    }));
    const authHandler = toNodeHandler(ownerAuth.auth);
    const handleRequest = createHTTPHandler({
      basePath: apiBasePath,
      router: appRouter,
      createContext: async ({ req }) => ({
        ownerId: await ownerAuth.ownerFrom(fromNodeHeaders(req.headers)),
        conversations: repository, discussion, investigations, archiveLibrary, rag, ocr,
      }),
      maxBodySize: maxSourceRequest,
    });
    middlewares.use((request, response, next) => {
      const pathname = request.url?.split("?", 1)[0];
      const authRequest = pathname === "/api/auth" || pathname?.startsWith("/api/auth/");
      if (!authRequest && !pathname?.startsWith(apiBasePath)) return next();
      response.setHeader("Cache-Control", "no-store");
      const { host, origin } = request.headers;
      if (!host || !loopbackHost.test(host) || (origin && origin !== `http://${host}`)) {
        response.writeHead(403).end();
        return;
      }
      if (!authRequest) {
        handleRequest(request, response);
      } else if (authEndpoints.has(pathname!)) {
        void authHandler(request, response).catch(next);
      } else {
        response.writeHead(404).end();
      }
    });
  }
  return {
    name: "local-workspace",
    configResolved(config) {
      if (config.command === "serve" &&
          (config.server.host !== "127.0.0.1" || config.preview.host !== "127.0.0.1")) {
        throw new Error("The local workspace must bind to 127.0.0.1");
      }
    },
    async configureServer(server) {
      await mount(server.config, server.middlewares, server.httpServer);
    },
    async configurePreviewServer(server) {
      await mount(server.config, server.middlewares, server.httpServer);
    },
  };
}
