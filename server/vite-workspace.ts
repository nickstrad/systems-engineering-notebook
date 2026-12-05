import { createHTTPHandler } from "@trpc/server/adapters/standalone";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Connect, Plugin, ResolvedConfig } from "vite";
import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { openConversationRepository } from "./conversations.ts";
import { createDiscussionRepository } from "./discussions.ts";
import { createDiscussionService } from "./discussion-service.ts";
import { createInvestigationStore } from "./investigation-store.ts";
import { createAnswerModel } from "./model.ts";
import { createWorkspaceAuth, ensureTestOwner, readAuthSecret, readOwnerCredentials } from "./owner-auth.ts";
import { localReadingBlobs, maxReadingBytes } from "./readings.ts";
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
    const { database, repository, close } = openConversationRepository(env.databasePath);
    let ownerAuth: Awaited<ReturnType<typeof createWorkspaceAuth>>;
    try {
      ownerAuth = await createWorkspaceAuth(database, secret, test);
      if (test) await ensureTestOwner(database, readOwnerCredentials(vars, config.mode));
    } catch (error) {
      close();
      throw error;
    }
    httpServer?.once("close", close);
    const authHandler = toNodeHandler(ownerAuth.auth);
    const discussion = createDiscussionService(repository, createDiscussionRepository(database),
      localReadingBlobs(env.blobRoot), createAnswerModel(env.model), env.model);
    const investigations = createInvestigationStore(database, repository);
    const handleRequest = createHTTPHandler({
      basePath: apiBasePath,
      router: appRouter,
      createContext: async ({ req }) => ({
        ownerId: await ownerAuth.ownerFrom(fromNodeHeaders(req.headers)),
        conversations: repository, discussion, investigations,
      }),
      maxBodySize: maxReadingBytes * 7,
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
