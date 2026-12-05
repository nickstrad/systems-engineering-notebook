# R3 · Owner access

Sol builds. Astra reviews. The controlling agent commits. Docker app adapters are R4.

Provision one Better Auth email/password account through an explicit local bootstrap. Use Better Auth's own password handling. Configure runtime to refuse public registration. Require the owner session before every workspace request or model call. Gate the client, preserve the intended destination after sign-in, and clear cached private data on sign-out. Document environment configuration without real credentials.

Playwright uses the real auth boundary with temporary SQLite, fake credentials and deterministic AI. Check denied direct reads, closed public signup, bad and good login, reload, sign-out, and the existing work in additional authenticated browser contexts. Check representative phone and desktop layouts. Does not send real API requests to the model provider.
