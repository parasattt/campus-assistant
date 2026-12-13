import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import supertest from "supertest";
import { answerSchema, campusSchema, campusTools } from "@sdu/shared";
import { buildApp } from "../apps/server/src/app";
import { parseEnv } from "../apps/server/src/env";

const clientId = "test.apps.googleusercontent.com";
const config = parseEnv({
  NODE_ENV: "test",
  GOOGLE_CLIENT_ID: clientId,
  DATABASE_PATH: ":memory:",
});
const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(closers.splice(0).map((close) => close()));
});

async function http(appConfig = config) {
  const verify = vi.fn(async (token: string, audience: string) => {
    const emails: Record<string, string> = {
      sub: "student@learn.sdu.edu.kz",
      gmail: "test@gmail.com",
      lookalike: "test@evilsdu.edu.kz",
      suffix: "test@sdu.edu.kz.evil.com",
      b: "b@sdu.edu.kz",
      user: "user@sdu.edu.kz",
    };
    return {
      sub: token,
      aud: token === "audience" ? "another-client" : audience,
      email: emails[token] ?? "a@sdu.edu.kz",
      email_verified: token !== "unverified",
      hd: token === "hd" ? "sdu.edu.kz.evil.com" : undefined,
    };
  });
  const app = await buildApp(appConfig, verify, null);
  await app.ready();
  closers.push(() => app.close());
  return {
    app,
    verify,
    request: supertest(app.server),
    agent: () => supertest.agent(app.server),
  };
}

type Agent = ReturnType<Awaited<ReturnType<typeof http>>["agent"]>;
async function signIn(agent: Agent, credential: string) {
  const me = await agent.get("/api/v1/me").expect(200);
  return agent
    .post("/api/v1/auth/google")
    .set("x-csrf-token", me.body.csrf)
    .send({ credential });
}

it("serves HTML, JavaScript and API JSON explicitly as UTF-8", async () => {
  const app = await buildApp(
    config,
    async () => undefined,
    fileURLToPath(new URL("../apps/web", import.meta.url)),
  );
  closers.push(() => app.close());

  const html = await app.inject("/");
  expect(html.statusCode).toBe(200);
  expect(html.headers["content-type"]).toBe("text/html; charset=utf-8");
  expect(html.body).toContain('<meta charset="utf-8">');

  const worker = await app.inject("/src/pwa/worker.js");
  expect(worker.statusCode).toBe(200);
  expect(worker.headers["content-type"]).toBe(
    "application/javascript; charset=utf-8",
  );

  const manifest = await app.inject("/public/manifest.webmanifest");
  expect(manifest.statusCode).toBe(200);
  expect(manifest.headers["content-type"]).toBe(
    "application/manifest+json; charset=utf-8",
  );

  const campus = await app.inject("/api/v1/campus");
  expect(campus.statusCode).toBe(200);
  expect(campus.headers["content-type"]).toBe(
    "application/json; charset=utf-8",
  );
  expect(campus.body).toContain(
    "SDU \u043a\u0456\u0442\u0430\u043f\u0445\u0430\u043d\u0430\u0441\u044b",
  );
});

