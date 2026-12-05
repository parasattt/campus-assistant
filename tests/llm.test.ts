import { afterEach, describe, expect, it, vi } from "vitest";
import {
  campusSchema,
  campusTools,
  type AskInput,
  type Language,
} from "@sdu/shared";
import seed from "../apps/server/data/campus.json";
import { buildApp } from "../apps/server/src/app";
import { parseEnv } from "../apps/server/src/env";
import {
  createRewriter,
  groqClient,
  type LlmClient,
} from "../apps/server/src/services/llm";

const campus = campusSchema.parse(seed);
const english = campusTools(campus, "en");
const unclear = "xqzv blorp wumble";
const noIntent = {
  intent: "none",
  place: null,
  from: null,
  to: null,
  category: null,
};

function where(place: string) {
  return JSON.stringify({ ...noIntent, intent: "where", place });
}

function input(question: string, lang: Language): AskInput {
  return { question, lang, here: null, focus: null };
}

const config = parseEnv({ NODE_ENV: "test", DATABASE_PATH: ":memory:" });
const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

async function askEndpoint(client: LlmClient) {
  const app = await buildApp(config, async () => undefined, null, client);
  closers.push(() => app.close());
  return async (payload: AskInput) => {
    const reply = await app.inject({
      method: "POST",
      url: "/api/v1/assistant/ask",
      payload,
    });
    expect(reply.statusCode).toBe(200);
    return reply.json();
  };
}

describe("assistant endpoint with language-model help", () => {
  it("answers recognized questions without consulting the model", async () => {
    const client = vi.fn<LlmClient>().mockResolvedValue(null);
    const ask = await askEndpoint(client);
    const question = input("D101", "en");
    expect(await ask(question)).toEqual(english.ask(question));
    expect(client).not.toHaveBeenCalled();
  });

  it.each(["en", "ru", "kk"] as const)(
    "uses the campus answer in %s",
    async (lang) => {
      const client = vi.fn<LlmClient>().mockResolvedValue(where("blk-C"));
      const ask = await askEndpoint(client);
      const tools = campusTools(campus, lang);
      const question = input(unclear, lang);
      expect(tools.tryAsk(question)).toBeNull();
      expect(await ask(question)).toEqual(await ask(input("Block C", lang)));
      expect(client).toHaveBeenCalledTimes(1);
    },
  );

  it("resolves route endpoints through the rule engine", async () => {
    const client: LlmClient = async () =>
      JSON.stringify({
        ...noIntent,
        intent: "route",
        from: "blk-C",
        to: "D101",
      });
    const ask = await askEndpoint(client);
    expect(await ask(input(unclear, "en"))).toEqual(
      expect.objectContaining({
        content: expect.objectContaining({
          kind: "route",
          from: "blk-C",
          to: "D101",
        }),
      }),
    );
  });

  it("preserves the caller's location for nearest results", async () => {
    const client: LlmClient = async () =>
      JSON.stringify({ ...noIntent, intent: "nearest", category: "health" });
    const ask = await askEndpoint(client);
    const question = { ...input(unclear, "en"), here: "blk-F" };
    const expected = english.tryAsk({
      ...question,
      question: "nearest doctor",
    });
    expect(expected?.content?.kind).toBe("places");
    expect(await ask(question)).toEqual(expected);
  });

  it.each([
    ["invented place", where("made-up")],
    [
      "same route endpoints",
      JSON.stringify({
        ...noIntent,
        intent: "route",
        from: "D101",
        to: "D101",
      }),
    ],
    [
      "unknown category",
      JSON.stringify({ ...noIntent, intent: "nearest", category: "bank" }),
    ],
    ["none", JSON.stringify(noIntent)],
    ["wrong shape", JSON.stringify({ intent: "where", place: 101 })],
    ["missing fields", JSON.stringify({ intent: "where", place: "D101" })],
    ["null", null],
    ["non-JSON", "a sentence about D101"],
    ["invalid JSON", '{"intent":where}'],
  ] as const)(
    "returns the ordinary no-match answer for %s",
    async (_label, reply) => {
      const ask = await askEndpoint(async () => reply);
      const question = input(unclear, "en");
      expect(await ask(question)).toEqual(english.ask(question));
    },
  );

  it("returns the ordinary no-match answer if the client rejects", async () => {
    const ask = await askEndpoint(async () => {
      throw new Error("Client failed");
    });
    const question = input(unclear, "en");
    expect(await ask(question)).toEqual(english.ask(question));
  });

  it("accepts a fenced intent object and reuses the result for repeat questions", async () => {
    const client = vi
      .fn<LlmClient>()
      .mockResolvedValue(
        "Here it is:\n```json\n" + where("h-minicanteen") + "\n```",
      );
    const ask = await askEndpoint(client);
    const expected = english.ask(input("mini", "en"));
    expect(await ask(input(unclear, "en"))).toEqual(expected);
    expect(await ask(input(unclear.toUpperCase(), "en"))).toEqual(expected);
    expect(client).toHaveBeenCalledTimes(1);
  });
});

