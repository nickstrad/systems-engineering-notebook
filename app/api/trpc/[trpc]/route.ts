import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "../../../../server/router";
import { getWorkspace } from "../../../../server/workspace";
import { boundedWorkspaceRequest, workspaceOrigin, workspaceResponse } from "../../../../server/workspace-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

async function handle(request: Request) {
  if (!workspaceOrigin(request)) return workspaceResponse(403);
  const bounded = await boundedWorkspaceRequest(request);
  if (!bounded) return workspaceResponse(413);
  const { ownerAuth, repository, discussion, investigations, archiveLibrary, rag, ocr } = await getWorkspace();
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: bounded,
    router: appRouter,
    responseMeta: () => ({ headers: { "Cache-Control": "no-store" } }),
    createContext: async () => ({
      ownerId: await ownerAuth.ownerFrom(request.headers),
      conversations: repository, discussion, investigations, archiveLibrary, rag, ocr,
    }),
  });
}

export { handle as GET, handle as POST };
