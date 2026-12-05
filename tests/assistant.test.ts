import { describe, expect, it } from "vitest";
import {
  answerSchema,
  campusTools,
  detectLanguage,
  type Answer,
  type AskInput,
} from "@sdu/shared";
import { campus } from "./fixtures";

type Step = {
  question: string;
  text?: string | RegExp;
  focus?: string | null;
  here?: string | null;
  contentKind?: "places" | "route" | null;
  from?: string;
  to?: string;
  firstItemId?: string;
};

const scenarios: {
  name: string;
  lang: AskInput["lang"];
  steps: Step[];
}[] = [
  {
    name: "en multi-turn conversation",
    lang: "en",
    steps: [
      {
        question: "Where is D218?",
        focus: "D218",
        here: null,
        contentKind: "places",
        firstItemId: "D218",
      },
      {
        question: "What floor is it on?",
        text: "A2 (D218) is on the 2nd floor in Block D.",
        focus: "D218",
        here: null,
      },
      {
        question: "Which building is that?",
        text: "A2 (D218) is in Block D.",
        focus: "D218",
        here: null,
      },
      {
        question: "From F201",
        focus: "D218",
        here: "F201",
        contentKind: "route",
        from: "F201",
        to: "D218",
      },
      {
        question: "From there to G102",
        focus: "G102",
        here: "D218",
        contentKind: "route",
        from: "D218",
        to: "G102",
      },
      {
        question: "Where is it?",
        text: "G102: Block G · 1st floor.",
        focus: "G102",
        here: "D218",
      },
      {
        question: "Coffee nearby",
        here: "D218",
        contentKind: "places",
      },
      {
        question: "Where is it?",
        here: "D218",
      },
      {
        question: "Where can I print?",
        text: /no verified printing station/i,
        contentKind: null,
      },
      {
        question: "Hello",
        text: /^Hi!/,
        contentKind: null,
      },
    ],
  },
  {
    name: "ru multi-turn conversation",
    lang: "ru",
    steps: [
      {
        question: "Где D218?",
        focus: "D218",
        here: null,
        contentKind: "places",
        firstItemId: "D218",
      },
      {
        question: "На каком этаже это?",
        text: "A2 (D218) находится здесь: Блок D, 2 этаж.",
        focus: "D218",
      },
      {
        question: "В каком блоке это?",
        text: "A2 (D218) находится здесь: Блок D.",
        focus: "D218",
      },
      {
        question: "из F201",
        focus: "D218",
        here: "F201",
        contentKind: "route",
        from: "F201",
        to: "D218",
      },
      {
        question: "оттуда до G102",
        focus: "G102",
        here: "D218",
        contentKind: "route",
        from: "D218",
        to: "G102",
      },
      {
        question: "Где это?",
        text: "G102 находится здесь: Блок G · 1 этаж.",
        focus: "G102",
        here: "D218",
      },
      {
        question: "кофе поблизости",
        here: "D218",
        contentKind: "places",
      },
      {
        question: "Где это?",
        here: "D218",
      },
      {
        question: "Где принтер?",
        contentKind: null,
      },
    ],
  },
  {
    name: "kk multi-turn conversation",
    lang: "kk",
    steps: [
      {
        question: "D218 қайда?",
        focus: "D218",
        here: null,
        contentKind: "places",
        firstItemId: "D218",
      },
      {
        question: "Ол қай қабатта?",
        text: "A2 (D218) орналасқан жер: D блогы, 2-қабат.",
        focus: "D218",
      },
      {
        question: "Ол қай блокта?",
        text: "A2 (D218) орналасқан блок: D блогы.",
        focus: "D218",
      },
      {
        question: "Ол қайда?",
        text: "A2 (D218) орналасқан жер: D блогы · 2-қабат.",
        focus: "D218",
      },
      {
        question: "F201-ден",
        focus: "D218",
        here: "F201",
        contentKind: "route",
        from: "F201",
        to: "D218",
      },
      {
        question: "Одан G102",
        focus: "G102",
        here: "D218",
        contentKind: "route",
        from: "D218",
        to: "G102",
      },
      {
        question: "Сәлем",
        contentKind: null,
      },
    ],
  },
  {
    name: "en route and context edge cases",
    lang: "en",
    steps: [
      {
        question: "From c-entrance to H01",
        focus: "H01",
        here: "c-entrance",
        contentKind: "route",
        from: "c-entrance",
        to: "H01",
      },
      {
        question: "route to I110",
        focus: null,
        contentKind: null,
      },
      {
        question: "D218 to D218",
        focus: "D218",
        text: "Here it is:",
        contentKind: "places",
        firstItemId: "D218",
      },
      {
        question: "F201 → D218",
        focus: "D218",
        here: "F201",
        contentKind: "route",
        from: "F201",
        to: "D218",
      },
      {
        question: "What floor?",
        text: "A2 (D218) is on the 2nd floor in Block D.",
        focus: "D218",
      },
      {
        question: "Where is D218?",
        focus: "D218",
        contentKind: "places",
        firstItemId: "D218",
      },
      {
        question: "From Z999 to it?",
        text: /Z999/i,
        contentKind: null,
      },
      {
        question: "What floor is G102?",
        text: "Here it is:",
        focus: "G102",
        contentKind: "places",
        firstItemId: "G102",
      },
    ],
  },
];

describe("shared assistant behavior", () => {
  it.each(scenarios)(
    "handles $name and keeps deterministic multi-turn state",
    ({ lang, steps }) => {
      const tools = campusTools(campus, lang);
      let focus: string | null = null;
      let here: string | null = null;
      for (const step of steps) {
        const input: AskInput = { question: step.question, lang, focus, here };
        const actual: Answer = answerSchema.parse(tools.ask(input));
        expect(tools.ask(input), step.question).toEqual(actual);
        if (typeof step.text === "string") {
          expect(actual.text, step.question).toBe(step.text);
        } else if (step.text instanceof RegExp) {
          expect(actual.text, step.question).toMatch(step.text);
        }
        if (step.focus !== undefined) {
          expect(actual.focus, step.question).toBe(step.focus);
        }
        if (step.here !== undefined) {
          expect(actual.here, step.question).toBe(step.here);
        }
        if (step.contentKind === null) {
          expect(actual.content, step.question).toBeNull();
        } else if (step.contentKind !== undefined) {
          expect(actual.content?.kind, step.question).toBe(step.contentKind);
        }
        if (step.firstItemId !== undefined) {
          expect(actual.content, step.question).toMatchObject({
            kind: "places",
            items: expect.arrayContaining([
              expect.objectContaining({ id: step.firstItemId }),
            ]),
          });
        }
        if (step.from !== undefined || step.to !== undefined) {
          expect(actual.content, step.question).toMatchObject({
            kind: "route",
            ...(step.from ? { from: step.from } : {}),
            ...(step.to ? { to: step.to } : {}),
          });
        }
        ({ focus, here } = actual);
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
