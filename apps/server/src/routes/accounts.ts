import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  favoritesSchema,
  feedbackExport,
  newTurnSchema,
  ratingSchema,
} from "@sdu/shared";
import { z } from "zod";
import type { accountsRepository, Identity } from "../repositories/accounts";
import type { campusRepository } from "../repositories/campus";
import type { Config } from "../env";
import { ApiError } from "../errors";
import {
  digest,
  randomToken,
  sameSecret,
  validCsrf,
  validToken,
  verifyStudent,
  type TokenVerifier,
} from "../services/auth";

export function registerAccounts(
  app: FastifyInstance,
  repo: ReturnType<typeof accountsRepository>,
  campus: ReturnType<typeof campusRepository>,
  config: Config,
  verify: TokenVerifier,
) {
  const sessionName = config.production ? "__Host-sdu-session" : "sdu-session";
  const csrfName = config.production ? "__Host-sdu-csrf" : "sdu-csrf";
  const ttl = 7 * 24 * 60 * 60;
  const options = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.production,
  };
  const authRate = {
    config: { rateLimit: { max: 8, timeWindow: "1 minute" } },
  };

  function sessionDigest(request: FastifyRequest) {
    const token = request.cookies[sessionName];
    return validToken(token) ? digest(token) : "";
  }
  function currentUser(request: FastifyRequest): Identity | null {
    return repo.findSession(sessionDigest(request), Date.now());
  }
  function user(request: FastifyRequest): Identity {
    const account = currentUser(request);
    if (!account)
      throw new ApiError(
        401,
        "SESSION_REQUIRED",
        "Sign in to access account data",
      );
    return account;
  }
  function sessionResponse(
    reply: FastifyReply,
    identity: Identity | null,
    csrf: string,
  ) {
    reply.setCookie(csrfName, csrf, options);
    return {
      user: identity ? { email: identity.email } : null,
      csrf,
      googleClientId: config.googleClientId,
      devAuth: config.devAuth,
      examAuth: config.examLogin !== null,
    };
  }
  function signIn(
    request: FastifyRequest,
    reply: FastifyReply,
    identity: Identity,
  ) {
    const token = randomToken();
    const now = Date.now();
    repo.startSession(
      identity,
      digest(token),
      sessionDigest(request),
      now,
      now + ttl * 1000,
    );
    reply.setCookie(sessionName, token, { ...options, maxAge: ttl });
    return sessionResponse(reply, identity, randomToken());
  }

  app.addHook("preHandler", async (request) => {
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.routeOptions.url !== "/api/v1/assistant/ask" &&
      !validCsrf(request.cookies[csrfName], request.headers["x-csrf-token"])
    ) {
      throw new ApiError(
        403,
        "CSRF_INVALID",
        "Refresh the session and send its CSRF token with the request",
      );
    }
  });
  app.get("/me", (request, reply) => {
    const csrf = request.cookies[csrfName];
    return sessionResponse(
      reply,
      currentUser(request),
      validToken(csrf) ? csrf : randomToken(),
    );
  });
  app.post("/auth/google", authRate, async (request, reply) => {
    if (!config.googleClientId)
      throw new ApiError(
        503,
        "GOOGLE_NOT_CONFIGURED",
        "Set GOOGLE_CLIENT_ID on the server",
      );
    const { credential } = z
      .object({ credential: z.string().min(1).max(12000) })
      .parse(request.body);
    return signIn(
      request,
      reply,
      await verifyStudent(
        verify,
        credential,
        config.googleClientId,
        config.authDomain,
      ),
    );
  });
  if (config.devAuth)
    app.post("/auth/dev", authRate, (request, reply) => {
      const { email } = z.object({ email: z.email() }).parse(request.body);
      const lower = email.toLowerCase();
      const domain = lower.split("@")[1];
      if (
        domain !== config.authDomain &&
        !domain.endsWith("." + config.authDomain)
      ) {
        throw new ApiError(
          403,
          "STUDENT_DOMAIN_REQUIRED",
          `Use an account from ${config.authDomain}`,
        );
      }
      return signIn(request, reply, { subject: "dev:" + lower, email: lower });
    });
  const exam = config.examLogin;
  // One fixed account for evaluators. The route does not exist unless
  // EXAM_EMAIL and EXAM_PASSWORD are both set.
  if (exam)
    app.post("/auth/exam", authRate, (request, reply) => {
      const body = z
        .object({ email: z.string().max(254), password: z.string().max(256) })
        .safeParse(request.body);
      const emailOk = sameSecret(
        body.success ? body.data.email.trim().toLowerCase() : "",
        exam.email,
      );
      const passwordOk = sameSecret(
        body.success ? body.data.password : "",
        exam.password,
      );
      if (!body.success || !emailOk || !passwordOk)
        throw new ApiError(
          401,
          "EXAM_LOGIN_INVALID",
          "Wrong email or password",
        );
      return signIn(request, reply, {
        subject: "exam:" + exam.email,
        email: exam.email,
      });
    });
  app.post("/auth/logout", authRate, (request, reply) => {
    repo.endSession(sessionDigest(request));
    reply.clearCookie(sessionName, options);
    return sessionResponse(reply, null, randomToken());
  });
  app.get("/me/favorites", (request) => repo.favorites(user(request).subject));
  app.put("/me/favorites", (request) => {
    const subject = user(request).subject;
    const ids = [...new Set(favoritesSchema.parse(request.body))];
    const missing = ids.find((id) => !campus.place(id));
    if (missing)
      throw new ApiError(
        422,
        "PLACE_NOT_FOUND",
        `No campus place with ID ${missing}`,
      );
    repo.replaceFavorites(subject, ids);
    return ids;
  });
  app.get("/me/chat-turns", (request) => repo.turns(user(request).subject));
  app.post("/me/chat-turns", (request, reply) => {
    const subject = user(request).subject;
    const turn = newTurnSchema.parse(request.body);
    const result = repo.addTurn(subject, turn);
    if (result === "conflict")
      throw new ApiError(
        409,
        "TURN_EXISTS",
        "A turn with this ID already exists",
      );
    return reply.code(result === "created" ? 201 : 200).send(turn);
  });
  app.delete("/me/chat-turns", async (request, reply) => {
    repo.deleteTurns(user(request).subject);
    return reply.code(204).send();
  });
  function feedbackTarget(request: FastifyRequest) {
    return {
      subject: user(request).subject,
      id: z.object({ id: z.string() }).parse(request.params).id,
    };
  }
  app.put("/me/chat-turns/:id/feedback", (request, reply) => {
    const { subject, id } = feedbackTarget(request);
    const { rating } = z.object({ rating: ratingSchema }).parse(request.body);
    if (!repo.updateFeedback(subject, id, rating, Date.now()))
      throw new ApiError(
        404,
        "TURN_NOT_FOUND",
        "No chat turn with this ID in your account",
      );
    return reply.code(204).send();
  });
  app.delete("/me/chat-turns/:id/feedback", (request, reply) => {
    const { subject, id } = feedbackTarget(request);
    if (!repo.updateFeedback(subject, id, null, null))
      throw new ApiError(
        404,
        "TURN_NOT_FOUND",
        "No chat turn with this ID in your account",
      );
    return reply.code(204).send();
  });
  app.get("/feedback/export", (request, reply) => {
    const identity = user(request);
    reply.header(
      "content-disposition",
      'attachment; filename="sdunav-feedback.json"',
    );
    return feedbackExport(
      repo.turns(identity.subject),
      identity.email,
      Date.now(),
    );
  });
}
