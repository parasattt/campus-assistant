import { afterEach, describe, expect, it } from "vitest";
import { translate } from "@sdu/shared";
import { buildApp } from "../apps/server/src/app";
import { parseEnv } from "../apps/server/src/env";
import { bootV2, campus, until } from "./fixtures";
import { expectCleanText } from "./mojibake";

const cleanup: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const callback of cleanup.splice(0).reverse()) await callback();
});

async function testBrowser(extraEnv: Record<string, string> = {}) {
  const app = await buildApp(
    parseEnv({
      DEV_AUTH: "true",
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
      ...extraEnv,
    }),
    async () => undefined,
    null,
  );
  cleanup.push(() => app.close());
  const cookies = new Map<string, string>();
  let corrupted = false;
  let offline = false;
  const open = async (state: Record<string, string>) => {
    const result = await bootV2(async (path, init) => {
      if (offline) throw new TypeError("Offline");
      if (path === "/api/v1/me" && corrupted)
        return Response.json({ user: { email: "invalid" } });
      const headers = Object.fromEntries(new Headers(init.headers));
      headers.cookie = [...cookies]
        .map(([name, value]) => name + "=" + value)
        .join("; ");
      const method = init.method as "GET" | "POST" | "PUT" | "DELETE";
      const reply = await app.inject({
        url: path,
        method,
        headers,
        payload: typeof init.body === "string" ? init.body : undefined,
      });
      const raw = reply.headers["set-cookie"];
      for (const cookie of Array.isArray(raw)
        ? raw
        : raw
          ? [String(raw)]
          : []) {
        const segment = cookie.split(";")[0];
        const equals = segment.indexOf("=");
        cookies.set(segment.slice(0, equals), segment.slice(equals + 1));
      }
      return new Response(reply.statusCode === 204 ? null : reply.body, {
        status: reply.statusCode,
      });
    }, state);
    cleanup.push(() => result.window.close());
    return result;
  };
  return {
    open,
    corrupt: () => {
      corrupted = true;
    },
    disconnect: () => {
      offline = true;
    },
    reconnect: () => {
      offline = false;
    },
  };
}

type Browser = Awaited<ReturnType<typeof bootV2>>;
function click(browser: Browser, selector: string) {
  const button = browser.window.document.querySelector<Element>(selector);
  if (!button) throw new Error("Missing control " + selector);
  if (button instanceof browser.window.HTMLElement) button.click();
  else
    button.dispatchEvent(
      new browser.window.MouseEvent("click", { bubbles: true }),
    );
}
function submit(browser: Browser, form: string, input: string, value: string) {
  const d = browser.window.document;
  d.querySelector<HTMLInputElement>(input)!.value = value;
  d.querySelector(form)!.dispatchEvent(
    new browser.window.Event("submit", { bubbles: true, cancelable: true }),
  );
}
function state(browser: Browser): Record<string, string> {
  const storage = browser.window.localStorage;
  return Object.fromEntries(
    Array.from({ length: storage.length }, (_, index) => {
      const key = storage.key(index)!;
      return [key, storage.getItem(key)!];
    }),
  );
}
function visible(browser: Browser, selector: string): boolean {
  return (
    browser.window.document.querySelector<HTMLElement>(selector)?.hidden ===
    false
  );
}
function expectCleanDomText(browser: Browser, selector: string, lang: string) {
  const { window } = browser;
  const d = window.document;
  const root = d.querySelector(selector);
  const label = lang + " " + selector;
  expect(root, label).not.toBeNull();
  const walker = d.createTreeWalker(root!, window.NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("[hidden], script, style")) continue;
    const text = node.textContent ?? "";
    expectCleanText(text, label);
    parts.push(text);
  }
  const text = parts.join("").trim();
  expect(text, label).not.toBe("");
  expectCleanText(text, label);
}

const count = (browser: Browser) =>
  browser.window.document.querySelectorAll(".msg.me").length;
const up = '.msg.bot:last-child button[data-v="up"]';
const down = '.msg.bot:last-child button[data-v="down"]';
const exportButton = "#fb-export";
const pressed = (browser: Browser, selector: string) =>
  browser.window.document.querySelector(selector)?.getAttribute("aria-pressed");
const disabled = (browser: Browser) =>
  browser.window.document.querySelector<HTMLButtonElement>(exportButton)!
    .disabled;