describe("account sessions", () => {
  it("disables development authentication in production and marks cookies Secure", async () => {
    expect(() =>
      parseEnv({ NODE_ENV: "production", DEV_AUTH: "true" }),
    ).toThrow("DEV_AUTH");
    const app = await buildApp(
      { ...config, production: true },
      async () => undefined,
      null,
    );
    closers.push(() => app.close());
    const me = await app.inject("/api/v1/me");
    expect(String(me.headers["set-cookie"])).toMatch(
      /__Host-sdu-csrf=.*HttpOnly; Secure; SameSite=Lax/,
    );
  });
  it("verifies a valid student and accepts a university subdomain", async () => {
    const { agent, verify } = await http();
    const first = await signIn(agent(), "a");
    expect(first.status).toBe(200);
    expect(first.body.user.email).toBe("a@sdu.edu.kz");
    expect(String(first.headers["set-cookie"])).toMatch(
      /HttpOnly.*SameSite=Lax/,
    );
    expect(verify).toHaveBeenCalledWith("a", clientId);
    const sub = await signIn(agent(), "sub");
    expect(sub.status).toBe(200);
    expect(sub.body.user.email).toBe("student@learn.sdu.edu.kz");
  });
  it.each([
    ["audience", 401],
    ["unverified", 401],
    ["gmail", 403],
    ["lookalike", 403],
    ["suffix", 403],
    ["hd", 403],
  ])("rejects %s", async (token, status) => {
    const { agent } = await http();
    expect((await signIn(agent(), token)).status).toBe(status);
  });
  it("requires the CSRF token, expires sessions, and revokes a session on logout", async () => {
    const { agent, request } = await http();
    const a = agent();
    await a.post("/api/v1/auth/google").send({ credential: "a" }).expect(403);
    const login = await signIn(a, "a");
    const raw = String(login.headers["set-cookie"][0]).split(";")[0];
    await a.put("/api/v1/me/favorites").send(["D218"]).expect(403);
    await a
      .post("/api/v1/auth/logout")
      .set("x-csrf-token", login.body.csrf)
      .expect(200);
    await request.get("/api/v1/me/favorites").set("cookie", raw).expect(401);
    const next = await signIn(a, "a");
    const nextRaw = String(next.headers["set-cookie"][0]).split(";")[0];
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
    const me = await request
      .get("/api/v1/me")
      .set("cookie", nextRaw)
      .expect(200);
    expect(me.body.user).toBeNull();
  });
  it("rate-limits repeated authentication requests", async () => {
    const { agent } = await http();
    const a = agent();
    const me = await a.get("/api/v1/me").expect(200);
    for (let attempt = 0; attempt < 8; attempt++)
      await a
        .post("/api/v1/auth/google")
        .set("x-csrf-token", me.body.csrf)
        .send({ credential: "gmail" })
        .expect(403);
    await a
      .post("/api/v1/auth/google")
      .set("x-csrf-token", me.body.csrf)
      .send({ credential: "gmail" })
      .expect(429);
  });
  it("refuses development sign-in in production", () => {
    expect(() =>
      parseEnv({ DEV_AUTH: "true", NODE_ENV: "production" }),
    ).toThrow(/DEV_AUTH/);
  });
});

it("isolates favorites, turns and export, and supports setting, changing and removing feedback", async () => {
  const { agent } = await http();
  const a = agent(),
    b = agent();
  const sa = (await signIn(a, "a")).body.csrf,
    sb = (await signIn(b, "b")).body.csrf;
  const path = "/api/v1/me/chat-turns";
  const rate = (id: string) => path + "/" + id + "/feedback";
  const turn = {
    id: "turn-a",
    createdAt: 1000,
    question: "Where is D218?",
    answer: "In Block D",
    content: null,
    contextLocation: "D218",
  };
  await a
    .put("/api/v1/me/favorites")
    .set("x-csrf-token", sa)
    .send(["D218"])
    .expect(200, ["D218"]);
  await b.get("/api/v1/me/favorites").expect(200, []);
  await a.post(path).set("x-csrf-token", sa).send(turn).expect(201);
  await a.post(path).set("x-csrf-token", sa).send(turn).expect(200);
  await a
    .post(path)
    .set("x-csrf-token", sa)
    .send({ ...turn, answer: "Different" })
    .expect(409);
  await b.get(path).expect(200, []);
  await b
    .put(rate(turn.id))
    .set("x-csrf-token", sb)
    .send({ rating: "up" })
    .expect(404);
  await b
    .post(path)
    .set("x-csrf-token", sb)
    .send({ ...turn, id: "turn-b" })
    .expect(201);
  await b
    .put(rate("turn-b"))
    .set("x-csrf-token", sb)
    .send({ rating: "up" })
    .expect(204);
  for (const [rating, exported] of [
    ["up", "helpful"],
    ["down", "not_helpful"],
  ]) {
    await a
      .put(rate(turn.id))
      .set("x-csrf-token", sa)
      .send({ rating })
      .expect(204);
    const result = await a.get("/api/v1/feedback/export").expect(200);
    expect(result.body).toMatchObject({
      user: "a@sdu.edu.kz",
      items: [{ id: "turn-a", rating: exported }],
    });
    expect(result.body.items).toHaveLength(1);
  }
  await a.delete(rate(turn.id)).set("x-csrf-token", sa).expect(204);
  expect(
    (await a.get("/api/v1/feedback/export").expect(200)).body.items,
  ).toEqual([]);
  await a.delete(path).set("x-csrf-token", sa).expect(204);
  await a.get(path).expect(200, []);
  expect(
    (await b.get("/api/v1/feedback/export").expect(200)).body.items,
  ).toHaveLength(1);
});

