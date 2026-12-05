import { createHTTPHandler } from "@trpc/server/adapters/standalone";
import type { Connect, Plugin, ResolvedConfig } from "vite";
import { loadServerConfig } from "./config.ts";
import { openConversationRepository } from "./conversations.ts";
import { createDiscussionRepository } from "./discussions.ts";
import { createDiscussionService } from "./discussion-service.ts";
import { createInvestigationStore } from "./investigation-store.ts";
import { createAnswerModel } from "./model.ts";
import { localReadingBlobs, maxReadingBytes } from "./readings.ts";
import { appRouter } from "./router.ts";

const apiBasePath = "/api/trpc/";
const loopbackHost = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;

export function workspaceServer(): Plugin {
  function mount(config: ResolvedConfig, middlewares: Connect.Server, httpServer: NodeJS.EventEmitter | null) {
    const env = loadServerConfig(config.mode, config.root);
    const { database, repository, close } = openConversationRepository(env.databasePath);
    httpServer?.once("close", close);
    const discussion = createDiscussionService(repository, createDiscussionRepository(database),
      localReadingBlobs(env.blobRoot), createAnswerModel(env.model), env.model);
    const investigations = createInvestigationStore(database, repository);
    const handleRequest = createHTTPHandler({
      basePath: apiBasePath,
      router: appRouter,
      createContext: () => ({ conversations: repository, discussion, investigations }),
      maxBodySize: maxReadingBytes * 7,
    });
    middlewares.use((request, response, next) => {
      if (!request.url?.startsWith(apiBasePath)) return next();
      const { host, origin } = request.headers;
      if (!host || !loopbackHost.test(host) || (origin && origin !== `http://${host}`)) {
        response.writeHead(403).end();
        return;
      }
      response.setHeader("Cache-Control", "no-store");
      handleRequest(request, response);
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
    configureServer(server) {
      mount(server.config, server.middlewares, server.httpServer);
    },
    configurePreviewServer(server) {
      mount(server.config, server.middlewares, server.httpServer);
    },
  };
}
