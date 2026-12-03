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
      if (!db.prepare("SELECT id FROM campus_metadata").get()) {
        const { places, ...metadata } = campusSchema.parse(
          JSON.parse(
            readFileSync(
              fileURLToPath(new URL("data/campus.json", serverRoot)),
              "utf8",
            ),
          ),
        );
        db.prepare("INSERT INTO campus_metadata VALUES (1,?)").run(
          JSON.stringify(metadata),
        );
        const insert = db.prepare("INSERT INTO places VALUES (?,?,?)");
        places.forEach((place, index) =>
          insert.run(place.id, index, JSON.stringify(place)),
        );
      }
    }).immediate();
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
