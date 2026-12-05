import Fastify from "fastify";
import { z } from "zod";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import pino from "pino";
import { ZodError } from "zod";
import { ApiError } from "./errors";
import { type Config } from "./env";
import { accountsRepository } from "./repositories/accounts";
import { campusRepository } from "./repositories/campus";
import { openDatabase } from "./repositories/database";
import { registerCampus } from "./routes/campus";
import { registerAccounts } from "./routes/accounts";
import { googleVerifier, type TokenVerifier } from "./services/auth";
import { groqClient, type LlmClient } from "./services/llm";

export async function buildApp(
  config: Config,
  verifier: TokenVerifier | null,
  webRoot: string | null,
  llmOverride: LlmClient | null = null,
) {
  if (config.production && config.devAuth)
    throw new Error("DEV_AUTH must be false in production");
  const logger = pino({ level: verifier ? "silent" : "info" });
  const app = Fastify({ loggerInstance: logger });
  const db = openDatabase(config.databasePath);
  app.addHook("onClose", async () => {
    db.close();
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      });
    }
    if (error instanceof ApiError) {
      if (error.cause)
        request.log.warn(
          { code: error.code, route: request.routeOptions.url },
          "API operation failed",
        );
      return reply
        .code(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }
    const failure = z
      .object({
        statusCode: z.int().min(400).max(499),
        code: z.string().optional(),
        message: z.string(),
      })
      .safeParse(error);
    const status = failure.data?.statusCode ?? 500;
    if (status === 500)
      request.log.error(
        { err: error, route: request.routeOptions.url },
        "Request failed",
      );
    return reply.code(status).send({
      error: {
        code: failure.data?.code ?? "INTERNAL_ERROR",
        message:
          failure.data?.message ?? "The server could not complete the request",
      },
    });
  });
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({
      error: { code: "NOT_FOUND", message: "No resource matches this path" },
    }),
  );
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(
    async (api) => {
      api.addHook("onRequest", async (_request, reply) => {
        reply.header("cache-control", "no-store");
      });
      const campus = campusRepository(db);
      registerAccounts(
        api,
        accountsRepository(db),
        campus,
        config,
        verifier ?? googleVerifier(logger),
      );
      const llm =
        llmOverride ??
        (config.groqApiKey
          ? groqClient({ apiKey: config.groqApiKey, model: config.groqModel })
          : null);
      registerCampus(api, campus, llm);
    },
    { prefix: "/api/v1" },
  );
  if (webRoot) {
    app.addHook("onSend", async (_request, reply, payload) => {
      if (reply.getHeader("content-type") === "application/manifest+json")
        reply.type("application/manifest+json; charset=utf-8");
      return payload;
    });
    await app.register(fastifyStatic, {
      root: webRoot,
      setHeaders(response, path) {
        if (path.endsWith("index.html") || path.endsWith("sw.js"))
          response.setHeader("Cache-Control", "no-cache");
      },
    });
    app.get("/privacy", (_request, reply) => reply.sendFile("privacy.html"));
  }
  return app;
}
