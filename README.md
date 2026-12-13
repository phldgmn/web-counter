# Wildlife Track

Touch counter for animal sightings (Bun + Hono + SQLite, Svelte 5 SPA).

    cp .env.example .env   # set SESSION_SECRET (>=32 chars)
    bun install
    bun run dev:server & bun run dev:web

`bun run typecheck && bun run test && bun run build` before pushing. Cookies are `Secure` only when `NODE_ENV=production`.

Bookmark URL: `https://<host>/#pin=<PIN>&profile=<Name>` logs in and opens that profile (the fragment never reaches the server).
