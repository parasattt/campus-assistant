import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { build } from "vite";
import { expect } from "vitest";
import { campusSchema } from "@sdu/shared";

export const legacyHtml = readFileSync(
  new URL("../../SDU_Navigator.html", import.meta.url),
  "utf8",
);
export const campus = campusSchema.parse(
  JSON.parse(
    readFileSync(
      new URL("../apps/server/data/campus.json", import.meta.url),
      "utf8",
    ),
  ),
);

export function browser(
  html: string,
  setup: (window: JSDOM["window"]) => void,
) {
  const errors: Error[] = [];
  const console = new VirtualConsole();
  console.on("jsdomError", (error) => errors.push(error));
  console.on("error", (message: string, error: Error) =>
    errors.push(
      error instanceof Error
        ? error
        : new Error(String(message), { cause: error }),
    ),
  );
  const { window } = new JSDOM(html, {
    url: "http://localhost:5173",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      window.matchMedia = (media) =>
        Object.assign(new window.EventTarget(), {
          media,
          matches: false,
          onchange: null,
          addListener() {},
          removeListener() {},
        });
      window.HTMLElement.prototype.scrollIntoView = () => {};
      setup(window);
    },
  });
  return { window, errors };
}

let bundle: Promise<string> | undefined;
async function browserCode() {
  const root = fileURLToPath(new URL("../apps/web", import.meta.url));
  const result = await build({
    root,
    configFile: root + "/vite.config.ts",
    logLevel: "silent",
    build: { write: false },
  });
  if (!("output" in result)) throw new Error("Expected one browser bundle");
  const entry = result.output.find(
    (output) => output.type === "chunk" && output.isEntry,
  );
  if (!entry || entry.type !== "chunk")
    throw new Error("The Vite browser entry is missing");
  return entry.code;
}
type Fetch = (path: string, init: RequestInit) => Promise<Response>;
export async function bootV2(fetch: Fetch, localState: Record<string, string>) {
  const html = readFileSync(
    new URL("../apps/web/index.html", import.meta.url),
    "utf8",
  );
  bundle ??= browserCode();
  const code = await bundle;
  const dom = browser(html, (window) => {
    window.fetch = fetch as typeof window.fetch;
    window.Headers = Headers;
    for (const [key, value] of Object.entries(localState))
      window.localStorage.setItem(key, value);
  });
  dom.window.eval(code);
  try {
    await until(
      () =>
        dom.window.document.body.dataset.navigatorReady === "true" ||
        dom.errors.length > 0,
    );
    expect(dom.errors).toEqual([]);
  } catch (error) {
    dom.window.close();
    throw error;
  }
  return dom;
}
export async function until(condition: () => boolean, timeout = 3000) {
  const deadline = Date.now() + timeout;
  while (!condition() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 15));
  expect(condition()).toBe(true);
}
export const versions = [
  ["legacy", async () => browser(legacyHtml, () => {})],
  [
    "v2",
    async () =>
      bootV2(async (path) => {
        if (path === "/api/v1/campus") return Response.json(campus);
        if (path === "/api/v1/me")
          return Response.json({
            user: null,
            csrf: "a".repeat(64),
            googleClientId: null,
            devAuth: false,
          });
        throw new TypeError("Offline assistant fixture");
      }, {}),
  ],
] as const;
