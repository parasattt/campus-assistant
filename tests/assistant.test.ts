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
        question: "route to I999",
        focus: null,
        contentKind: null,
      },
      {
        question: "route to I110",
        focus: "I110",
        contentKind: "route",
        to: "I110",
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

describe("CLAR-QT1 clarifying questions for ambiguous queries", () => {
  it.each([
    ["en", "Where is 201?", "Block F", "F201"],
    ["ru", "Где 201?", "Блок F", "F201"],
    ["kk", "201 қайда?", "F блогы", "F201"],
  ] as const)(
    "asks which block for ambiguous %s room number and resolves typed block reply",
    (lang, ambiguous, reply, expectedId) => {
      const tools = campusTools(campus, lang);
      const first = answerSchema.parse(
        tools.ask({ question: ambiguous, lang, focus: null, here: null }),
      );
      expect(first.focus).toBeNull();
      expect(first.content?.kind).toBe("clarify");
      if (first.content?.kind !== "clarify") return;
      expect(first.content.options.map((o) => o.id)).toEqual(
        expect.arrayContaining(["D201", "E201", "F201", "G201", "I201"]),
      );

      // Every generated option query resolves cleanly without re-clarifying
      for (const opt of first.content.options) {
        const picked = answerSchema.parse(
          tools.ask({ question: opt.query, lang, focus: null, here: null }),
        );
        expect(picked.content?.kind).toBe("places");
        expect(picked.focus).toBe(opt.id);
      }

      // Typing the block resolves the pending clarification
      const resolved = answerSchema.parse(
        tools.ask({
          question: reply,
          lang,
          focus: first.focus,
          here: first.here,
          clarification: first.content,
        }),
      );
      expect(resolved.content?.kind).toBe("places");
      expect(resolved.focus).toBe(expectedId);
    },
  );

  it("clarifies ambiguous route start/end instead of guessing and narrows multi-step replies", () => {
    const tools = campusTools(campus, "en");

    // Ambiguous route destination: room number without block
    const routeAsk = answerSchema.parse(
      tools.ask({
        question: "How do I get to 201?",
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(routeAsk.content?.kind).toBe("clarify");
    if (routeAsk.content?.kind !== "clarify") return;
    const routed = answerSchema.parse(
      tools.ask({
        question: "F",
        lang: "en",
        focus: null,
        here: null,
        clarification: routeAsk.content,
      }),
    );
    expect(routed.content).toMatchObject({
      kind: "route",
      from: "c-entrance",
      to: "F201",
    });

    // Ambiguous route start: "From 201 to library"
    const startAsk = answerSchema.parse(
      tools.ask({
        question: "From 201 to library",
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(startAsk.content?.kind).toBe("clarify");
    if (startAsk.content?.kind !== "clarify") return;
    const fromE201 = answerSchema.parse(
      tools.ask({
        question: "2",
        lang: "en",
        focus: null,
        here: null,
        clarification: startAsk.content,
      }),
    );
    expect(fromE201.content).toMatchObject({
      kind: "route",
      from: "E201",
      to: "b-lib",
    });

    // Multi-step narrowing: 5 canteens -> 3rd floor (2 canteens) -> Block F
    const canteenAsk = answerSchema.parse(
      tools.ask({
        question: "Route to canteen",
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(canteenAsk.content?.kind).toBe("clarify");
    if (canteenAsk.content?.kind !== "clarify") return;
    const narrowed = answerSchema.parse(
      tools.ask({
        question: "3rd floor",
        lang: "en",
        focus: null,
        here: null,
        clarification: canteenAsk.content,
      }),
    );
    expect(narrowed.content?.kind).toBe("clarify");
    if (narrowed.content?.kind !== "clarify") return;
    expect(narrowed.content.options.map((o) => o.id)).toEqual([
      "e-canteen3",
      "f-canteen3",
    ]);
    const finalRoute = answerSchema.parse(
      tools.ask({
        question: "Block F",
        lang: "en",
        focus: null,
        here: null,
        clarification: narrowed.content,
      }),
    );
    expect(finalRoute.content).toMatchObject({
      kind: "route",
      to: "f-canteen3",
    });
  });

  it("clarifies ambiguous named places, two-place inputs, and vague queries without breaking specific ones", () => {
    const tools = campusTools(campus, "en");

    // Ambiguous named place: "Where is red?" -> reply "coffee" -> Red Coffee
    const red = answerSchema.parse(
      tools.ask({
        question: "Where is red?",
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(red.content?.kind).toBe("clarify");
    if (red.content?.kind !== "clarify") return;
    const redCoffee = answerSchema.parse(
      tools.ask({
        question: "coffee",
        lang: "en",
        focus: null,
        here: null,
        clarification: red.content,
      }),
    );
    expect(redCoffee.content).toMatchObject({
      kind: "places",
      items: [expect.objectContaining({ id: "e-redcoffee" })],
    });

    // Topic change while clarification is pending answers the new question
    const topicChange = answerSchema.parse(
      tools.ask({
        question: "Where is D218?",
        lang: "en",
        focus: null,
        here: null,
        clarification: red.content,
      }),
    );
    expect(topicChange.focus).toBe("D218");

    // Two explicit rooms without route preposition
    const pair = answerSchema.parse(
      tools.ask({ question: "D218 F201", lang: "en", focus: null, here: null }),
    );
    expect(pair.content?.kind).toBe("clarify");
    if (pair.content?.kind !== "clarify") return;
    expect(pair.content.options).toHaveLength(4);
    const pairRoute = answerSchema.parse(
      tools.ask({
        question: pair.content.options[0].query,
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(pairRoute.content).toMatchObject({
      kind: "route",
      from: "D218",
      to: "F201",
    });

    // Generic / vague queries ask for clarification
    for (const vague of [
      "classroom",
      "block",
      "2nd floor",
      "route",
      "where?",
    ]) {
      const res = answerSchema.parse(
        tools.ask({ question: vague, lang: "en", focus: null, here: null }),
      );
      expect(res.content?.kind, vague).toBe("clarify");
    }

    // Specific queries resolve directly without clarification
    const eng = answerSchema.parse(
      tools.ask({
        question: "Where is engineering faculty?",
        lang: "en",
        focus: null,
        here: null,
      }),
    );
    expect(eng.content?.kind).toBe("places");
    expect(eng.focus).toBe("blk-F");

    const backKk = campusTools(campus, "kk").ask({
      question: "Артқы кіреберіс қайда?",
      lang: "kk",
      focus: null,
      here: null,
    });
    expect(backKk.content?.kind).toBe("clarify");
    if (backKk.content?.kind === "clarify") {
      for (const opt of backKk.content.options) {
        const picked = campusTools(campus, "kk").ask({
          question: opt.query,
          lang: "kk",
          focus: null,
          here: null,
        });
        expect(picked.content?.kind).toBe("places");
        expect(picked.focus).toBe(opt.id);
      }
    }
  });
});
