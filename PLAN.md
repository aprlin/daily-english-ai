# Speaking Coach V2
Audit: v1.4 serves a browser journal from Node HTTP. app.js owns rendering and localStorage, learning-core and learning-memory manage local reviews and evidence. The server proxies structured AI calls. Four baseline test files pass. The bundled history is empty and there is no Sheets client.
1. Add an isolated speaking view alongside guided dialogue, library, material review and backup. Persist turns before requests and make the four time targets visible.
2. Drive turn boundaries in code. Let AI provide contextual follow-ups and separate evidence-based ratings. Defer dialogue corrections.
3. Fetch live Tracker rules, checkpoint and due items. Require explicit sync, validate source rows, atomically guard duplicate writes, verify by reading back. Preserve mastery and history.
4. Test transitions, failure/retry, scheduling, privacy boundaries and legacy behavior with synthetic data. Keep production Sheets read-only during development.
