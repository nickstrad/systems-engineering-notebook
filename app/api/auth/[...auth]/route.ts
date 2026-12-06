import { getWorkspace } from "../../../../server/workspace";
import { boundedWorkspaceRequest, workspaceOrigin, workspaceResponse } from "../../../../server/workspace-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = new Map([
  ["/api/auth/get-session", "GET"],
  ["/api/auth/sign-in/email", "POST"],
  ["/api/auth/sign-out", "POST"],
  ["/api/auth/sign-up/email", "POST"],
]);

async function handle(request: Request) {
  const origin = workspaceOrigin(request);
  if (!origin) return workspaceResponse(403);
  const { pathname, search } = new URL(request.url);
  if (routes.get(pathname) !== request.method) return workspaceResponse(404);
  const bounded = await boundedWorkspaceRequest(request);
  if (!bounded) return workspaceResponse(413);
  const { ownerAuth } = await getWorkspace();
  const response = await ownerAuth.auth.handler(new Request(origin + pathname + search, bounded));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export { handle as GET, handle as POST };
