# Local V1 constraints

Automated verification uses a temporary SQLite database, canned model replies, and loopback application traffic. The test environment must bypass local dotenv files and prevent selection of the live gateway adapter. A developer may choose the real server-side gateway adapter for manual use. `AI_API` or `AI_GATEWAY_API_KEY` is an ignored server environment setting. The proposed low-cost default is `google/gemini-2.5-flash-lite`.

The final Docker slice should attempt the local PostgreSQL and SeaweedFS path. The local Docker daemon and cached service images were available at kickoff. That observation does not establish that the adapters have passed their contract tests. Keep disposable SQLite for browser tests and a local fallback. Production targets Vercel, Neon, R2, and one Better Auth email/password account.
