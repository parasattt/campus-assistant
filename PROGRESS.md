# Progress

| Stage | Done | Next |
| --- | --- | --- |
| 1 | Legacy inventory, plan, OpenAPI contract and characterization cases | Use the inventory for device checks |
| 2 | npm workspaces, strict TypeScript, shared schemas, translations, search, routing and assistant | Maintain the old/new assistant cases when changing behavior |
| 3 | Fastify server, SQL migration, SQLite seed and versioned campus and assistant API | Confirm the demo campus data with SDU before treating it as authoritative |
| 4 | Google token verification, cookie sessions, CSRF, rate limiting and development sign-in | Configure the Google OAuth client and test a real student account |
| 5 | Account-owned favorites, turns, feedback and JSON export | Account isolation and repeat-write tests passed |
| 6 | Modular Vite app, offline campus data, install manifest and shell worker | Verify installation and mobile gestures on devices |
| 7 | Localized feedback and account screens, parity tests and Sprint 6 browser scenarios | Review Kazakh wording with a native speaker |
| 8 | Compiled Node server, Docker files, README and final checks | Build and start the image in the intended Docker environment |

## How to run

From the project root, run `npm install` and `npm run dev`. The web app runs at `http://localhost:5173`. To preview the built app, run `npm run build` and `npm run start -w @sdu/server`, then open `http://localhost:3000`. See the README for Google Cloud and Docker setup.

## Assumptions and differences

- The supplied HTML is the behavioral reference. The referenced legacy service worker file was absent. v2 ships its own worker for the built app.
- The schedule is the original demo lesson. Google setup and confirmation of the real university email domain require SDU access.
- Compatible guest browser keys are retained. Legacy email-scoped demo account data stays separate from verified Google accounts.
- The app uses system font fallbacks in place of the original external font request. The light and dark palettes carry over.
- When an already open account loses its connection, unsynced replies stay in that tab's memory and sync on reconnect. A refresh before reconnecting can lose those replies.
- Server TypeScript is bundled before startup so the runtime uses Node directly.

## Verification

```text
npm run lint       exit 0
npm run typecheck  exit 0
npm run build      exit 0
docker compose config -q  exit 0
```

```text
 ✓ tests/characterization.test.ts (8 tests) 24709ms
 ✓ tests/web.test.ts (6 tests) 27850ms
 ✓ tests/assistant.test.ts (5 tests) 2904ms
 ✓ tests/server.test.ts (13 tests) 2088ms

 Test Files  4 passed (4)
      Tests  32 passed (32)
   Duration  53.62s
```

The compiled server started on loopback and returned HTTP 200 for the app, API health route, service worker and all seven shell assets. The worker's fetch handler left `/api/v1/me` untouched. Real Google sign-in, desktop and phone browser behavior, PWA installation, live speech playback and Docker container startup remain unverified.
