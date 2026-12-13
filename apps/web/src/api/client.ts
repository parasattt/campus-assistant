import { z } from "zod";
import {
  answerSchema,
  campusSchema,
  favoritesSchema,
  newTurnSchema,
  sessionSchema,
  turnSchema,
  type AskInput,
  type Rating,
  type Turn,
} from "@sdu/shared";

export class RequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

export class NetworkError extends Error {}

export function createApi() {
  let csrf: string | null = null;
  async function request(
    path: string,
    method: string,
    body: object | null,
  ): Promise<Response> {
    const headers = new Headers();
    if (body) headers.set("content-type", "application/json");
    if (method !== "GET" && csrf) headers.set("x-csrf-token", csrf);
    let response: Response;
    try {
      response = await fetch("/api/v1" + path, {
        method,
        headers,
        credentials: "same-origin",
        cache: "no-store",
        body: body ? JSON.stringify(body) : null,
      });
    } catch (error) {
      throw new NetworkError("Could not reach " + path, { cause: error });
    }
    if (!response.ok) {
      const raw = await response.text();
      let message = raw;
      try {
        const parsed = z
          .object({ error: z.object({ message: z.string() }) })
          .safeParse(JSON.parse(raw));
        message = parsed.data?.error.message ?? raw;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
      throw new RequestError(
        response.status,
        path,
        message || `HTTP ${response.status}`,
      );
    }
    return response;
  }

  async function session(path: string, method: string, body: object | null) {
    const response = await request(path, method, body);
    const result = sessionSchema.parse(await response.json());
    csrf = result.csrf;
    return result;
  }

  return {
    session: () => session("/me", "GET", null),
    google: (credential: string) =>
      session("/auth/google", "POST", { credential }),
    devSignIn: (email: string) => session("/auth/dev", "POST", { email }),
    examSignIn: (email: string, password: string) =>
      session("/auth/exam", "POST", { email, password }),
    logout: () => session("/auth/logout", "POST", null),
    campus: async () =>
      campusSchema.parse(await (await request("/campus", "GET", null)).json()),
    ask: async (input: AskInput) =>
      answerSchema.parse(
        await (await request("/assistant/ask", "POST", input)).json(),
      ),
    favorites: async () =>
      favoritesSchema.parse(
        await (await request("/me/favorites", "GET", null)).json(),
      ),
    saveFavorites: async (ids: string[]) =>
      favoritesSchema.parse(
        await (await request("/me/favorites", "PUT", ids)).json(),
      ),
    turns: async () =>
      z
        .array(turnSchema)
        .parse(await (await request("/me/chat-turns", "GET", null)).json()),
    saveTurn: async (turn: Turn) =>
      newTurnSchema.parse(
        await (await request("/me/chat-turns", "POST", turn)).json(),
      ),
    setFeedback: async (id: string, rating: Rating) => {
      await request(
        `/me/chat-turns/${encodeURIComponent(id)}/feedback`,
        "PUT",
        { rating },
      );
    },
    removeFeedback: async (id: string) => {
      await request(
        `/me/chat-turns/${encodeURIComponent(id)}/feedback`,
        "DELETE",
        null,
      );
    },
    exportFeedback: async () =>
      (await request("/feedback/export", "GET", null)).blob(),
  };
}
export type Api = ReturnType<typeof createApi>;
