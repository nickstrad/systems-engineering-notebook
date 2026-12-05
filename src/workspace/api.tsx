import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { useEffect, useState, type ReactNode } from "react";
import type { AppRouter } from "../../server/router";

export const sessionLostEvent = "workspace-session-lost";
const trpcClient = createTRPCClient<AppRouter>({
  links: [httpBatchLink({
    url: "/api/trpc",
    async fetch(input, init) {
      const response = await fetch(input, init);
      if (response.status === 401) window.dispatchEvent(new Event(sessionLostEvent));
      return response;
    },
  })],
});

const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();
export { useTRPC };

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  useEffect(() => () => queryClient.clear(), [queryClient]);
  return <QueryClientProvider client={queryClient}>
    <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
      {children}
    </TRPCProvider>
  </QueryClientProvider>;
}
