import { describe, expect, it } from "vitest";
import { until, versions } from "./fixtures";

for (const [name, boot] of versions) {
  describe(name, () => {
    it("searches hall aliases, saves a favorite, changes floor and theme", async () => {
      const { window, errors } = await boot();
      try {
        const d = window.document;
        const q = d.querySelector<HTMLInputElement>("#q")!;
        q.value = "A2";
        q.dispatchEvent(new window.Event("input"));
        expect(d.querySelector("#results")?.textContent).toContain("D218");
        d.querySelector<HTMLButtonElement>(
          '#results [data-act="favorite"][data-id="D218"]',
        )!.click();
        await until(
          () => d.querySelector('#favorites [data-id="D218"]') !== null,
        );
        d.querySelector<HTMLButtonElement>('[data-tab="favorites"]')!.click();
        expect(d.querySelector('#favorites [data-id="D218"]')).toBeTruthy();
        d.querySelector<HTMLButtonElement>(
          '[data-act="floor"][data-f="2"]',
        )!.click();
        expect(
          d
            .querySelector('[data-act="floor"][data-f="2"]')
            ?.getAttribute("aria-pressed"),
        ).toBe("true");
        d.querySelector<HTMLButtonElement>("#themebtn")!.click();
        expect(d.documentElement.dataset.theme).toBe("dark");
        expect(errors).toEqual([]);
      } finally {
        window.close();
      }
    });

    it("generates, displays and reopens cached directions", async () => {
      const { window, errors } = await boot();
      try {
        const d = window.document;
        const q = d.querySelector<HTMLInputElement>("#q")!;
        q.value = "F201";
        q.dispatchEvent(new window.Event("input"));
        d.querySelector<HTMLButtonElement>(
          '#results [data-act="route"][data-id="F201"]',
        )!.click();
        expect(d.querySelector("#rout .steps")?.textContent).toContain("F201");
        expect(d.querySelector('#rout [data-act="speech-play"]')).toBeTruthy();
        expect(d.querySelector("#map .route-line")).toBeTruthy();
        d.querySelector<HTMLButtonElement>('[data-act="route-back"]')!.click();
        d.querySelector<HTMLButtonElement>("#qclear")!.click();
        d.querySelector<HTMLButtonElement>(
          '#cached-routes [data-act="cached-route"]',
        )!.click();
        expect(d.querySelector("#rout .steps")?.textContent).toContain("F201");
        expect(errors).toEqual([]);
      } finally {
        window.close();
      }
    });

    it.each([
      ["en", "Where is D218?", "What floor is it on?", "2nd floor"],
      ["ru", "Где D218?", "На каком этаже это?", "2 этаж"],
    ])(
      "keeps %s multi-turn context",
      async (lang, question, followup, floor) => {
        const { window, errors } = await boot();
        try {
          const d = window.document;
          d.querySelector<HTMLButtonElement>(`[data-lang="${lang}"]`)!.click();
          d.querySelector<HTMLButtonElement>('[data-tab="ask"]')!.click();
          for (const text of [question, followup]) {
            d.querySelector<HTMLInputElement>("#askq")!.value = text;
            d.querySelector("#askform")!.dispatchEvent(
              new window.Event("submit", { cancelable: true }),
            );
            await until(
              () =>
                d.querySelectorAll(".msg.me").length ===
                (text === question ? 1 : 2),
            );
          }
          const reply = d.querySelector(".msg.bot:last-child");
          expect(reply?.textContent).toContain(floor);
          expect(reply?.querySelectorAll(".fb-btn")).toHaveLength(2);
          expect(d.querySelector(".msg.bot:first-child .fb-btn")).toBeNull();
          expect(errors).toEqual([]);
        } finally {
          window.close();
        }
      },
    );
  });
}
