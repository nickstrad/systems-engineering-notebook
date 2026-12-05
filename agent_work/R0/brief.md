# R0 · Durable workspace

Sol builds. Astra reviews. The controlling agent commits.

Add a server-backed conversation list, create flow, durable detail and restart/reopen path using tRPC, React Query and a replaceable SQLite repository. The existing prototype remains available. Central config uses Zod, can load development dotenv on the server, and always skips dotenv for tests. Keep the server loopback-only while authentication is in flight.

Use temporary SQLite in Playwright. Exercise the UI across independent browser contexts, proving that the conversation was persisted across contexts rather than stored in the browser. Add focused operation-trace or persistence coverage using fast-check, and use Effect where it gives a typed resource or failure boundary. No external calls in verification.