describe("intent rewriter", () => {
  it("keeps student text in the truncated user message and lists non-classroom places", async () => {
    const client = vi.fn<LlmClient>().mockResolvedValue(null);
    const rewriter = createRewriter(client, campus);
    const question = "unique-student-text".repeat(20);
    await rewriter.rewrite(question, "kk", "student");
    const [[system, user]] = client.mock.calls;
    expect(system.length).toBeLessThan(4000);
    expect(system).not.toContain("unique-student-text");
    for (const place of campus.places.filter(
      (place) => place.type !== "classroom",
    )) {
      expect(system).toContain(`${place.id} = ${english.nameOf(place)}`);
    }
    expect(user).toBe(`Language: kk\nQuestion: ${question.slice(0, 300)}`);
  });

  it.each(["en", "ru", "kk"] as const)(
    "can find every campus place in %s",
    async (lang) => {
      let time = 0;
      let placeId = "";
      const rewriter = createRewriter(async () => where(placeId), campus, {
        now: () => time,
      });
      const tools = campusTools(campus, lang);
      for (const place of campus.places) {
        time += 61_000;
        placeId = place.id;
        const rewrite = await rewriter.rewrite(
          `find ${placeId}`,
          lang,
          "student",
        );
        if (!rewrite) throw new Error(`No rewrite for ${placeId} in ${lang}`);
        const answer = tools.tryAsk(input(rewrite.question, lang));
        if (!answer)
          throw new Error(
            `Unrecognized rewrite for ${placeId} in ${lang}: ${rewrite.question}`,
          );
        expect(
          rewrite.verify(answer),
          `${placeId} in ${lang}: ${rewrite.question}`,
        ).toBe(true);
      }
    },
  );

  it("uses different TTLs for successful and null results", async () => {
    let time = 0;
    const client = vi
      .fn<LlmClient>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(where("D101"));
    const rewriter = createRewriter(client, campus, { now: () => time });
    expect(await rewriter.rewrite(unclear, "en", "student")).toBeNull();
    time = 299_999;
    expect(await rewriter.rewrite(unclear, "en", "student")).toBeNull();
    time = 300_000;
    expect(await rewriter.rewrite(unclear, "en", "student")).not.toBeNull();
    time += 3_599_999;
    expect(await rewriter.rewrite(unclear, "en", "student")).not.toBeNull();
    expect(client).toHaveBeenCalledTimes(2);
    time += 1;
    await rewriter.rewrite(unclear, "en", "student");
    expect(client).toHaveBeenCalledTimes(3);
  });

  it("limits a caller to eight model calls and recovers after 61 seconds", async () => {
    let time = 0;
    const client = vi.fn<LlmClient>().mockResolvedValue(where("D101"));
    const rewriter = createRewriter(client, campus, { now: () => time });
    for (let index = 0; index < 8; index++) {
      expect(
        await rewriter.rewrite(`question ${index}`, "en", "student"),
      ).not.toBeNull();
    }
    expect(await rewriter.rewrite(unclear, "en", "student")).toBeNull();
    expect(client).toHaveBeenCalledTimes(8);
    expect(
      await rewriter.rewrite("another question", "en", "another caller"),
    ).not.toBeNull();
    time += 61_000;
    expect(await rewriter.rewrite(unclear, "en", "student")).not.toBeNull();
    expect(client).toHaveBeenCalledTimes(10);
  });

  it("limits all callers to 25 model calls and recovers after 61 seconds", async () => {
    let time = 0;
    const client = vi.fn<LlmClient>().mockResolvedValue(where("D101"));
    const rewriter = createRewriter(client, campus, { now: () => time });
    for (let index = 0; index < 25; index++) {
      expect(
        await rewriter.rewrite(`question ${index}`, "en", `caller ${index}`),
      ).not.toBeNull();
    }
    expect(await rewriter.rewrite(unclear, "en", "another caller")).toBeNull();
    expect(client).toHaveBeenCalledTimes(25);
    time += 61_000;
    expect(
      await rewriter.rewrite(unclear, "en", "another caller"),
    ).not.toBeNull();
    expect(client).toHaveBeenCalledTimes(26);
  });
});