it("serves seeded campus data and answers exactly like the offline assistant", async () => {
  const { request } = await http();
  await request.get("/api/v1/health").expect(200, { status: "ok" });
  const campus = campusSchema.parse(
    (await request.get("/api/v1/campus").expect(200)).body,
  );
  await request.get("/api/v1/places/D218").expect(
    200,
    campus.places.find((place) => place.id === "D218")!,
  );
  await request.get("/api/v1/floors").expect(200, campus.floors);
  await request.get("/api/v1/routes").expect(200, campus.links);
  await request.get("/api/v1/schedule").expect(200, campus.schedule);
  for (const [lang, first, second] of [
    ["en", "Where is D218?", "What floor is it on?"],
    ["ru", "Где D218?", "На каком этаже это?"],
    ["kk", "D218 қайда?", "Ол қай қабатта?"],
  ] as const) {
    const tool = campusTools(campus, lang);
    let focus: string | null = null;
    let here: string | null = null;
    for (const question of [first, second]) {
      const input = { lang, question, focus, here };
      const response = await request
        .post("/api/v1/assistant/ask")
        .send(input)
        .expect(200);
      const answer = answerSchema.parse(response.body);
      expect(answer).toEqual(tool.ask(input));
      focus = answer.focus;
      here = answer.here;
    }
  }
});

it("CLAR-QT1 asks clarifying questions over the API, resolves follow-ups, and persists clarify turns", async () => {
  const { agent, request } = await http();
  const first = answerSchema.parse(
    (
      await request
        .post("/api/v1/assistant/ask")
        .send({
          lang: "en",
          question: "How do I get to 201?",
          focus: null,
          here: null,
        })
        .expect(200)
    ).body,
  );
  expect(first.content?.kind).toBe("clarify");
  if (first.content?.kind !== "clarify") return;

  const second = answerSchema.parse(
    (
      await request
        .post("/api/v1/assistant/ask")
        .send({
          lang: "en",
          question: "Block F",
          focus: first.focus,
          here: first.here,
          clarification: first.content,
        })
        .expect(200)
    ).body,
  );
  expect(second.content).toMatchObject({ kind: "route", to: "F201" });

  const user = agent();
  const csrf = (await signIn(user, "a")).body.csrf;
  await user
    .post("/api/v1/me/chat-turns")
    .set("x-csrf-token", csrf)
    .send({
      id: "clarify-1",
      createdAt: 2000,
      question: "How do I get to 201?",
      answer: first.text,
      content: first.content,
      contextLocation: first.focus,
    })
    .expect(201);
  const saved = await user.get("/api/v1/me/chat-turns").expect(200);
  expect(saved.body).toEqual([
    expect.objectContaining({
      id: "clarify-1",
      content: first.content,
    }),
  ]);
});

