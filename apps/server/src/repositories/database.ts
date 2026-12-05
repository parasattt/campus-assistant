import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { campusSchema } from "@sdu/shared";
import { serverRoot } from "../paths";

export function openDatabase(path: string): Database.Database {
  const db = new Database(path);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    const directory = new URL("migrations/", serverRoot);
    const files = readdirSync(directory)
      .filter((file) => /^\d+_.+\.sql$/.test(file))
      .sort();
    db.transaction(() => {
      const version = Number(db.pragma("user_version", { simple: true }));
      for (const file of files) {
        const next = Number(file.split("_")[0]);
        if (next <= version) continue;
        db.exec(readFileSync(new URL(file, directory), "utf8"));
        db.pragma("user_version = " + next);
      }
      const { places, ...metadata } = campusSchema.parse(
        JSON.parse(
          readFileSync(
            fileURLToPath(new URL("data/campus.json", serverRoot)),
            "utf8",
          ),
        ),
      );
      db.prepare(
        "INSERT INTO campus_metadata (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data",
      ).run(JSON.stringify(metadata));
      db.prepare("UPDATE places SET sort_order = -1 - sort_order").run();
      const upsert = db.prepare(
        "INSERT INTO places (id, sort_order, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET sort_order = excluded.sort_order, data = excluded.data",
      );
      places.forEach((place, index) =>
        upsert.run(place.id, index, JSON.stringify(place)),
      );
    }).immediate();
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
