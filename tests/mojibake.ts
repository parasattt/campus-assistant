import { expect } from "vitest";

// UTF-8 uses D0–D3 to start Cyrillic characters. Windows-1251 reads
// those bytes as Р, С, Т and У, and displays each continuation byte too.
const continuation = new TextDecoder("windows-1251").decode(
  Uint8Array.from({ length: 64 }, (_, index) => 0x80 + index),
);
const unexpectedContinuation = continuation.replace(
  /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/gu,
  "",
);
const windows1251Mojibake = new RegExp(
  `[РСТУ][${unexpectedContinuation}]|(?:[РСТУ][${continuation}]){2}|[РС]["“”](?=[РСТУ])|\u0432\u0402`,
  "u",
);
const westernMojibake =
  /[ÐÑÒÓ][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/u;
const damagedWord = /\uFFFD|\p{L}\?+\p{L}/u;

export function expectCleanText(text: string, label: string): void {
  expect(text, label).not.toMatch(windows1251Mojibake);
  expect(text, label).not.toMatch(westernMojibake);
  expect(text, label).not.toMatch(damagedWord);
}
