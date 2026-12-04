import { defineConfig } from "vite";

export default defineConfig({
  build: { ssr: "src/main.ts", target: "node20", sourcemap: true },
  ssr: { noExternal: ["@sdu/shared"] },
});
