# SDU Navigator v2

Vite serves the browser app in development and Fastify serves the API and built app together. SQLite runs the SQL migrations and imports the campus seed at startup. The schedule is the original demo lesson.

## Run locally

1. Install Node.js 20.19 or later with npm. Node.js 22 LTS is used by the Docker image. Install your platform's native build tools if npm needs to compile SQLite.
2. From the project root, run `npm install`.
3. Copy `.env.example` to `.env`. Set `AUTH_DOMAIN` to the verified university email domain and fill in `GOOGLE_CLIENT_ID` after completing the steps below. You must confirm the real student email domain with SDU.
4. Run `npm run dev`. Open `http://localhost:5173`. Vite proxies `/api` to Fastify on port 3000. Keep that backend port or update the Vite proxy to match it.
5. For a local production-build preview, run `npm run build`, then `npm run start -w @sdu/server` and open `http://localhost:3000`. The built app registers the service worker on localhost and HTTPS, and saves the campus dataset to browser storage after the first successful request.

`npm run lint`, `npm run typecheck`, and `npm test` verify the workspace. The tests use an in-memory SQLite database, a stub for Google verification, and a jsdom browser. The API contract is in `apps/server/openapi.yaml`.

## Google Identity Services setup

You must do these steps yourself in Google Cloud using an account with permission to manage the OAuth project.

1. Open Google Cloud Console and select or create a project. Open **Google Auth Platform** and configure the app's branding and audience. Add authorized testers if the app is in testing and Google requires testers for your audience.
2. Under **Clients**, create an **OAuth client ID** of application type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:5173` for Vite and `http://localhost:3000` for the local built app or Docker. Add the exact HTTPS origin when using an HTTPS hostname. Origins consist of scheme, host and port, with no path. The popup credential callback does not use a redirect URL.
4. Copy the Web client ID ending in `.apps.googleusercontent.com` into `GOOGLE_CLIENT_ID` in `.env`. The GIS button uses the public client ID and the server verifies that same audience. A client secret is unnecessary.
5. Confirm `AUTH_DOMAIN` with SDU and restart the server. Open Account and use the Google button with a verified university account. Email and hosted-domain claims are checked on the server.

A university Google Workspace administrator may block third-party apps. If the administrator cannot authorize the client, the documented fallback is an email one-time-code login using a university mailbox. That alternative is outside this implementation.

For a local account test without Google configuration, set `DEV_AUTH=true`. The Account view will show a development sign-in form. Production refuses to start with this setting. Browser sessions and account data are stored server-side. Existing guest favorites, turns and ratings remain on the device. Legacy demo accounts used email-scoped browser keys and are separate from verified Google identities.

## Test account for evaluators (optional)

Set `EXAM_EMAIL` and `EXAM_PASSWORD` in the server environment to add one fixed email-and-password account next to Google sign-in. It is meant for exam evaluators. Both values must be set together, the password needs at least 16 characters. Keep both values in the server environment and out of version control. When either value is empty, the sign-in route does not exist and the form is hidden. Remove both values after the exam. The account is separate from every Google account and keeps its own favorites and chat history.

## Optional language-model help (Groq)

Set `GROQ_API_KEY` in the server's `.env` and restart the server to enable intent classification for questions the rules cannot understand. The campus rule engine still writes every answer. See [Groq setup, limits, and privacy](docs/GROQ.md).

## Docker

1. Complete the OAuth and domain setup above. Put `GOOGLE_CLIENT_ID` and `AUTH_DOMAIN` in `.env`.
2. From the project root, run `docker compose up --build`.
3. Open `http://localhost:3000`. If you use another hostname, serve it over HTTPS so the browser can set the production Secure cookies, and authorize that exact origin in Google Cloud.
4. Run `docker compose down` to stop the app. The named `navigator-data` volume holds SQLite.

Kazakh strings were machine-written and need a native speaker's review. Browser speech depends on installed local voices.
