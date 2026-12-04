import type Database from "better-sqlite3";
import {
  favoritesSchema,
  turnSchema,
  type Rating,
  type Turn,
} from "@sdu/shared";
import { z } from "zod";

const identitySchema = z.object({ subject: z.string(), email: z.email() });
export type Identity = z.infer<typeof identitySchema>;
const chatRow = z.object({
  data: z.string(),
  feedback: z.enum(["up", "down"]).nullable(),
  feedback_at: z.number().nullable(),
});

export function accountsRepository(db: Database.Database) {
  const startSession = db.transaction(
    (
      user: Identity,
      digest: string,
      previous: string,
      now: number,
      expiry: number,
    ) => {
      db.prepare(
        "DELETE FROM sessions WHERE digest = ? OR expires_at <= ?",
      ).run(previous, now);
      db.prepare(
        "INSERT INTO accounts VALUES (?,?) ON CONFLICT(subject) DO UPDATE SET email=excluded.email",
      ).run(user.subject, user.email);
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
        digest,
        user.subject,
        expiry,
      );
    },
  );
  function findSession(digest: string, now: number): Identity | null {
    const row = db
      .prepare(
        "SELECT accounts.subject,email FROM accounts JOIN sessions USING(subject) WHERE digest=? AND expires_at>?",
      )
      .get(digest, now);
    return row ? identitySchema.parse(row) : null;
  }
  function endSession(digest: string) {
    db.prepare("DELETE FROM sessions WHERE digest=?").run(digest);
  }
  function favorites(subject: string) {
    return favoritesSchema.parse(
      db
        .prepare(
          "SELECT place_id FROM favorites WHERE subject=? ORDER BY sort_order",
        )
        .pluck()
        .all(subject),
    );
  }
  const replaceFavorites = db.transaction(
    (subject: string, ids: readonly string[]) => {
      db.prepare("DELETE FROM favorites WHERE subject=?").run(subject);
      const insert = db.prepare("INSERT INTO favorites VALUES (?,?,?)");
      ids.forEach((id, index) => insert.run(subject, id, index));
    },
  );
  function turns(subject: string): Turn[] {
    return db
      .prepare(
        "SELECT data,feedback,feedback_at FROM chat_turns WHERE subject=? ORDER BY rowid",
      )
      .all(subject)
      .map((value) => {
        const row = chatRow.parse(value);
        return turnSchema.parse({
          ...JSON.parse(row.data),
          feedback: row.feedback ?? undefined,
          feedbackAt: row.feedback_at ?? undefined,
        });
      });
  }
  const addTurn = db.transaction(
    (subject: string, turn: Turn): "created" | "existing" | "conflict" => {
      const data = JSON.stringify(turn);
      const changes = db
        .prepare(
          "INSERT INTO chat_turns (subject,id,data) VALUES (?,?,?) ON CONFLICT(subject,id) DO NOTHING",
        )
        .run(subject, turn.id, data).changes;
      if (changes === 1) return "created";
      const existing = db
        .prepare("SELECT data FROM chat_turns WHERE subject=? AND id=?")
        .pluck()
        .get(subject, turn.id);
      return existing === data ? "existing" : "conflict";
    },
  );
  function deleteTurns(subject: string) {
    db.prepare("DELETE FROM chat_turns WHERE subject=?").run(subject);
  }
  function updateFeedback(
    subject: string,
    id: string,
    rating: Rating | null,
    at: number | null,
  ): boolean {
    return (
      db
        .prepare(
          "UPDATE chat_turns SET feedback=?,feedback_at=? WHERE subject=? AND id=?",
        )
        .run(rating, at, subject, id).changes === 1
    );
  }
  return {
    startSession,
    findSession,
    endSession,
    favorites,
    replaceFavorites,
    turns,
    addTurn,
    deleteTurns,
    updateFeedback,
  };
}
