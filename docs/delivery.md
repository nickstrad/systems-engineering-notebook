# Delivery sequence

The [platform brief](../systems-engineering-lab-platform.md) describes the product direction. This sequence governs implementation. Its order takes precedence over the implementation sequence and vendor suggestions in the brief.

1. Define supported learner flows, including entry points, decisions, recovery paths and observable outcomes. See [flows](flows.md).
2. Define the views, panels and dialogs each flow requires. See the [view inventory](views.md).
3. Build interactive views as [vertical slices](vertical-slices.md) using fake data and predictable state changes. Exercise each flow through the same navigation the real product will use.
4. Iterate on the views and flows together. Review the study-only, experiment and POC paths, narrow layout, transitions and failure states before moving on.
5. Derive persistence and content schemas from the reviewed views and transitions. Identify authority, versioning, provenance, relationships, and invariants before choosing representations and migrations.
6. Design the application API from those schemas and flows. Specify authorization, validation, error/retry semantics and the behavior of long-running or streamed operations.
7. Implement and verify the real version in working slices. Replace fake-data boundaries with the application API and provider adapters, then verify migration and deployment separately.

The [local V1 plan and review log](../agent_work/v1-plan.md) records the delivered workspace, reading Q&A, investigation, owner access, and local Docker slices. The prototype remains available for exploring new interactions. The archived catalogs, tutorial schema, validator, renderer and lessons are inputs to later migration work.

## Stack and code structure for the real app

| Concern | Direction |
| --- | --- |
| Web | Vite, React, TypeScript, Tailwind CSS and shadcn/ui. Choose the tRPC server adapter and server runtime in step 6. |
| AI | Vercel AI SDK for conversational Q&A and streaming. The model/provider choice is open. |
| Hosting | Deploy the Vite app and server-side application entry points on Vercel. |
| Authentication | Better Auth with email and password for one owner account. No public sign-up. Decide how to provision the owner during implementation. |
| Object storage | Private Cloudflare R2 for uploaded sources and raw evidence. |
| Database | Neon Postgres in production, with explicit SQL queries and migrations. No ORM. |
| Local services | Run PostgreSQL and SeaweedFS in Docker when wiring up the application. Add other local services as supported flows need them. |
| Application API and server state | tRPC for end-to-end types, TanStack React Query for server state, and Suspense where it improves loading transitions. |
| Testing | Use fast-check for generated properties and Effect for testing effectful workflows and controlled dependencies. Preserve reproducible cases and keep verification oracles independent. |
| Domain | Express domain entities as objects and put decisions and transitions in pure functions. Keep business rules separate from framework, persistence and provider adapters. |
| UI | A hook owns each stateful view or component's state and actions, including server-state coordination where relevant. A container pairs the hook with its corresponding presentational view. The view renders props and calls callbacks. |

The brief names the Vercel AI SDK, so this plan uses that meaning for “Vercel SDK.” Provider credentials, auth, migration, deployment and implementation of the real product belong to later work.

## Conversation behavior

The [RAG plan](rag-plan.md) extends this behavior with default retrieval from the owner's reading library, stable excerpt citations, and independent public web search.

A conversation is open-ended Q&A. During implementation, send the question and relevant conversation turns to a server-side model through the [Vercel AI SDK](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot). When the learner is discussing a reading, retrieve relevant passages from the attached sources and pass them with stable citation references. The model generates the answer. The UI identifies cited material, interpretation, uncertainty and missing context. Open-ended questions, follow-ups, and directly requested explanations work independently of optional prediction and transfer exercises.

For local wiring, use the storage adapter with SeaweedFS in Docker and the database adapter with local PostgreSQL. The hosted application targets Cloudflare R2 and Neon. Choose the boundaries and service configuration during schema and API work. The Vite prototype uses browser-local fixtures. The durable local workspace has server-managed state and supports canned or gateway answers. Gateway turns currently return a complete answer after generation.

## AI-generated interactive components

The [brief's content framework](../systems-engineering-lab-platform.md#8-data-oriented-content-framework) calls for interactive components inside chat answers and engineering artifacts. At runtime, the model can assemble a custom explanation by choosing supported components and supplying their content, inputs, labels, and citations. The app validates that description and renders it with its React components. The component's interaction logic lives in the app.

- The [widget prototype](vertical-slices.md#ai-configured-widget-prototype) uses fake component descriptions for a fault timeline, an estimator, and a prediction with optional hints. For example, asking “What if B gets a token but has yet to write?” yields a timeline that lets the learner switch between grant-only and destination-accepted cases.
- During schema and API work, derive a versioned format from the reviewed interactions. Define the supported types, input bounds, source references, and readable fallbacks. Use the [archived tutorial schema](../archive/design/schema.json) as a starting reference.
- In the real app, reuse the renderer in chat, artifact previews, and saved artifacts. Check that different questions can produce different compositions, unsupported descriptions leave the answer readable, and interactive controls work with touch and keyboard on narrow and wide layouts. Save a generated artifact through the existing review flow.