describe("Sprint 6 browser scenarios", () => {
  it("AUTH-QT1 Given guest activity, when signing in and reloading, then account and guest saves stay separate", async () => {
    const test = await testBrowser();
    const guest = await test.open({
      "sdunav.favorites": '["D218"]',
      "sdunav.session": "{bad",
    });
    click(guest, '[data-tab="ask"]');
    submit(guest, "#askform", "#askq", "Where is D218?");
    await until(() => count(guest) === 1);
    click(guest, "#acctbtn");
    expect(visible(guest, "#loginform")).toBe(true);
    submit(guest, "#dev-auth", "#dev-email", "student@sdu.edu.kz");
    await until(() => visible(guest, "#acct-in") && count(guest) === 0);
    click(guest, '[data-tab="favorites"]');
    expect(
      guest.window.document.querySelector('#favorites [data-id="D218"]'),
    ).toBeNull();
    click(guest, '[data-tab="ask"]');
    submit(guest, "#askform", "#askq", "Where is F201?");
    await until(() => count(guest) === 1);
    const account = await test.open(state(guest));
    expect(visible(account, "#acct-in")).toBe(true);
    expect(
      account.window.document.querySelector(".msg.me")?.textContent,
    ).toContain("F201");
    click(account, "#acctbtn");
    click(account, '[data-act="signout"]');
    await until(
      () =>
        visible(account, "#loginform") &&
        account.window.document
          .querySelector(".msg.me")
          ?.textContent?.includes("D218") === true,
    );
    click(account, '[data-tab="favorites"]');
    expect(
      account.window.document.querySelector('#favorites [data-id="D218"]'),
    ).toBeTruthy();
    expect([...guest.errors, ...account.errors]).toEqual([]);
  });

  it("AUTH-QT1 Given a corrupted session response, when opening v2, then guest saves load", async () => {
    const test = await testBrowser();
    test.corrupt();
    const browser = await test.open({
      "sdunav.favorites": '["D218",null,"D218"]',
      "sdunav.chatHistory.v1": JSON.stringify([
        {
          id: "old-1",
          createdAt: 1000,
          question: "Old guest question",
          answer: "Old guest answer",
        },
      ]),
    });
    expect(count(browser)).toBe(1);
    click(browser, '[data-tab="favorites"]');
    expect(
      browser.window.document.querySelector('#favorites [data-id="D218"]'),
    ).toBeTruthy();
    expect(browser.errors).toEqual([]);
  });

  it.each([false, true])(
    "FDBK-QT1 Given a reply, when rating and reloading with signedIn=%s, then ratings persist, change and clear",
    async (signedIn) => {
      const test = await testBrowser();
      const browser = await test.open({});
      click(browser, "#acctbtn");
      if (signedIn) {
        submit(browser, "#dev-auth", "#dev-email", "student@sdu.edu.kz");
        await until(() => visible(browser, "#acct-in"));
      }
      expect(disabled(browser)).toBe(true);
      click(browser, '[data-tab="ask"]');
      expect(
        browser.window.document.querySelector(".msg.bot:first-child .fb-btn"),
      ).toBeNull();
      submit(browser, "#askform", "#askq", "Where is D218?");
      await until(() => count(browser) === 1);
      click(browser, up);
      await until(() => pressed(browser, up) === "true" && !disabled(browser));
      const reloaded = await test.open(state(browser));
      expect(pressed(reloaded, up)).toBe("true");
      expect(disabled(reloaded)).toBe(false);
      click(reloaded, down);
      await until(
        () =>
          pressed(reloaded, down) === "true" &&
          pressed(reloaded, up) === "false",
      );
      click(reloaded, down);
      await until(
        () => pressed(reloaded, down) === "false" && disabled(reloaded),
      );
      expect([...browser.errors, ...reloaded.errors]).toEqual([]);
    },
  );

  it("keeps an open account’s offline reply in memory and saves it when the connection returns", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    click(browser, "#acctbtn");
    submit(browser, "#dev-auth", "#dev-email", "student@sdu.edu.kz");
    await until(() => visible(browser, "#acct-in"));
    click(browser, '[data-tab="ask"]');
    test.disconnect();
    submit(browser, "#askform", "#askq", "Where is D218?");
    await until(() => count(browser) === 1);
    expect(state(browser)["sdunav.chatHistory.v1"]).toBeUndefined();
    expect(
      browser.window.document
        .querySelector("#chat-storage-status")
        ?.classList.contains("warn"),
    ).toBe(true);
    test.reconnect();
    browser.window.dispatchEvent(new browser.window.Event("online"));
    await until(
      () =>
        browser.window.document
          .querySelector("#chat-storage-status")
          ?.classList.contains("warn") === false,
    );
    const reloaded = await test.open(state(browser));
    expect(count(reloaded)).toBe(1);
  });

  it.each(["ru", "kk"] as const)(
    "shows the %s sync banner after development sign-in",
    async (lang) => {
      const test = await testBrowser();
      const browser = await test.open({});
      const d = browser.window.document;
      const selector = "#chat-storage-status";
      const guest = translate(lang, "chat_storage_info");
      const synced = translate(lang, "chat_synced");

      click(browser, `[data-lang="${lang}"]`);
      expect(d.documentElement.lang).toBe(lang);
      click(browser, '[data-tab="ask"]');
      expect(d.querySelector(selector)?.textContent).toBe(guest);

      click(browser, "#acctbtn");
      expect(visible(browser, "#dev-auth")).toBe(true);
      submit(browser, "#dev-auth", "#dev-email", "student@sdu.edu.kz");
      await until(() => visible(browser, "#acct-in"));
      click(browser, '[data-tab="ask"]');

      expect(visible(browser, "#v-ask")).toBe(true);
      expect(visible(browser, selector)).toBe(true);
      const status = d.querySelector(selector)!;
      expect(status.classList.contains("warn")).toBe(false);
      const text = status.textContent ?? "";
      expect(text).toBe(synced);
      expectCleanText(text, lang + ".chat_synced");
      expect(browser.errors).toEqual([]);
    },
  );

  it("signs in with the exam account and explains a wrong password", async () => {
    const email = "commission.test@sdu-navigator.example";
    const test = await testBrowser({
      EXAM_EMAIL: email,
      EXAM_PASSWORD: "correct-horse-battery",
    });
    const browser = await test.open({});
    const d = browser.window.document;
    click(browser, "#acctbtn");
    expect(visible(browser, "#exam-auth")).toBe(true);

    d.querySelector<HTMLInputElement>("#exam-password")!.value = "wrong";
    submit(browser, "#exam-auth", "#exam-email", email);
    await until(() => visible(browser, "#acct-err"));
    expect(d.querySelector("#acct-err")?.textContent).toContain(
      translate("en", "acct_err_exam"),
    );
    expect(visible(browser, "#acct-in")).toBe(false);

    d.querySelector<HTMLInputElement>("#exam-password")!.value =
      "correct-horse-battery";
    submit(browser, "#exam-auth", "#exam-email", email);
    await until(() => visible(browser, "#acct-in"));
    expect(visible(browser, "#exam-auth")).toBe(false);
    expect(d.querySelector("#acct-who")?.textContent).toContain(email);
    expect(browser.errors).toEqual([]);
  });

  it("hides the exam form when the exam account is not configured", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    click(browser, "#acctbtn");
    expect(visible(browser, "#exam-auth")).toBe(false);
  });

  it("renders clean DOM text across all pages and the navigation menu in each language", async () => {
    const test = await testBrowser();
    const browser = await test.open({ "sdunav.favorites": '["D218"]' });
    const d = browser.window.document;

    click(browser, '[data-tab="ask"]');
    submit(browser, "#askform", "#askq", "Where is D218?");
    await until(() => count(browser) === 1);

    const pages = [
      ['[data-tab="search"]', "#v-search"],
      ['[data-tab="map"]', "#v-map"],
      ['[data-tab="places"]', "#v-places"],
      ['[data-tab="favorites"]', "#v-favorites"],
      ['[data-tab="ask"]', "#v-ask"],
      ['#thread [data-act="route"][data-id="D218"]', "#v-route"],
      ["#acctbtn", "#v-account"],
    ] as const;

    for (const lang of ["en", "ru", "kk"]) {
      click(browser, `[data-lang="${lang}"]`);
      expect(d.documentElement.lang).toBe(lang);
      for (const [control, page] of pages) {
        click(browser, control);
        expect(visible(browser, page), lang + " " + page).toBe(true);
        expectCleanDomText(browser, page, lang);
      }

      for (const selector of ["#rail", ".topbar", "#mapwrap"]) {
        expectCleanDomText(browser, selector, lang);
      }
    }
    expect(browser.errors).toEqual([]);
  });

  it("renders the guest account and chat feedback in English, Russian and Kazakh", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    const d = browser.window.document;

    click(browser, '[data-tab="ask"]');
    submit(browser, "#askform", "#askq", "Where is D218?");
    await until(() => count(browser) === 1);

    const expected = [
      {
        lang: "en",
        title: "Student account",
        intro:
          "Sign in with your SDU Google account. Guest activity stays on this device.",
        signIn: "Development sign-in",
        feedback: ["Helpful", "Not helpful"],
      },
      {
        lang: "ru",
        title: "Аккаунт студента",
        intro:
          "Войдите через аккаунт Google SDU. Данные гостя останутся на этом устройстве.",
        signIn: "Тестовый вход",
        feedback: ["Полезно", "Не помогло"],
      },
      {
        lang: "kk",
        title: "Студент аккаунты",
        intro:
          "SDU Google аккаунтымен кіріңіз. Қонақ деректері осы құрылғыда қалады.",
        signIn: "Сынақ кіру",
        feedback: ["Пайдалы", "Көмектеспеді"],
      },
    ];

    for (const { lang, title, intro, signIn, feedback } of expected) {
      click(browser, `[data-lang="${lang}"]`);
      expect(d.documentElement.lang).toBe(lang);

      click(browser, "#acctbtn");
      expect(visible(browser, "#loginform")).toBe(true);
      expect(d.querySelector('[data-t="acct_title"]')?.textContent).toBe(title);
      expect(d.querySelector("#acct-sub")?.textContent).toBe(intro);
      expect(d.querySelector("#dev-signin")?.textContent).toBe(signIn);

      click(browser, '[data-tab="ask"]');
      expect(
        [up, down].map((selector) =>
          d.querySelector(selector)?.textContent?.trim(),
        ),
      ).toEqual(feedback);
    }

    expect(browser.errors).toEqual([]);
  });

  it("CTX-QT1 Given cached campus and a previous turn, when offline, then the follow-up works", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    click(browser, '[data-tab="ask"]');
    submit(browser, "#askform", "#askq", "Where is D218?");
    await until(() => count(browser) === 1);
    test.disconnect();
    const offline = await test.open({
      ...state(browser),
      "sdunav.campus.v1": JSON.stringify(campus),
    });
    click(offline, '[data-tab="ask"]');
    submit(offline, "#askform", "#askq", "What floor is it on?");
    await until(() => count(offline) === 2);
    expect(
      offline.window.document.querySelector(".msg.bot:last-child")?.textContent,
    ).toContain("2nd floor");
    expect(offline.errors).toEqual([]);
  });

  it("CLAR-QT1 renders clarification options for ambiguous queries and resolves both clicks and typed replies", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    const d = browser.window.document;
    click(browser, '[data-tab="ask"]');

    // Clickable clarification option for ambiguous room route
    submit(browser, "#askform", "#askq", "How do I get to 201?");
    await until(() => count(browser) === 1);
    const options = Array.from(
      d.querySelectorAll<HTMLButtonElement>(".msg.bot:last-child .clarify-opt"),
    );
    expect(options.length).toBeGreaterThanOrEqual(4);
    const f201Option = options.find((btn) => btn.textContent?.includes("F201"));
    expect(f201Option).toBeTruthy();
    f201Option!.click();
    await until(() => count(browser) === 2);
    expect(
      d.querySelector(".msg.bot:last-child .steps")?.textContent,
    ).toContain("F201");

    // Typed disambiguation reply after ambiguous place query
    submit(browser, "#askform", "#askq", "Where is back entrance?");
    await until(() => count(browser) === 3);
    expect(d.querySelectorAll(".msg.bot:last-child .clarify-opt")).toHaveLength(
      2,
    );
    submit(browser, "#askform", "#askq", "Block G");
    await until(() => count(browser) === 4);
    expect(d.querySelector(".msg.bot:last-child")?.textContent).toContain(
      "Back Entrance (Block G)",
    );

    // Kazakh clarification renders clean text
    click(browser, '[data-lang="kk"]');
    submit(browser, "#askform", "#askq", "201 қайда?");
    await until(() => count(browser) === 5);
    const kkOpts = d.querySelectorAll(".msg.bot:last-child .clarify-opt");
    expect(kkOpts.length).toBeGreaterThanOrEqual(4);
    expectCleanText(
      d.querySelector(".msg.bot:last-child > span")?.textContent ?? "",
      "kk clarify text",
    );
    for (const opt of kkOpts) {
      expectCleanText(opt.textContent ?? "", "kk clarify opt");
    }
    expect(browser.errors).toEqual([]);
  });

  it("MAP-QT1 explores the 2D campus map across floors 1F-3F, blocks, lecture barrels, POIs, and zoom controls", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    const d = browser.window.document;
    const svg = d.querySelector<SVGSVGElement>("#map")!;
    const viewBoxWidth = () =>
      Number(svg.getAttribute("viewBox")!.split(" ")[2]);

    // Default 1F state: no floor-note banner, 1F barrels labeled A1-D1, all blocks active
    expect(d.querySelector("#floornote")).toBeNull();
    expect(
      Array.from(d.querySelectorAll("#map .barrel-t")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["A1", "B1", "C1", "D1"]);
    expect(d.querySelectorAll("#map .blk.floor-empty")).toHaveLength(0);

    // Click Block D on the 2D map -> opens sheet with 1F rooms
    click(browser, '#map [data-act="block"][data-b="D"]');
    expect(visible(browser, "#sheet")).toBe(true);
    expect(d.querySelector("#sheet-t")?.textContent).toContain("Block D");
    expect(d.querySelector("#sheet-b")?.textContent).toContain("D101");

    // Switch to 2F -> barrels show A2-D2, 1F-only blocks dimmed, Block D shows 2F rooms
    click(browser, '#floorseg [data-act="floor"][data-f="2"]');
    expect(
      d
        .querySelector('#floorseg [data-act="floor"][data-f="2"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(d.querySelector("#floornote")).toBeNull();
    expect(
      Array.from(d.querySelectorAll("#map .barrel-t")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["A2", "B2", "C2", "D2"]);
    expect(
      d
        .querySelector('#map .blk[data-b="A"]')
        ?.classList.contains("floor-empty"),
    ).toBe(true);
    expect(
      d
        .querySelector('#map .blk[data-b="D"]')
        ?.classList.contains("floor-empty"),
    ).toBe(false);
    expect(d.querySelector("#sheet-b")?.textContent).toContain("D218");

    // Switch to 3F -> Block D updates to 3F rooms and barrels switch to 3F study areas (A3-D3)
    click(browser, '#floorseg [data-act="floor"][data-f="3"]');
    expect(d.querySelector("#sheet-b")?.textContent).toContain("D301");
    expect(
      d
        .querySelector('#map [data-act="barrel"][data-n="1"]')
        ?.classList.contains("barrel-study"),
    ).toBe(true);
    expect(
      Array.from(d.querySelectorAll("#map .barrel-t")).map(
        (el) => el.textContent,
      ),
    ).toEqual(["A3", "B3", "C3", "D3"]);

    // Clicking barrel 1 on 3F opens Study Area (above Barrel A)
    click(browser, '#map [data-act="barrel"][data-n="1"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain(
      "Study Area (above Barrel A)",
    );

    // Re-open Block D on 3F and open a room from the block sheet -> renders room-code decoder
    click(browser, '#map [data-act="block"][data-b="D"]');
    click(browser, '#sheet-b [data-act="open"][data-id="D301"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("D301");
    expect(d.querySelector("#sheet-b .dec")?.textContent).toContain("D");
    expect(d.querySelector("#sheet-b .dec")?.textContent).toContain("3");

    // Clicking barrel 1 on 1F opens A1 (D117), on 2F opens A2 (D218)
    click(browser, '#floorseg [data-act="floor"][data-f="1"]');
    click(browser, '#map [data-act="barrel"][data-n="1"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("D117");
    click(browser, '#floorseg [data-act="floor"][data-f="2"]');
    click(browser, '#map [data-act="barrel"][data-n="1"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("D218");

    // Clicking a ground-floor POI opens its details sheet
    click(browser, '#floorseg [data-act="floor"][data-f="1"]');
    click(browser, '#map [data-act="poi"][data-id="b-lib"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("SDU Library");

    // Zoom in reduces viewBox width, zoom out increases it
    const w0 = viewBoxWidth();
    click(browser, '[data-act="zin"]');
    const wIn = viewBoxWidth();
    expect(wIn).toBeLessThan(w0);
    click(browser, '[data-act="zout"]');
    expect(viewBoxWidth()).toBeGreaterThan(wIn);

    // Kazakh localization of map sheet remains clean
    click(browser, '[data-lang="kk"]');
    click(browser, '#floorseg [data-act="floor"][data-f="2"]');
    expectCleanDomText(browser, "#sheet", "kk");
    expect(browser.errors).toEqual([]);
  });

  it("places pins at exact room cells for Blocks D-G and exposes Block H left/right wings and Relax Room", async () => {
    const test = await testBrowser();
    const browser = await test.open({});
    const d = browser.window.document;

    // Clicking Block E reveals all 10 clickable 1F room cells; clicking E101 pins exact cell [288, 559]
    click(browser, '#map [data-act="block"][data-b="E"]');
    expect(d.querySelectorAll("#map .room-hit")).toHaveLength(10);
    click(browser, '#map .room-hit[data-id="E101"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("E101");
    expect(d.querySelector("#map .pulse")?.getAttribute("cx")).toBe("288");
    expect(d.querySelector("#map .pulse")?.getAttribute("cy")).toBe("559");

    // Clicking E106 pins opposite E105 at [192, 521]
    click(browser, '#map .room-hit[data-id="E106"]');
    expect(d.querySelector("#map .pulse")?.getAttribute("cx")).toBe("192");
    expect(d.querySelector("#map .pulse")?.getAttribute("cy")).toBe("521");

    // Block H left wing: 1F has 6 rooms (H101-103, H105-107), 2F has 8 rooms (H201-208)
    click(browser, '#map [data-act="block"][data-b="H"]');
    expect(d.querySelectorAll("#map .room-hit")).toHaveLength(6);
    expect(d.querySelector("#sheet-b")?.textContent).toContain("H107");
    expect(d.querySelector("#sheet-b")?.textContent).not.toContain("H104");
    click(browser, '#floorseg [data-act="floor"][data-f="2"]');
    expect(d.querySelectorAll("#map .room-hit")).toHaveLength(8);
    expect(d.querySelector("#sheet-b")?.textContent).toContain("H208");

    // Block H right wing: clicking right wing shows basement H01-H03, 1F H109-H111, 2F H209-H211, 3F Relax Room
    click(browser, '#map [data-act="hwing"]');
    const rightText = d.querySelector("#sheet-b")?.textContent ?? "";
    for (const token of [
      "Basement",
      "H01",
      "H02",
      "H03",
      "H109",
      "H110",
      "H111",
      "H209",
      "H210",
      "H211",
      "Relax Room",
    ]) {
      expect(rightText, token).toContain(token);
    }

    // No 0F floor button exists at top
    expect(d.querySelector('#floorseg [data-f="0"]')).toBeNull();

    // Selecting Relax Room opens it on 3F and lights up its POI pin
    click(browser, '#sheet-b [data-act="open"][data-id="h-relax"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("Relax Room");
    expect(
      d
        .querySelector('#floorseg [data-act="floor"][data-f="3"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      d
        .querySelector('#map [data-act="poi"][data-id="h-relax"]')
        ?.classList.contains("poi-dim"),
    ).toBe(false);

    // Map legend includes Relax Room and 3F barrel study areas
    click(browser, '[data-tab="map"]');
    expect(d.querySelector('#legend [data-id="h-relax"]')).toBeTruthy();
    expect(d.querySelector('#legend [data-id="study-barrel-a"]')).toBeTruthy();

    // Route from Main Entrance to D101 follows central corridor C -> D then turns left into Block D hallway
    click(browser, '#map [data-act="block"][data-b="D"]');
    click(browser, '#floorseg [data-act="floor"][data-f="1"]');
    click(browser, '#map .room-hit[data-id="D101"]');
    click(browser, '#sheet-b [data-act="route"][data-id="D101"]');
    const routePath = d.querySelector("#map .route-line")?.getAttribute("d");
    expect(routePath).toBe("M414 852 L336 800 L316 680 L288 678 L288 702");

    // Block I renders on map with left wing (3x3 on 1F, 3+5 on 2F/3F), right vertical rooms (*09/*10-*11/*12), dual-door note, and 1F back entrance
    click(browser, '#map [data-act="block"][data-b="I"]');
    expect(d.querySelectorAll("#map .room-hit")).toHaveLength(10);
    click(browser, '#map .room-hit[data-id="I110"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("I110");
    expect(d.querySelector("#sheet-b")?.textContent).toContain("I111");
    click(browser, '#map .room-hit[data-id="I112"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("I112");
    expect(d.querySelector("#sheet-b")?.textContent).not.toContain("I111");
    click(browser, '#floorseg [data-act="floor"][data-f="2"]');
    expect(d.querySelectorAll("#map .room-hit")).toHaveLength(12);
    click(browser, '#floorseg [data-act="floor"][data-f="1"]');
    click(browser, '#map [data-act="poi"][data-id="i-back"]');
    expect(d.querySelector("#sheet-t")?.textContent).toContain("Back Entrance");

    expect(browser.errors).toEqual([]);
  });
});
