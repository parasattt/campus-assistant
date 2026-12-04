import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app";
import { parseEnv } from "./env";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const env = resolve(root, ".env");
if (existsSync(env)) process.loadEnvFile(env);
const config = parseEnv(process.env);
const databasePath = resolve(root, config.databasePath);
const webRoot = resolve(root, "apps/web/dist");
const app = await buildApp(
  { ...config, databasePath },
  null,
  existsSync(webRoot) ? webRoot : null,
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    void app.close();
  });
await app.listen({ host: config.host, port: config.port });
