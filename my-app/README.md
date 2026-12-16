# DnD Session Manager

A campaign manager for Dungeon Masters: campaigns, sessions, scenes with battle maps, NPCs, players, items, notes,
a player chat (rooms, images, reactions, date polls, spoiler-safe mentions) that players join with an invite link, and a "Share with AI" / "Import from AI" bridge to any AI chat. SvelteKit 2 + MongoDB, built with `adapter-node`.

## Develop

```sh
npm install
cp .env.example .env      # fill in MONGODB_URI, MONGODB_DB and JWT_SECRET
npm run dev               # http://localhost:5173
```

Without `RESEND_API_KEY`, password-reset links are printed in the dev server's terminal.

## Check and test

```sh
npm run check             # svelte-check (types + Svelte)
npm test                  # unit tests (AI import parser, context pack, map grid, token stacking)
npm run build && npm start   # in one terminal (http://localhost:3000)
npm run test:api          # in another: API end-to-end test against that server
```

`test:api` creates throw-away users (`…@example.test`) in the database from `.env` and deletes them afterwards.
CI (`.github/workflows/ci.yml`) runs all of this against a temporary MongoDB on every push and pull request.

## Deploy

The app is a plain Node server (`node build`) and needs MongoDB. Any host that runs Node 22 or a Docker image works
(Fly.io, Railway, Render, a VPS, …).

1. **Database:** create a *separate* production database (e.g. a MongoDB Atlas cluster), with its own user and password.
   Restrict network access to your host's IPs if the host has fixed IPs.
2. **Environment** (in the host's secret settings, never in git):
   `MONGODB_URI`, `MONGODB_DB`, a new `JWT_SECRET`, `ORIGIN=https://your-domain`, `BODY_SIZE_LIMIT=6M`,
   and for e-mail `RESEND_API_KEY` + `MAIL_FROM`. Behind a proxy also `ADDRESS_HEADER=X-Forwarded-For` and `XFF_DEPTH=1`.
3. **Run** with Docker:
   ```sh
   docker build -t dnd-session-manager .
   docker run --env-file .env.production -p 3000:3000 dnd-session-manager
   ```
   or without Docker: `npm ci && npm run build && npm prune --omit=dev && node build`.
4. **HTTPS:** serve it over HTTPS only (the host or a proxy such as Caddy/nginx terminates TLS).
   The session cookie is `Secure` and HSTS is sent automatically on HTTPS.
5. **Health check:** point the host / uptime monitor at `GET /api/health` (200 = app and database OK).
6. Indexes are created automatically on the first database connection.

### Operations

- `npm run backup` dumps every collection to `backups/<timestamp>/` (keep it private: it contains user data).
  `npm run backup -- --restore backups/<timestamp>` restores into an empty database. Also enable the host's own backups.
- `npm run cleanup:test-accounts` lists test/demo accounts (`Test@test.test`, `@example.test`); add `-- --yes` to delete them.
- Server errors are logged with an id (`[error ab12cd34]`) that is also shown to the user on the error page.

## Security notes

- Sessions are httpOnly, SameSite=Lax cookies (14 days, renewed while active). Scripts can use `Authorization: Bearer <token>` from `/api/login`.
- Cookie-authenticated changes from other sites are blocked (Origin / Sec-Fetch-Site check), plus a strict Content-Security-Policy.
- Sign-in, sign-up, password reset and similar endpoints are rate limited **in memory**; run one instance or move the limiter to a shared store.
- Passwords are hashed with bcrypt; reset links are single use, stored hashed and expire after an hour.