it("MAP-QT1 serves 2D map geometry, floors, blocks, barrels, and multi-floor places", async () => {
  const { request } = await http();
  const floors = (await request.get("/api/v1/floors").expect(200)).body;
  expect(floors).toEqual([1, 2, 3]);

  const campus = campusSchema.parse(
    (await request.get("/api/v1/campus").expect(200)).body,
  );
  expect(campus.order).toEqual(["I", "H", "G", "F", "E", "D", "C", "A", "B"]);
  expect(Object.keys(campus.anchors).sort()).toEqual([
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
  ]);
  expect(Object.keys(campus.barrels).sort()).toEqual(["1", "2", "3", "4"]);

  for (const floor of [1, 2, 3]) {
    expect(
      campus.places.some(
        (place) =>
          place.b === "D" && place.f === floor && place.type !== "block",
      ),
    ).toBe(true);
  }

  const byId = Object.fromEntries(campus.places.map((p) => [p.id, p]));
  for (const block of ["D", "E", "F", "G"] as const) {
    for (const floor of [1, 2, 3]) {
      const r01 = byId[`${block}${floor}01`];
      const r05 = byId[`${block}${floor}05`];
      const r06 = byId[`${block}${floor}06`];
      const r10 = byId[`${block}${floor}10`];
      expect(r01?.pos && r05?.pos && r06?.pos && r10?.pos).toBeTruthy();
      expect(r01.pos![0]).toBeGreaterThan(r05.pos![0]);
      expect(r05.pos![0]).toBe(r06.pos![0]);
      expect(r01.pos![0]).toBe(r10.pos![0]);
      expect(r06.pos![1]).toBeLessThan(r05.pos![1]);
    }
  }

  expect(byId["H104"]).toBeUndefined();
  expect(byId["H103"].pos![0]).toBe(byId["H105"].pos![0]);
  expect(byId["H102"].pos![0]).toBe(byId["H106"].pos![0]);
  expect(byId["H101"].pos![0]).toBe(byId["H107"].pos![0]);
  for (const id of [
    "H204",
    "H205",
    "H206",
    "H207",
    "H208",
    "H304",
    "H305",
    "H306",
    "H307",
    "H308",
    "H01",
    "H02",
    "H03",
    "H109",
    "H110",
    "H111",
    "H209",
    "H210",
    "H211",
    "h-relax",
  ]) {
    expect(byId[id], id).toBeDefined();
    expect(byId[id].pos, id).toBeDefined();
  }
  expect(byId["h-relax"]).toMatchObject({
    b: "H",
    f: 3,
    hwing: 1,
    type: "service",
  });
  for (const [id, barrel] of [
    ["study-barrel-a", 1],
    ["study-barrel-b", 2],
    ["study-barrel-c", 3],
    ["study-barrel-d", 4],
  ] as const) {
    expect(byId[id], id).toMatchObject({
      f: 3,
      cat: "study",
      barrel,
      type: "service",
    });
  }

  // Block I: left wing mirrors Block H (1F 3x3, 2F/3F 3+5), right vertical wing (*09 top, *10/*11 dual-door), back entrance at corridor end
  expect(byId["I104"]).toBeUndefined();
  expect(byId["I103"].pos![0]).toBe(byId["I105"].pos![0]);
  expect(byId["I102"].pos![0]).toBe(byId["I106"].pos![0]);
  expect(byId["I101"].pos![0]).toBe(byId["I107"].pos![0]);
  for (const fl of [1, 2, 3]) {
    expect(byId[`I${fl}09`].pos![1]).toBeLessThan(byId[`I${fl}10`].pos![1]);
    expect(byId[`I${fl}10`].pos![1]).toBeLessThan(byId[`I${fl}11`].pos![1]);
    expect(byId[`I${fl}11`].pos![1]).toBeLessThan(byId[`I${fl}12`].pos![1]);
  }
  expect(byId["i-back"]).toMatchObject({
    b: "I",
    f: 1,
    type: "entrance",
    pos: [316, -112],
  });
});

