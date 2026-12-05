# Delivery sequence

The [platform brief](../systems-engineering-lab-platform.md) describes the product direction. This sequence governs implementation. Its order takes precedence over the implementation sequence and vendor suggestions in the brief.

1. Define supported learner flows, including entry points, decisions, recovery paths and observable outcomes. See [flows](flows.md).
2. Define the views, panels and dialogs each flow requires. See the [view inventory](views.md).
3. Build interactive views as [vertical slices](vertical-slices.md) using fake data and predictable state changes. Exercise each flow through the same navigation the real product will use.
4. Iterate on the views and flows together. Review the study-only, experiment and POC paths, narrow layout, transitions and failure states before moving on.
5. Derive persistence and content schemas from the reviewed views and transitions. Identify authority, versioning, provenance, relationships, and invariants before choosing representations and migrations.
6. Design the application API from those schemas and flows. Specify authorization, validation, error/retry semantics and the behavior of long-running or streamed operations.
7. Implement and verify the real version in working slices. Replace fake-data boundaries with the application API and provider adapters, then verify migration and deployment separately.

Steps 1 and 2 have review drafts. Step 3 has connected fake-data walkthroughs and responsive acceptance criteria. The archived catalogs, tutorial schema, validator, renderer and lessons are inputs to later decisions about importing existing content.

## Stack and code structure for the real app

| Concern | Direction |
| --- | --- |
| Web | Vite, React, TypeScript, Tailwind CSS and shadcn/ui. Choose the tRPC server adapter and server runtime in step 6. |
| AI | Vercel AI SDK for model interaction. The model/provider choice is open. |
| Object storage | Private Cloudflare R2 for uploaded sources and raw evidence. |
| Database | Neon Postgres with explicit SQL queries and migrations. No ORM. |
| Application API and server state | tRPC for end-to-end types, TanStack React Query for server state, and Suspense where it improves loading transitions. |
| Testing | Use fast-check for generated properties and Effect for testing effectful workflows and controlled dependencies. Preserve reproducible cases and keep verification oracles independent. |
| Domain | Express domain entities as objects and put decisions and transitions in pure functions. Keep business rules separate from framework, persistence and provider adapters. |
| UI | A hook owns each stateful view or component's state and actions, including server-state coordination where relevant. A container pairs the hook with its corresponding presentational view. The view renders props and calls callbacks. |

The brief names the Vercel AI SDK, so this plan uses that meaning for “Vercel SDK.” Provider credentials, auth, migration, deployment and implementation of the real product belong to later work.
