import en from "./en.json";
import ru from "./ru.json";
import kk from "./kk.json";
import type { Language } from "../models";

const dictionaries: Record<Language, Record<string, string | string[]>> = {
  en,
  ru,
  kk,
};

export function detectLanguage(locale: string): Language {
  const language = locale.toLowerCase();
  return language.startsWith("kk")
    ? "kk"
    : language.startsWith("ru")
      ? "ru"
      : "en";
}

export function translate(
  lang: Language,
  key: string,
  fields?: Record<string, string | number | undefined>,
): string {
  const value = dictionaries[lang][key] ?? en[key as keyof typeof en] ?? key;
  if (typeof value !== "string")
    throw new TypeError(`Translation ${key} is a list`);
  return fields
    ? value.replace(/\{([^{}]+)\}/g, (match, field: string) =>
        field in fields ? String(fields[field]) : match,
      )
    : value;
}

export function translatedList(lang: Language, key: string): readonly string[] {
  const value = dictionaries[lang][key];
  if (!Array.isArray(value))
    throw new TypeError(`Translation ${key} is not a list`);
  return value;
}