describe("exam test account", () => {
  const examEnv = {
    NODE_ENV: "test",
    GOOGLE_CLIENT_ID: clientId,
    DATABASE_PATH: ":memory:",
    EXAM_EMAIL: "Commission.Test@sdu-navigator.example",
    EXAM_PASSWORD: "correct-horse-battery",
  } as const;
  const examConfig = parseEnv(examEnv);

  async function examLogin(
    agent: Agent,
    body: { email: string; password: string },
  ) {
    const me = await agent.get("/api/v1/me").expect(200);
    return agent
      .post("/api/v1/auth/exam")
      .set("x-csrf-token", me.body.csrf)
      .send(body);
  }

  it("does not exist unless both settings are present", async () => {
    const { agent } = await http();
    const a = agent();
    const me = await a.get("/api/v1/me").expect(200);
    expect(me.body.examAuth).toBe(false);
    await a
      .post("/api/v1/auth/exam")
      .set("x-csrf-token", me.body.csrf)
      .send({ email: "x@example.com", password: "whatever-password-1" })
      .expect(404);
  });

  it("signs in only the one fixed account and keeps its data separate", async () => {
    const { agent } = await http(examConfig);
    const a = agent();
    const me = await a.get("/api/v1/me").expect(200);
    expect(me.body.examAuth).toBe(true);
    const wrongPassword = await examLogin(a, {
      email: "commission.test@sdu-navigator.example",
      password: "wrong-password-value",
    });
    expect(wrongPassword.status).toBe(401);
    expect(
      (
        await examLogin(a, {
          email: "a@sdu.edu.kz",
          password: "correct-horse-battery",
        })
      ).status,
    ).toBe(401);
    expect((await examLogin(a, { email: "", password: "" })).status).toBe(401);
    await a.get("/api/v1/me/favorites").expect(401);

    const ok = await examLogin(a, {
      email: "  Commission.Test@SDU-Navigator.example ",
      password: "correct-horse-battery",
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe("commission.test@sdu-navigator.example");
    expect(String(ok.headers["set-cookie"])).toMatch(/HttpOnly.*SameSite=Lax/);
    await a
      .put("/api/v1/me/favorites")
      .set("x-csrf-token", ok.body.csrf)
      .send(["D218"])
      .expect(200);

    const student = agent();
    const studentLogin = await signIn(student, "a");
    expect(studentLogin.status).toBe(200);
    expect(
      (await student.get("/api/v1/me/favorites").expect(200)).body,
    ).toEqual([]);
  });

  it("keeps the exam account separate from a Google account with the same email", async () => {
    const { agent } = await http(
      parseEnv({
        ...examEnv,
        EXAM_EMAIL: "user@sdu.edu.kz",
        EXAM_PASSWORD: "correct-horse-battery",
      }),
    );
    const judge = agent();
    const ok = await examLogin(judge, {
      email: "user@sdu.edu.kz",
      password: "correct-horse-battery",
    });
    expect(ok.status).toBe(200);
    await judge
      .put("/api/v1/me/favorites")
      .set("x-csrf-token", ok.body.csrf)
      .send(["D218"])
      .expect(200);

    const student = agent();
    const google = await signIn(student, "user");
    expect(google.status).toBe(200);
    expect(google.body.user.email).toBe("user@sdu.edu.kz");
    expect(
      (await student.get("/api/v1/me/favorites").expect(200)).body,
    ).toEqual([]);
    expect((await judge.get("/api/v1/me/favorites").expect(200)).body).toEqual([
      "D218",
    ]);
  });

  it("requires the CSRF token", async () => {
    const { agent } = await http(examConfig);
    await agent()
      .post("/api/v1/auth/exam")
      .send({
        email: "commission.test@sdu-navigator.example",
        password: "correct-horse-battery",
      })
      .expect(403);
  });

  it("rate-limits repeated attempts", async () => {
    const { agent } = await http(examConfig);
    const a = agent();
    for (let attempt = 0; attempt < 8; attempt++)
      expect(
        (
          await examLogin(a, {
            email: "commission.test@sdu-navigator.example",
            password: "wrong-password-value",
          })
        ).status,
      ).toBe(401);
    expect(
      (
        await examLogin(a, {
          email: "commission.test@sdu-navigator.example",
          password: "correct-horse-battery",
        })
      ).status,
    ).toBe(429);
  });

  it("validates its settings", () => {
    const base = { NODE_ENV: "production" as const };
    expect(parseEnv(base).examLogin).toBeNull();
    expect(
      parseEnv({ ...base, EXAM_EMAIL: "", EXAM_PASSWORD: "" }).examLogin,
    ).toBeNull();
    expect(
      parseEnv({ ...base, ...examEnv, NODE_ENV: "production" }).examLogin,
    ).toEqual({
      email: "commission.test@sdu-navigator.example",
      password: "correct-horse-battery",
    });
    expect(() => parseEnv({ ...base, EXAM_EMAIL: "t@example.com" })).toThrow(
      /together/,
    );
    expect(() =>
      parseEnv({ ...base, EXAM_PASSWORD: "a-long-enough-password" }),
    ).toThrow(/together/);
    expect(() =>
      parseEnv({
        ...base,
        EXAM_EMAIL: "t@example.com",
        EXAM_PASSWORD: "short",
      }),
    ).toThrow(/16 characters/);
    expect(
      parseEnv({
        ...base,
        EXAM_EMAIL: "User@SDU.edu.kz",
        EXAM_PASSWORD: "a-long-enough-password",
      }).examLogin?.email,
    ).toBe("user@sdu.edu.kz");
    expect(() =>
      parseEnv({
        ...base,
        DEV_AUTH: "true",
        ...examEnv,
        NODE_ENV: "production",
      }),
    ).toThrow(/DEV_AUTH/);
  });
});
