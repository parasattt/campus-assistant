import { describe, expect, it } from "vitest";
import en from "../packages/shared/src/i18n/en.json";
import ru from "../packages/shared/src/i18n/ru.json";
import kk from "../packages/shared/src/i18n/kk.json";
import { expectCleanText } from "./mojibake";

const locales: Record<"en" | "ru" | "kk", Record<string, string | string[]>> = {
  en,
  ru,
  kk,
};

describe.each(Object.entries(locales))(
  "%s translations",
  (lang, dictionary) => {
    it("matches the English keys and value shapes with no empty strings", () => {
      expect(Object.keys(dictionary).sort()).toEqual(Object.keys(en).sort());

      for (const [key, source] of Object.entries(en)) {
        const value = dictionary[key];
        expect(Array.isArray(value), key).toBe(Array.isArray(source));
        if (Array.isArray(value)) {
          expect(value, key).toHaveLength(source.length);
          expect(value.length, key).toBeGreaterThan(0);
        }

        for (const text of Array.isArray(value) ? value : [value]) {
          expect(text.trim(), key).not.toBe("");
        }
      }
    });

    it("contains no mojibake, replacement characters or question marks inside words", () => {
      for (const [key, value] of Object.entries(dictionary)) {
        for (const text of Array.isArray(value) ? value : [value]) {
          const label = lang + "." + key;
          expectCleanText(text, label);
        }
      }
    });
  },
);

it.each(["ru", "kk"] as const)(
  "%s values contain a Cyrillic letter unless they are a brand name or number",
  (lang) => {
    for (const [key, value] of Object.entries(locales[lang])) {
      for (const text of Array.isArray(value) ? value : [value]) {
        if (key === "chip_wifi" && text === "Wi-Fi") continue;
        if (/^\p{Nd}+(?:[.,]\p{Nd}+)?$/u.test(text)) continue;
        expect(text, key).toMatch(/(?=\p{L})\p{Script=Cyrillic}/u);
      }
    }
  },
);
