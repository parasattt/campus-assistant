import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
  plugins: [
    {
      name: "navigator-dev-utf8",
      configureServer(server) {
        server.middlewares.use((_request, response, next) => {
          const setHeader = response.setHeader;
          response.setHeader = function (name, value) {
            if (
              name.toLowerCase() === "content-type" &&
              typeof value === "string" &&
              /^(?:text\/(?:html|javascript)|application\/(?:javascript|(?:manifest\+)?json))$/i.test(
                value,
              )
            ) {
              return setHeader.call(this, name, value + "; charset=utf-8");
            }
            return setHeader.call(this, name, value);
          };
          next();
        });
      },
    },
    {
      name: "navigator-offline-shell",
      apply: "build",
      generateBundle: {
        order: "post",
        handler(_options, bundle) {
          const manifest = readFileSync(
            new URL("./public/manifest.webmanifest", import.meta.url),
          );
          const logo = readFileSync(
            new URL("./public/sdu.png", import.meta.url),
          );
          const worker = readFileSync(
            new URL("./src/pwa/worker.js", import.meta.url),
            "utf8",
          );
          const assets = [
            ...Object.keys(bundle)
              .sort()
              .map((file) => "/" + file),
            "/manifest.webmanifest",
            "/sdu.png",
            "/icon-192.png",
            "/icon-512.png",
          ];
          const hash = createHash("sha256")
            .update(JSON.stringify(assets))
            .update(worker)
            .update(manifest)
            .update(logo);
          for (const icon of ["icon-192.png", "icon-512.png"])
            hash.update(
              readFileSync(new URL("./public/" + icon, import.meta.url)),
            );
          for (const entry of Object.values(bundle)) {
            hash.update(entry.type === "asset" ? entry.source : entry.code);
          }
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: `self.SDU_SHELL = ${JSON.stringify({ hash: hash.digest("hex").slice(0, 16), assets })}\n${worker}`,
          });
        },
      },
    },
  ],
});