describe("Groq client", () => {
  const apiKey = "fake-key";
  const model = "openai/gpt-oss-20b";

  it("sends the requested completion and reads the first choice", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({
          choices: [
            { message: { content: "first", reasoning: "internal" } },
            { message: { content: "second" } },
          ],
        }),
      );
    const client = groqClient({ apiKey, model, fetchImpl });
    expect(await client("instructions", "student question")).toBe("first");
    const [[url, options]] = fetchImpl.mock.calls;
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(options).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer fake-key",
        "Content-Type": "application/json",
      },
      signal: expect.any(AbortSignal),
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      model,
      temperature: 0,
      max_completion_tokens: 600,
      messages: [
        { role: "system", content: "instructions" },
        { role: "user", content: "student question" },
      ],
    });
  });

  it.each([
    ["non-2xx", new Response("rejected", { status: 429 })],
    ["invalid JSON", new Response("not JSON")],
    [
      "unexpected body",
      Response.json({ choices: [{ message: { content: 1 } }] }),
    ],
    ["no choices", Response.json({ choices: [] })],
  ] as const)("returns null for %s", async (_label, response) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response);
    expect(
      await groqClient({ apiKey, model, fetchImpl })("system", "user"),
    ).toBeNull();
  });

  it("returns null on network failure", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Network failure"));
    expect(
      await groqClient({ apiKey, model, fetchImpl })("system", "user"),
    ).toBeNull();
  });

  it("aborts a slow request and returns null", async () => {
    const fetchImpl: typeof fetch = async (_url, options) => {
      const signal = options?.signal;
      if (!signal) throw new Error("Expected a timeout signal");
      return new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(
          () =>
            resolve(
              Response.json({ choices: [{ message: { content: "slow" } }] }),
            ),
          100,
        );
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(signal.reason);
          },
          { once: true },
        );
      });
    };
    const client = groqClient({ apiKey, model, fetchImpl, timeoutMs: 1 });
    expect(await client("system", "user")).toBeNull();
  });
});

it("defaults Groq to disabled and reads server overrides", () => {
  expect(parseEnv({})).toMatchObject({
    groqApiKey: null,
    groqModel: "openai/gpt-oss-20b",
  });
  expect(parseEnv({ GROQ_API_KEY: "" }).groqApiKey).toBeNull();
  expect(
    parseEnv({ GROQ_API_KEY: "fake-key", GROQ_MODEL: "custom-model" }),
  ).toMatchObject({
    groqApiKey: "fake-key",
    groqModel: "custom-model",
  });
});
