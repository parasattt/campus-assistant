import { z } from "zod";
import {
  contentSchema,
  turnSchema,
  type Session,
  type Turn,
} from "@sdu/shared";
import { NetworkError, RequestError, type Api } from "../api/client";

export const guestFavoritesKey = "sdunav.favorites";
export const guestChatKey = "sdunav.chatHistory.v1";

const legacyGuestTurn = turnSchema.extend({
  id: z.string().min(1),
  question: z.string(),
  answer: z.string(),
  content: z.json().optional(),
});

export function readGuestTurns(): Turn[] {
  const raw = localStorage.getItem(guestChatKey);
  if (raw === null) return [];
  const seen = new Set<string>();
  return z
    .array(z.json())
    .parse(JSON.parse(raw))
    .flatMap((value) => {
      const result = legacyGuestTurn.safeParse(value);
      if (!result.success || seen.has(result.data.id)) return [];
      seen.add(result.data.id);
      return [
        {
          ...result.data,
          content: contentSchema.safeParse(result.data.content).data ?? null,
        },
      ];
    });
}

export function readGuestFavorites(): string[] {
  const raw = localStorage.getItem(guestFavoritesKey);
  return raw === null
    ? []
    : [
        ...new Set(
          z
            .array(z.json())
            .parse(JSON.parse(raw))
            .filter((id): id is string => typeof id === "string"),
        ),
      ];
}

export async function restoreSession(api: Api): Promise<Session | null> {
  try {
    return await api.session();
  } catch (error) {
    if (
      error instanceof NetworkError ||
      error instanceof SyntaxError ||
      error instanceof z.ZodError ||
      (error instanceof RequestError &&
        (error.status === 401 || error.status >= 500))
    ) {
      console.warn("Session unavailable", error);
      return null;
    }
    throw error;
  }
}
