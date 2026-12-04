import type Database from "better-sqlite3";
import { campusSchema, placeSchema } from "@sdu/shared";
import { z } from "zod";

const row = z.object({ data: z.string() });
export function campusRepository(db: Database.Database) {
  const list = db.prepare("SELECT data FROM places ORDER BY sort_order");
  const find = db.prepare("SELECT data FROM places WHERE id = ?");
  const metadata = db.prepare("SELECT data FROM campus_metadata WHERE id = 1");
  function campus() {
    return campusSchema.parse({
      ...JSON.parse(row.parse(metadata.get()).data),
      places: list.all().map((value) => JSON.parse(row.parse(value).data)),
    });
  }
  function place(id: string) {
    const result = find.get(id);
    return result
      ? placeSchema.parse(JSON.parse(row.parse(result).data))
      : null;
  }
  return { campus, place };
}
