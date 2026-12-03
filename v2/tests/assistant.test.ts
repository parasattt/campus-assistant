import { describe, expect, it } from "vitest";
import {
  campusTools,
  detectLanguage,
  type Answer,
  type AskInput,
} from "@sdu/shared";
import { campus, browser, legacyHtml } from "./fixtures";

const scenarios: {
  lang: AskInput["lang"];
  questions: (string | [question: string, localizedReply: string])[];
}[] = [
  {
    lang: "en",
    questions: [
      "Where is D218?",
      "What floor is it on?",
      "Which building is that?",
      "From F201",
      "From there to G102",
      "Where is it?",
      "Coffee nearby",
      "Where is it?",
      "Where can I print?",
      "Hello",
    ],
  },
  {
    lang: "ru",
    questions: [
      "Где D218?",
      ["На каком этаже это?", "A2 (D218) находится здесь: Блок D, 2 этаж."],
      ["В каком блоке это?", "A2 (D218) находится здесь: Блок D."],
      "из F201",
      "оттуда до G102",
      ["Где это?", "G102 находится здесь: Блок G · 1 этаж."],
      "кофе поблизости",
      "Где это?",
      "Где принтер?",
    ],
  },
  {
    lang: "kk",
    questions: [
      "D218 қайда?",
      ["Ол қай қабатта?", "A2 (D218) орналасқан жер: D блогы, 2-қабат."],
      ["Ол қай блокта?", "A2 (D218) орналасқан блок: D блогы."],
      ["Ол қайда?", "A2 (D218) орналасқан жер: D блогы · 2-қабат."],
      "F201-ден",
      "Одан G102",
      "Сәлем",
    ],
  },
  {
    lang: "en",
    questions: [
      "From c-entrance to H01",
      "route to I110",
      "D218 to D218",
      "F201 → D218",
      "What floor?",
      "Where is D218?",
      "From Z999 to it?",
      "What floor is G102?",
    ],
  },
];
describe("shared assistant characterization", () => {
  it.each(scenarios)(
    "preserves $lang assistant behavior and renders localized context replies",
    ({ lang, questions }) => {
      const html = legacyHtml.replace(
        /\}\)\(\);\s*<\/script>/,
        `
      window.legacyAnswer=(question,lang)=>{
        S.lang=lang;const a=ruleAnswer(question)||{text:t('bot_none')};
        S.chatFocus=chatFocusFromAnswer(question,a);
        return {text:a.text,content:a.content??null,focus:S.chatFocus,here:S.here};
      };
      })();</script>`,
      );
      const { window } = browser(html, () => {});
      const legacy = (
        window as typeof window & {
          legacyAnswer: (question: string, lang: string) => Answer;
        }
      ).legacyAnswer;
      try {
        const tools = campusTools(campus, lang);
        let focus: string | null = null;
        let here: string | null = null;
        for (const step of questions) {
          const [question, localizedReply] =
            typeof step === "string" ? [step] : step;
          const input: AskInput = { question, lang, focus, here };
          const actual: Answer = tools.ask(input);
          const expected = legacy(question, lang);
          expect(actual, question).toEqual({
            ...expected,
            text: localizedReply ?? expected.text,
          });
          expect(tools.ask(input)).toEqual(actual);
          ({ focus, here } = actual);
        }
      } finally {
        window.close();
      }
    },
  );
  it("detects browser language and finds routes through block branches", () => {
    expect(["kk-KZ", "RU-ru", "fr-FR"].map(detectLanguage)).toEqual([
      "kk",
      "ru",
      "en",
    ]);
    const tool = campusTools(campus, "en");
    expect(tool.search("д-218", 4)[0]?.id).toBe("D218");
    expect(tool.search("libary", 4)[0]?.id).toBe("b-lib");
    expect(
      tool.route(tool.search("A", 1)[0], tool.search("I", 1)[0]),
    ).toMatchObject({ path: ["A", "C", "D", "E", "F", "G", "H", "I"] });
  });
});
