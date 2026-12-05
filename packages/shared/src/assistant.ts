import type {
  Answer,
  AnswerContent,
  AskInput,
  Campus,
  ClarifyContent,
  ClarifyOption,
  Language,
  Place,
  Route,
  Turn,
} from "./models";
import { translate, translatedList } from "./i18n";
type Block = Place["b"];
type Draft = {
  text: string;
  content?: AnswerContent | null;
  focusId?: string | null;
  here?: string;
  none?: true;
};
const CYR: Record<string, string> = {
  а: "a",
  в: "b",
  б: "b",
  с: "c",
  д: "d",
  е: "e",
  ф: "f",
  г: "g",
  н: "h",
  х: "h",
  и: "i",
  і: "i",
};
const STOP = new Set(
  (
    "where is are the a an can i find please tell me how do get to whats what location of in at near nearest nearby from my want need looking for show it located could you would like some go take " +
    "где находится находятся как пройти дойти попасть добраться мне найти покажи пожалуйста можно ли есть тут здесь рядом с возле около в на до к из у это " +
    "қайда орналасқан қалай барамын бару табу көрсет көрсетіңіз маған бар ма бар жанында маңында қасында осы"
  ).split(" "),
);
const KKSUF = [
  "ының",
  "інің",
  "ның",
  "нің",
  "дың",
  "дің",
  "тың",
  "тің",
  "ға",
  "ге",
  "қа",
  "ке",
  "на",
  "не",
  "да",
  "де",
  "та",
  "те",
  "дан",
  "ден",
  "тан",
  "тен",
  "нан",
  "нен",
  "ны",
  "ні",
  "ды",
  "ді",
  "ты",
  "ті",
  "сы",
  "сі",
  "ы",
  "і",
  "а",
  "е",
];
export function norm(s: string): string {
  s = String(s).toLowerCase().replace(/ё/g, "е").trim();
  s = s.replace(
    /(^|[^a-zа-яәіңғүұқөһ0-9])([а-яі])-?(\d{1,3})(?=$|\D)/g,
    (m, p, l, d) => (CYR[l] ? p + CYR[l] + d : m),
  );
  s = s.replace(/\b([a-i])\s*-?\s*(\d{1,3})\b/g, "$1$2");
  s = s.replace(/wi[\s-]?fi|вай[\s-]?фай/g, "wifi");
  s = s
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

export function campusTools(campus: Campus, lang: Language) {
  const { places: LOC, faculty: FAC, links: LINKS } = campus;
  const BYID: Record<string, Place> = Object.assign(
    Object.create(null),
    Object.fromEntries(LOC.map((place) => [place.id, place])),
  );
  const entrance = BYID["c-entrance"];
  if (!entrance) throw new RangeError("Campus data has no main entrance");
  const t = (k: string, v?: Record<string, string | number | undefined>) =>
    translate(lang, k, v);
  const TYPEKW: Partial<Record<Place["type"], string>> & { block: string } = {
    classroom:
      "classroom room class аудитория кабинет класс аудиториясы бөлме сынып",
    lecture_hall:
      "lecture hall barrel round лекционный зал бочка круглый аудитория дәрісхана дәріс дөңгелек зал",
    canteen:
      "canteen cafeteria food eat lunch hungry meal столовая еда поесть обед кушать покушать асхана тамақ түскі",
    cafe: "coffee cafe drink кофе кофейня кафе кофехана",
    entrance: "entrance exit вход выход кіреберіс шығу",
    block: "block building блок корпус блогы ғимарат",
  };
  function blockName(b: Block): string {
    return lang === "kk"
      ? b + " блогы"
      : lang === "ru"
        ? "Блок " + b
        : "Block " + b;
  }
  function floorName(n: number): string {
    return lang === "kk"
      ? n + "-қабат"
      : lang === "ru"
        ? n + " этаж"
        : (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th") +
          " floor";
  }
  function floorTo(n: number): string {
    return lang === "kk" ? n + "-қабатқа" : floorName(n);
  }
  function nameOf(l: Place): string {
    if (l.n) return l.n[lang] || l.n.en;
    if (l.type === "block") {
      const f = FAC[l.b];
      return blockName(l.b) + (f ? " · " + f[lang] : "");
    }
    if (l.type === "lecture_hall")
      return lang === "kk"
        ? l.alt + " дәрісханасы"
        : lang === "ru"
          ? "Лекционный зал " + l.alt
          : "Lecture hall " + l.alt;
    return lang === "kk"
      ? l.code + " аудиториясы"
      : lang === "ru"
        ? "Аудитория " + l.code
        : "Classroom " + l.code;
  }
  function shortName(l: Place): string {
    return l.type === "lecture_hall"
      ? l.alt + " (" + l.code + ")"
      : l.code || (l.type === "block" ? blockName(l.b) : nameOf(l));
  }
  function whereOf(l: Place): string {
    return l.type === "block"
      ? (FAC[l.b]?.[lang] ?? blockName(l.b))
      : blockName(l.b) + " · " + floorName(l.f);
  }
  function hay(l: Place): string[] {
    const parts = [
      l.code,
      l.alt,
      l.n && l.n.en,
      l.n && l.n.ru,
      l.n && l.n.kk,
      l.kw,
      TYPEKW[l.type],
    ];
    const faculty = FAC[l.b];
    if (
      faculty &&
      (l.type === "block" ||
        l.type === "classroom" ||
        l.type === "lecture_hall")
    )
      parts.push(faculty.en, faculty.ru, faculty.kk);
    parts.push(TYPEKW.block, l.b.toLowerCase());
    return [...new Set(norm(parts.filter(Boolean).join(" ")).split(" "))];
  }
  // Bounded Levenshtein distance is only used for words, never room codes.
  function editDistance(a: string, b: string, max: number): number {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(
          next[j - 1] + 1,
          prev[j] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
        rowMin = Math.min(rowMin, next[j]);
      }
      if (rowMin > max) return max + 1;
      prev = next;
    }
    return prev[b.length];
  }
  function wordScore(l: Place, w: string, cache: Map<string, number>): number {
    const code = (l.code || "").toLowerCase(),
      alt = (l.alt || "").toLowerCase();
    if (/^[a-i]\d{0,3}$/.test(w)) {
      if (w.length === 1)
        return l.b.toLowerCase() === w || hay(l).includes(w) ? 400 : 0;
      if (code === w || alt === w) return 400;
      if (code.startsWith(w) || alt.startsWith(w)) return 300;
      return 0;
    }
    if (/^\d{2,3}$/.test(w) && code) {
      const number = code.slice(1);
      if (number === w) return 400;
      if (number.startsWith(w)) return 300;
      if (number.includes(w)) return 200;
    }
    const H = hay(l);
    const tryW = (x: string) => {
      if (x.length < 2) return 0;
      if (H.includes(x)) return 400;
      if (H.some((h) => h.startsWith(x))) return 300;
      if (x.length >= 3 && H.some((h) => h.includes(x))) return 200;
      return 0;
    };
    const s = tryW(w);
    if (s) return s;
    for (const suf of KKSUF) {
      if (
        w.length - suf.length >= 3 &&
        w.endsWith(suf) &&
        tryW(w.slice(0, -suf.length))
      )
        return 200;
    }
    if (w.length >= 5 && /[а-яәіңғүұқөһі]/u.test(w) && tryW(w.slice(0, -2)))
      return 200; // Russian endings
    if (w.length < 4 || w.length > 40 || !/^\p{L}+$/u.test(w)) return 0;
    const max = w.length >= 8 ? 2 : 1;
    let best = max + 1;
    for (const h of H) {
      if (
        h.length < 4 ||
        Math.abs(h.length - w.length) > max ||
        !/^\p{L}+$/u.test(h)
      )
        continue;
      const key = w + "\0" + h;
      let d = cache.get(key);
      if (d === undefined) {
        d = editDistance(w, h, max);
        cache.set(key, d);
      }
      best = Math.min(best, d);
      if (best === 1) break;
    }
    if (best <= max) return 100 + (max - best) * 10;
    return 0;
  }
  type ScoredPlace = {
    l: Place;
    matched: number;
    tier: number;
    identity: number;
    total: number;
    baseTotal: number;
    allMatched: boolean;
    exactCode: boolean;
  };
  type FragmentAnalysis =
    | { kind: "none" }
    | { kind: "unique"; place: Place }
    | {
        kind: "ambiguous";
        places: Place[];
        label: string;
        roomNumber?: string;
      };
  function cleanFragment(s: string): string {
    return s
      .replace(/^(?:the|a|an)\s+/i, "")
      .replace(/[?.!]+$/, "")
      .trim();
  }
  function meaningfulTokens(q: string): string[] {
    const words = norm(q).split(" ").filter(Boolean);
    return words.filter((w, idx) => {
      if (!STOP.has(w)) return true;
      const prev = words[idx - 1] ?? "";
      const next = words[idx + 1] ?? "";
      return (
        /^[ai]$/.test(w) &&
        (/^(?:block|блок|корпус)$/.test(prev) ||
          /^(?:блогы|блок|block)$/.test(next))
      );
    });
  }
  function rankedSearch(q: string): ScoredPlace[] {
    const n = norm(q);
    if (!n) return [];
    const bm = n.match(
      /^(?:block |блок |корпус )?([a-iа-яі])(?: блогы| блок| block)?$/,
    );
    if (bm) {
      const L = CYR[bm[1]] || bm[1];
      const blk = BYID["blk-" + L.toUpperCase()];
      if (blk)
        return [
          {
            l: blk,
            matched: 1,
            tier: 4,
            identity: 2,
            total: 404,
            baseTotal: 400,
            allMatched: true,
            exactCode: true,
          },
        ];
    }
    const words = n.split(" ").filter(Boolean);
    const toks = words.filter((w, idx) => {
      if (!STOP.has(w)) return true;
      const prev = words[idx - 1] ?? "";
      const next = words[idx + 1] ?? "";
      return (
        /^[ai]$/.test(w) &&
        (/^(?:block|блок|корпус)$/.test(prev) ||
          /^(?:блогы|блок|block)$/.test(next))
      );
    });
    if (!toks.length) return [];
    const codes = toks.filter((w) => /^[a-i]\d{2,3}$/.test(w));
    if (codes.length) {
      const ex = LOC.filter(
        (l) =>
          codes.includes((l.code || "").toLowerCase()) ||
          codes.includes((l.alt || "").toLowerCase()),
      );
      if (ex.length)
        return ex.map((l) => ({
          l,
          matched: codes.length,
          tier: 4,
          identity: 2,
          total: 400 * codes.length,
          baseTotal: 400 * codes.length,
          allMatched: true,
          exactCode: true,
        }));
    }
    const cache = new Map<string, number>(),
      ranked = LOC.map((l) => {
        const scores = toks.map((w) => wordScore(l, w, cache)),
          matched = scores.filter(Boolean);
        const exactNames = [
          l.code,
          l.alt,
          l.n && l.n.en,
          l.n && l.n.ru,
          l.n && l.n.kk,
          `block ${l.b}`,
          `блок ${l.b}`,
          `${l.b} блогы`,
        ]
          .filter((value): value is string => Boolean(value))
          .map(norm);
        const padded = " " + n + " ";
        const identity =
          exactNames.some((x) => x === n) ||
          (l.n &&
            [l.n.en, l.n.ru, l.n.kk]
              .map(norm)
              .some((x) => x.length >= 4 && padded.includes(" " + x + " ")))
            ? 2
            : exactNames.some((x) => x.startsWith(n))
              ? 1
              : 0;
        const baseTotal = matched.reduce((a, b) => a + b, 0);
        return {
          l,
          matched: matched.length,
          tier: matched.length ? Math.floor(Math.min(...matched) / 100) : 0,
          identity,
          baseTotal,
          total: baseTotal + (l.key ? 6 : 0) + (l.type === "block" ? 4 : 0),
          allMatched: matched.length === toks.length,
          exactCode: false,
        };
      });
    let out = ranked.filter((x) => x.allMatched);
    if (!out.length && toks.length > 1) out = ranked.filter((x) => x.matched); // retain the existing any-word fallback
    out.sort(
      (a, b) =>
        b.matched - a.matched ||
        b.tier - a.tier ||
        b.identity - a.identity ||
        b.total - a.total ||
        String(a.l.code || nameOf(a.l)).localeCompare(
          String(b.l.code || nameOf(b.l)),
          undefined,
          { numeric: true },
        ),
    );
    return out;
  }
  function search(q: string, limit: number): Place[] {
    return rankedSearch(q)
      .slice(0, limit)
      .map((x) => x.l);
  }
  function placeLabel(l: Place): string {
    return l.type === "block"
      ? blockName(l.b)
      : l.type === "lecture_hall"
        ? shortName(l)
        : l.code || nameOf(l);
  }
  function placeQueryToken(l: Place): string {
    return l.type === "block" ? blockName(l.b) : l.code || nameOf(l);
  }
  function analyzeFragment(fragment: string): FragmentAnalysis {
    const cleaned = cleanFragment(fragment);
    if (!cleaned) return { kind: "none" };
    const direct = knownChatPlace(cleaned);
    if (direct) return { kind: "unique", place: direct };
    const scored = rankedSearch(cleaned);
    if (!scored.length) return { kind: "none" };
    if (scored.length === 1) return { kind: "unique", place: scored[0].l };
    const top = scored[0];
    if (top.exactCode && scored.filter((x) => x.exactCode).length === 1)
      return { kind: "unique", place: top.l };
    const exactNamed = scored.filter((x) => x.identity === 2 && x.allMatched);
    if (exactNamed.length === 1)
      return { kind: "unique", place: exactNamed[0].l };
    const tied = scored.filter(
      (x) =>
        x.matched === top.matched &&
        x.tier === top.tier &&
        x.baseTotal === top.baseTotal,
    );
    const toks = meaningfulTokens(cleaned);
    const label = toks.join(" ") || cleaned;
    if (tied.length === 1 && top.allMatched)
      return { kind: "unique", place: top.l };
    const pool = tied.length > 1 ? tied : scored.slice(0, 6);
    const blocksInPool = pool.filter((x) => x.l.type === "block");
    if (blocksInPool.length === 1) {
      const singleBlock = blocksInPool[0].l;
      if (pool.every((x) => x.l.b === singleBlock.b))
        return { kind: "unique", place: singleBlock };
    }
    const candidates =
      blocksInPool.length >= 2 &&
      pool.every(
        (x) =>
          x.l.type === "block" ||
          x.l.type === "classroom" ||
          x.l.type === "lecture_hall",
      )
        ? blocksInPool.map((x) => x.l)
        : pool.map((x) => x.l);
    const roomNum =
      toks.length <= 2 ? toks.find((w) => /^\d{2,3}$/.test(w)) : undefined;
    const allRoomsWithNum =
      roomNum &&
      candidates.every(
        (l) =>
          (l.type === "classroom" || l.type === "lecture_hall") &&
          (l.code || "").slice(1) === roomNum,
      );
    return {
      kind: "ambiguous",
      places: candidates.slice(0, 6),
      label: allRoomsWithNum ? roomNum : label,
      roomNumber: allRoomsWithNum ? roomNum : undefined,
    };
  }
  function clarifyDraft(
    text: string,
    prompt: string,
    options: ClarifyOption[],
  ): Draft {
    return {
      text,
      content: { kind: "clarify", prompt, options: options.slice(0, 9) },
      focusId: null,
    };
  }
  function placeClarifyOptions(
    places: readonly Place[],
    makeQuery: (place: Place) => string,
  ): ClarifyOption[] {
    return places.slice(0, 6).map((l) => ({
      id: l.id,
      label: placeLabel(l),
      detail: whereOf(l),
      query: makeQuery(l),
    }));
  }
  function blockClarifyOptions(
    blocks: readonly Block[],
    makeQuery: (place: Place) => string,
  ): ClarifyOption[] {
    return blocks
      .map((b) => BYID["blk-" + b])
      .filter((l): l is Place => Boolean(l))
      .map((l) => ({
        id: l.id,
        label: blockName(l.b),
        detail: FAC[l.b]?.[lang] ?? t("t_block"),
        query: makeQuery(l),
      }));
  }
  function routeDestClarification(): Draft {
    const popular = ["b-lib", "e-redcanteen", "a-hall", "g-medical"]
      .map((id) => BYID[id])
      .filter((l): l is Place => Boolean(l));
    return clarifyDraft(
      t("clarify_route_dest"),
      "route-destination",
      placeClarifyOptions(popular, (l) =>
        t("clarify_opt_route_to", { p: placeQueryToken(l) }),
      ),
    );
  }
  function genericClarification(raw: string, q: string): Draft | null {
    const toks = meaningfulTokens(raw);
    const isRouteOnly =
      /^(?:route|directions?|navigate|way|маршрут|направление|бағыт|жол)$/u.test(
        q,
      ) ||
      (toks.length > 0 &&
        toks.every((w) =>
          /^(?:route|directions?|navigate|way|get|go|walk|how|маршрут|пройти|дойти|добраться|попасть|бағыт|барамын|бару|жету|жол)$/u.test(
            w,
          ),
        ));
    if (isRouteOnly) return routeDestClarification();
    const isGenericRoom =
      toks.length > 0 &&
      toks.every((w) =>
        /^(?:room|rooms|class|classroom|classrooms|office|offices|аудитори\S*|кабинет\S*|класс\S*|бөлме\S*|сынып\S*)$/u.test(
          w,
        ),
      );
    if (isGenericRoom) {
      return clarifyDraft(
        t("clarify_which_room"),
        "room-block",
        blockClarifyOptions(["D", "E", "F", "G", "H", "I"], (l) =>
          t("clarify_opt_where", { p: placeQueryToken(l) }),
        ),
      );
    }
    const isGenericBlock =
      toks.length > 0 &&
      toks.every((w) =>
        /^(?:block|blocks|building|buildings|блок\S*|корпус\S*|ғимарат\S*)$/u.test(
          w,
        ),
      );
    if (isGenericBlock) {
      return clarifyDraft(
        t("clarify_which_block"),
        "campus-block",
        blockClarifyOptions(
          ["A", "B", "C", "D", "E", "F", "G", "H", "I"],
          (l) => t("clarify_opt_where", { p: placeQueryToken(l) }),
        ),
      );
    }
    const floorMatch = q.match(
      /^(?:(?:floor|level|этаж|қабат)\s*([1-3])|([1-3])(?:st|nd|rd)?\s*(?:floor|level|этаж|қабат)|(?:first|первый|бірінші)\s*(?:floor|этаж|қабат)|(?:second|второй|екінші)\s*(?:floor|этаж|қабат)|(?:third|третий|үшінші)\s*(?:floor|этаж|қабат))$/u,
    );
    if (floorMatch) {
      const f = floorMatch[1]
        ? Number(floorMatch[1])
        : floorMatch[2]
          ? Number(floorMatch[2])
          : /first|первый|бірінші/u.test(q)
            ? 1
            : /second|второй|екінші/u.test(q)
              ? 2
              : 3;
      const blocks = (["D", "E", "F", "G", "H", "I"] as const).filter((b) =>
        LOC.some((l) => l.b === b && l.type !== "block" && l.f === f),
      );
      if (blocks.length >= 2) {
        return clarifyDraft(
          t("clarify_which_floor_block", { f: floorName(f) }),
          `floor-${f}`,
          blockClarifyOptions(blocks, (l) =>
            t("clarify_opt_where", { p: placeQueryToken(l) }),
          ),
        );
      }
    }
    return null;
  }
  function resolveClarification(
    raw: string,
    clarification: ClarifyContent,
    input: AskInput,
  ): Draft | null {
    const q = norm(raw);
    if (!q) return null;
    if (clarification.options.some((opt) => norm(opt.query) === q)) return null;
    const nextInput: AskInput = { ...input, clarification: null };
    const ordinalMap: Record<string, number> = {
      first: 0,
      "1st": 0,
      one: 0,
      первый: 0,
      первая: 0,
      первое: 0,
      бірінші: 0,
      second: 1,
      "2nd": 1,
      two: 1,
      второй: 1,
      вторая: 1,
      второе: 1,
      екінші: 1,
      third: 2,
      "3rd": 2,
      three: 2,
      третий: 2,
      третья: 2,
      третье: 2,
      үшінші: 2,
      fourth: 3,
      "4th": 3,
      четвертый: 3,
      четвертая: 3,
      төртінші: 3,
      fifth: 4,
      "5th": 4,
      пятый: 4,
      бесінші: 4,
      sixth: 5,
      "6th": 5,
      шестой: 5,
      алтыншы: 5,
    };
    const numMatch = q.match(/^([1-9])$/);
    if (numMatch) {
      const idx = Number(numMatch[1]) - 1;
      if (idx >= 0 && idx < clarification.options.length)
        return ruleAnswer(clarification.options[idx].query, nextInput);
    }
    const ordTokens = q
      .split(" ")
      .filter((w) => w && !/^(?:the|option|number|вариант|нұсқа|№)$/.test(w));
    if (ordTokens.length === 1 && ordTokens[0] in ordinalMap) {
      const idx = ordinalMap[ordTokens[0]];
      if (idx < clarification.options.length)
        return ruleAnswer(clarification.options[idx].query, nextInput);
    }
    // Exact label or place code/id match against options
    const exactOpt = clarification.options.filter((opt) => {
      const place = opt.id ? knownChatPlace(opt.id) : null;
      return (
        norm(opt.label) === q ||
        (opt.id && opt.id.toLowerCase() === q) ||
        (place?.code && place.code.toLowerCase() === q) ||
        (place?.alt && place.alt.toLowerCase() === q)
      );
    });
    if (exactOpt.length === 1) return ruleAnswer(exactOpt[0].query, nextInput);

    // Block disambiguator (e.g. "F", "Block F", "блок G", "F блогы")
    const blockMatch =
      q.match(
        /^(?:(?:in |at |from |to |в |из |до )?(?:block |блок |корпус )?)([a-iа-яі])(?: блогы| блок| block)?$/u,
      ) ||
      q.match(/(?:^|\s)(?:block|блок|корпус)\s+([a-iа-яі])(?:\s|$)/u) ||
      q.match(/(?:^|\s)([a-i])\s+блог(?:ы|ында|ыма)?(?:\s|$)/u);
    if (blockMatch && q.split(" ").length <= 4) {
      const blk = (CYR[blockMatch[1]] || blockMatch[1]).toUpperCase();
      const byBlock = clarification.options.filter(
        (opt) => opt.id && knownChatPlace(opt.id)?.b === blk,
      );
      if (byBlock.length === 1) return ruleAnswer(byBlock[0].query, nextInput);
      if (byBlock.length >= 2 && byBlock.length < clarification.options.length)
        return clarifyDraft(
          t("clarify_place", { q: raw.trim() }),
          clarification.prompt,
          byBlock,
        );
    }

    // Floor disambiguator (e.g. "2nd floor", "3 этаж", "3-қабат")
    const floorDisamb = q.match(
      /(?:^|\s)(?:([1-3])(?:st|nd|rd)?\s*(?:floor|level|этаж|қабат)|(?:floor|level|этаж|қабат)\s*([1-3]))(?:\s|$)/u,
    );
    if (floorDisamb && q.split(" ").length <= 4) {
      const fl = Number(floorDisamb[1] || floorDisamb[2]);
      const byFloor = clarification.options.filter(
        (opt) => opt.id && knownChatPlace(opt.id)?.f === fl,
      );
      if (byFloor.length === 1) return ruleAnswer(byFloor[0].query, nextInput);
      if (byFloor.length >= 2 && byFloor.length < clarification.options.length)
        return clarifyDraft(
          t("clarify_place", { q: raw.trim() }),
          clarification.prompt,
          byFloor,
        );
    }

    // Short keyword disambiguator (e.g. "coffee", "canteen", "hall", "main", "mini")
    const toks = meaningfulTokens(raw);
    const hasNewIntent =
      /^(?:where|how|from|route|directions|где|как|из|маршрут|қалай)/u.test(q);
    if (toks.length >= 1 && toks.length <= 3 && !hasNewIntent) {
      const cache = new Map<string, number>();
      const matched = clarification.options.filter((opt) => {
        const optText = norm(opt.label + " " + (opt.detail ?? ""));
        const place = opt.id ? knownChatPlace(opt.id) : null;
        return toks.every(
          (w) =>
            optText.includes(w) ||
            (place !== null && wordScore(place, w, cache) >= 200),
        );
      });
      if (matched.length === 1) return ruleAnswer(matched[0].query, nextInput);
      if (matched.length >= 2 && matched.length < clarification.options.length)
        return clarifyDraft(
          t("clarify_place", { q: raw.trim() }),
          clarification.prompt,
          matched,
        );
    }
    return null;
  }
  function bfs(a: Block, b: Block): Block[] {
    const q: Block[][] = [[a]],
      seen = new Set([a]);
    while (q.length) {
      const p = q.shift()!,
        x = p[p.length - 1];
      if (x === b) return p;
      for (const n of LINKS[x] || [])
        if (!seen.has(n)) {
          seen.add(n);
          q.push([...p, n]);
        }
    }
    return [a];
  }
  function hops(a: Block, b: Block): number {
    return bfs(a, b).length - 1;
  }
  function route(from: Place, to: Place): Route {
    if (
      from.id === to.id ||
      (from.type === "block" && to.type === "block" && from.b === to.b)
    )
      return { same: true, from, to };
    const path = bfs(from.b, to.b);
    const steps = [];
    const sf = from.type === "block" ? 1 : from.f,
      ef = to.type === "block" ? 1 : to.f;
    steps.push(t("st_start", { p: labelFull(from) }));
    if (from.b !== to.b) {
      if (sf > 1) steps.push(t("st_down"));
      steps.push(t("st_walk", { path: path.map(blockName).join(" → ") }));
      if (ef > 1)
        steps.push(t("st_up", { b: blockName(to.b), f: floorTo(ef) }));
    } else if (sf !== ef)
      steps.push(t("st_same", { b: blockName(to.b), f: floorTo(ef) }));
    if (to.hwing) steps.push(t("st_hwing"));
    if (to.barrel)
      steps.push(
        t("st_barrel", { n: translatedList(lang, "ord")[to.barrel - 1] }),
      );
    if (to.type === "classroom" || to.type === "lecture_hall")
      steps.push(t("st_follow", { c: to.code }));
    else if (to.type !== "block") steps.push(t("st_place", { p: nameOf(to) }));
    steps.push(t("st_arrive", { p: labelFull(to) }));
    return { path, steps, from, to, sf, ef };
  }
  function labelFull(l: Place): string {
    return l.type === "block"
      ? blockName(l.b)
      : (l.code
          ? l.type === "lecture_hall"
            ? l.alt + " / " + l.code
            : l.code
          : nameOf(l)) +
          " (" +
          blockName(l.b) +
          ", " +
          floorName(l.f) +
          ")";
  }
  function miniTitle(l: Place): string {
    return l.code
      ? l.type === "lecture_hall"
        ? l.alt + " · " + l.code
        : l.code
      : nameOf(l);
  }
  function placeSnapshot(l: Place, extra?: string) {
    return { id: l.id, title: miniTitle(l), detail: extra || whereOf(l) };
  }
  function catOf(q: string): keyof typeof CATMATCH | null {
    if (
      /(^|\s)(food|eat|eating|hungry|lunch|canteen|cafeteria|meal|snack|ед[ауы]|поесть|покушать|перекус|обед|столов\S*|асхана\S*|тамақ\S*)($|\s)|голод/.test(
        q,
      )
    )
      return "food";
    if (/coffee|кофе|(^|\s)(cafe|кафе)($|\s)/.test(q)) return "coffee";
    if (
      /study|library|wifi|quiet|(^|\s)read|учиться|учёб|учеб|позаним|заним|библиотек|почитать|оқу|оқитын|кітапхана/.test(
        q,
      )
    )
      return "study";
    if (
      /doctor|medical|sick|health|nurse|врач|медпункт|медицин|болит|заболел|дәрігер|ауыр|медбике/.test(
        q,
      )
    )
      return "health";
    if (/shop|market|buy|store|магазин|маркет|купить|дүкен|сатып/.test(q))
      return "shop";
    if (/sport|tennis|спорт|теннис/.test(q)) return "sport";
    return null;
  }
  const CATMATCH: Record<
    "coffee" | "food" | "study" | "health" | "shop" | "sport",
    (place: Place) => boolean
  > = {
    coffee: (l) => l.type === "cafe",
    food: (l) => l.type === "canteen" || l.type === "cafe",
    study: (l) => l.cat === "study" || l.id === "c-wifi",
    health: (l) => l.cat === "health",
    shop: (l) => l.type === "shop",
    sport: (l) => l.cat === "sport",
  };
  function rank(from: Place, cat: keyof typeof CATMATCH) {
    return LOC.filter(CATMATCH[cat])
      .map((l) => ({
        l,
        h: hops(from.b, l.b),
        fl:
          from.b === l.b
            ? Math.abs((from.f || 1) - l.f)
            : Math.abs((from.f || 1) - 1) + Math.abs(l.f - 1),
      }))
      .sort(
        (a, b) => a.h - b.h || a.fl - b.fl || (b.l.key || 0) - (a.l.key || 0),
      );
  }
  function hopsLabel(h: number): string {
    return h === 0 ? t("hops0") : h === 1 ? t("hops1") : t("hopsn", { n: h });
  }
  function knownChatPlace(id: string | null | undefined): Place | null {
    return typeof id === "string" &&
      Object.prototype.hasOwnProperty.call(BYID, id)
      ? BYID[id]
      : null;
  }
  // Only treat a named place as a reference when it can be identified uniquely.
  function mentionedChatPlaces(
    text: string,
    places: readonly Place[],
  ): Place[] {
    const q = norm(text),
      words = q.split(" ").filter(Boolean);
    const codes = words.filter((w) => /^[a-z]\d{1,4}$/.test(w));
    if (codes.length)
      return places.filter((l) =>
        codes.some(
          (w) =>
            w === (l.code || "").toLowerCase() ||
            w === (l.alt || "").toLowerCase(),
        ),
      );
    const phrases = places.filter(
      (l) =>
        l.n &&
        Object.values(l.n).some((name) => {
          const n = norm(name);
          return n.length >= 4 && (" " + q + " ").includes(" " + n + " ");
        }),
    );
    if (phrases.length) return phrases;
    const ignored = new Set([
      "campus",
      "block",
      "building",
      "floor",
      "where",
      "which",
      "there",
      "what",
      "about",
      "near",
      "here",
      "this",
      "that",
      "place",
      "room",
      "блок",
      "корпус",
      "этаж",
      "место",
      "куда",
      "туда",
      "рядом",
      "қабат",
      "ғимарат",
      "блогы",
      "қайда",
      "қалай",
      "жерге",
      "жанында",
    ]);
    const isIgnored = (w: string) =>
      [...ignored].some((term) => w.startsWith(term));
    const meaningful = words.filter((w) => w.length >= 4 && !isIgnored(w));
    const matches = (a: string, b: string) => {
      if (a === b || a.startsWith(b) || b.startsWith(a)) return true;
      if (!/[а-яәіңғүұқөһі]/u.test(a + b)) return false;
      let i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return i >= 4 && i >= Math.min(a.length, b.length) - 1;
    };
    return places.filter(
      (l) =>
        l.n &&
        Object.values(l.n).some((name) =>
          norm(name)
            .split(" ")
            .some(
              (part) =>
                part.length >= 4 &&
                !isIgnored(part) &&
                meaningful.some((word) => matches(word, part)),
            ),
        ),
    );
  }
  function chatStartPlace(fragment: string): Place | null {
    const res = analyzeFragment(fragment);
    return res.kind === "unique" ? res.place : null;
  }
  function chatOrigin(raw: string, q: string): string | null {
    const m =
      raw.match(
        /\bfrom\s+(.+?)(?:\s+(?:to|towards?)\s+(?:it|there|that\s+(?:place|room))\b|[?!.]|$)/i,
      ) || raw.match(/(?:^|\s)из\s+(.+?)(?:[?!.]|$)/i);
    if (!m) {
      const k = q.match(
        /(?:^|\s)([a-i]\d{1,3})\s*(?:дан|ден|тан|тен|нан|нен)(?:\s|$)/,
      );
      if (k) return k[1];
    }
    return m ? m[1].trim() : null;
  }
  function namedChatBlock(text: string): string | null {
    const q = norm(text),
      m =
        q.match(/(?:^|\s)(?:block|блок|корпус)\s+([a-iа-яі])(?:\s|$)/u) ||
        q.match(/(?:^|\s)([a-i])\s+блог(?:ы|ында|ыма)?(?:\s|$)/u);
    return m ? "blk-" + (CYR[m[1]] || m[1]).toUpperCase() : null;
  }
  // Resolve a follow-up only for supported, recognizable references and intents.
  function contextualAnswer(raw: string, input: AskInput): Draft | null {
    const here = input.here;
    const q = norm(raw),
      focus = knownChatPlace(input.focus);
    const ref =
      /(^|\s)(?:it|its|there|that|this|them|туда|там|оттуда|это|этого|этот|него|нему|ней|ол|оның|оған|одан|онда|сол|сонда|осы)(?=\s|$)/u.test(
        q,
      );
    const floor = /(?:\bfloor\b|\blevel\b|этаж|қабат)/u.test(q);
    const block = /(?:\bbuilding\b|\bblock\b|блок|корпус|ғимарат)/u.test(q);
    const routeIntent =
      /(?:\b(?:route|directions?|navigate|walk|get|go|reach|way)\b|маршрут|пройти|дойти|добраться|попасть|направлен|бағыт|қалай.*(?:бар|жет|жүр)|бару жолы)/u.test(
        q,
      );
    const near =
      /(?:\bnearby\b|\bnear\b|рядом|поблизости|возле|жанында|маңында|қасында)/u.test(
        q,
      );
    let sourceRef =
      raw.match(
        /\bfrom\s+(?:there|it|that\s+place|this\s+place)\s+to\s+(.+?)[?!.]*$/i,
      ) ||
      raw.match(
        /(?:оттуда|от\s+него|от\s+неё|от\s+нее)\s+(?:до|в|во|к|на)\s+(.+?)[?!.]*$/i,
      );
    if (!sourceRef) {
      const k = q.match(
        /(?:^|\s)(?:одан|сол жерден|осы жерден)\s+([a-i]\d{1,3})(?:\s|$)/u,
      );
      if (k) sourceRef = k;
    }
    if (sourceRef) {
      if (!focus) return { text: t("ctx_missing"), focusId: null };
      const destAnalysis = analyzeFragment(sourceRef[1]);
      if (destAnalysis.kind === "ambiguous") {
        const text = destAnalysis.roomNumber
          ? t("clarify_room_block", { n: destAnalysis.roomNumber })
          : t("clarify_route_end", { q: destAnalysis.label });
        return clarifyDraft(
          text,
          "route-end:" + destAnalysis.label,
          placeClarifyOptions(destAnalysis.places, (l) =>
            t("clarify_opt_route_from_to", {
              a: placeQueryToken(focus),
              b: placeQueryToken(l),
            }),
          ),
        );
      }
      if (destAnalysis.kind === "none")
        return {
          text: t("ctx_unknown_end", { p: sourceRef[1] }),
          focusId: focus.id,
        };
      const answer = routeAnswer(focus, destAnalysis.place, false);
      return { ...answer, focusId: destAnalysis.place.id };
    }
    const origin = chatOrigin(raw, q),
      fromOnly =
        !!origin &&
        ((/^from\s/u.test(q) && !/\s+to(?:ward|wards)?\s/u.test(q)) ||
          (/^из\s/u.test(q) && !/\s+(?:в|во|до|к|на)\s/u.test(q)) ||
          /^[a-i]\d{1,3}\s*(?:дан|ден|тан|тен|нан|нен)$/u.test(q));
    const mentioned = mentionedChatPlaces(raw, LOC),
      codeWords = q.split(" ").filter((w) => /^[a-z]\d{1,4}$/.test(w));
    const explicitBlock = namedChatBlock(raw);
    const differentPlace =
      (!!explicitBlock && (!focus || focus.id !== explicitBlock)) ||
      mentioned.some((l) => !focus || l.id !== focus.id) ||
      codeWords.some(
        (code) =>
          !focus ||
          (code !== (focus.code || "").toLowerCase() &&
            code !== (focus.alt || "").toLowerCase()),
      );
    const cat = catOf(q);
    const differentAnchor =
      cat &&
      (mentioned.some(
        (l) => !CATMATCH[cat](l) && (!focus || l.id !== focus.id),
      ) ||
        codeWords.some(
          (code) =>
            !focus ||
            (code !== (focus.code || "").toLowerCase() &&
              code !== (focus.alt || "").toLowerCase()),
        ));
    if (
      near &&
      cat &&
      (ref || /\bnearby\b|поблизости|жанында|маңында|қасында/u.test(q)) &&
      !differentAnchor
    ) {
      if (!focus) {
        if (
          /(?:\bnear\s+(?:it|there|that|this)\b|рядом\s+с\s+(?:ним|ней)|оның\s+(?:жанында|маңында|қасында))/u.test(
            q,
          )
        )
          return { text: t("ctx_missing"), focusId: null };
        return null;
      }
      const results = rank(focus, cat).slice(0, 4);
      return {
        text: t("bot_near", { p: shortName(focus) }),
        content: {
          kind: "places",
          items: results.map((x) =>
            placeSnapshot(x.l, whereOf(x.l) + " · " + hopsLabel(x.h)),
          ),
        },
        focusId: null,
      };
    }
    const implicitRoute =
      routeIntent &&
      !differentPlace &&
      /(?:\broute\b|\bdirections?\b|маршрут|бағыт)/u.test(q);
    if (
      ((routeIntent && ref) || fromOnly || (origin && ref) || implicitRoute) &&
      (!differentPlace || !!origin)
    ) {
      if (!focus) {
        if (implicitRoute && !ref && !origin) return routeDestClarification();
        return { text: t("ctx_missing"), focusId: null };
      }
      if (origin) {
        const startAnalysis = analyzeFragment(origin);
        if (startAnalysis.kind === "ambiguous") {
          const text = startAnalysis.roomNumber
            ? t("clarify_room_block", { n: startAnalysis.roomNumber })
            : t("clarify_route_start", { q: startAnalysis.label });
          return clarifyDraft(
            text,
            "route-start:" + startAnalysis.label,
            placeClarifyOptions(startAnalysis.places, (l) =>
              t("clarify_opt_route_from_to", {
                a: placeQueryToken(l),
                b: placeQueryToken(focus),
              }),
            ),
          );
        }
      }
      const start = origin
        ? chatStartPlace(origin)
        : here && knownChatPlace(here) && here !== focus.id
          ? BYID[here]
          : entrance;
      if (!start)
        return {
          text: t("ctx_unknown_start", { p: origin ?? undefined }),
          focusId: focus.id,
        };
      const answer = routeAnswer(start, focus, start.id === "c-entrance");
      return { ...answer, focusId: focus.id };
    }
    if ((floor || block) && !differentPlace && (!cat || ref)) {
      if (!focus) {
        if (!ref && !/(?:^|\s)(?:what|which|какой|каком|қай)(?:\s|$)/u.test(q))
          return null;
        return { text: t("ctx_missing"), focusId: null };
      }
      if (floor && focus.type === "block")
        return { text: t("ctx_floor_block"), focusId: focus.id };
      const text = floor
        ? t("ctx_floor", {
            p: shortName(focus),
            f: floorName(focus.f),
            b: blockName(focus.b),
          })
        : t("ctx_block", { p: shortName(focus), b: blockName(focus.b) });
      return { text, focusId: focus.id };
    }
    if (
      ref &&
      !differentPlace &&
      /(?:\bwhere\b|\bshow\b|\bfind\b|где|покажи|найти|қайда|көрсет)/u.test(q)
    ) {
      if (!focus) return { text: t("ctx_missing"), focusId: null };
      return {
        text: t("ctx_where", {
          p: shortName(focus),
          where: focus.type === "block" ? blockName(focus.b) : whereOf(focus),
        }),
        content: { kind: "places", items: [placeSnapshot(focus)] },
        focusId: focus.id,
      };
    }
    return null;
  }
  function chatFocusFromAnswer(
    raw: string,
    answer: Omit<Draft, "text">,
  ): string | null {
    if (Object.prototype.hasOwnProperty.call(answer, "focusId"))
      return knownChatPlace(answer.focusId)?.id ?? null;
    const c = answer.content;
    if (!c || c.kind === "clarify") return null;
    if (c.kind === "route") return knownChatPlace(c.to) ? c.to : null;

    const places = c.items
        .map((x) => x && knownChatPlace(x.id))
        .filter((place): place is Place => place !== null),
      mentions = mentionedChatPlaces(raw, places);
    const blockId = namedChatBlock(raw);
    if (blockId && places.some((l) => l.id === blockId)) return blockId;
    if (mentions.length === 1) return mentions[0].id;
    if (
      norm(raw)
        .split(" ")
        .some((w) => /^[a-z]\d{1,4}$/.test(w))
    )
      return null;
    return places.length === 1 ? places[0].id : null;
  }
  function chatFocusFromHistory(turns: readonly Turn[]): string | null {
    const last = turns[turns.length - 1];
    if (!last) return null;
    if (Object.prototype.hasOwnProperty.call(last, "contextLocation"))
      return knownChatPlace(last.contextLocation)?.id ?? null;
    return chatFocusFromAnswer(last.question, { content: last.content });
  }
  function ruleAnswer(raw: string, input: AskInput): Draft | null {
    const here = input.here;
    const q = norm(raw);
    if (!q) return null;
    if (
      /^(hi|hello|hey|help|привет|здравствуй|здравствуйте|помощь|помоги|сәлем|салем|сәлеметсіз бе|көмек)( |$)/.test(
        q,
      )
    )
      return { text: t("bot_hello") };
    if (/print|печат|принтер|басып шығар/.test(q))
      return { text: t("bot_print") };
    if (input.clarification) {
      const clarified = resolveClarification(raw, input.clarification, input);
      if (clarified) return clarified;
    }
    const followUp = contextualAnswer(raw, input);
    if (followUp) return followUp;
    // explicit "from A to B"
    let m =
      raw.match(/from\s+(.+?)\s+to\s+(.+?)[?.!]*$/i) ||
      raw.match(/(?:^|\s)из\s+(.+?)\s+(?:в|во|до|к|на)\s+(.+?)[?.!]*$/i) ||
      raw.match(
        /^(?:(?:route|маршрут|бағыт)\s*:\s*)?(.+?)\s*(?:→|->)\s*(.+?)[?.!]*$/i,
      ) ||
      raw.match(
        /^(\S+?)[\s-]*(?:дан|ден|тан|тен|нан|нен)\s+(.+?)(?:\s+(?:қалай|дейін|бару|жету).*)?[?.!]*$/i,
      );
    if (m) {
      const a = analyzeFragment(m[1]),
        b = analyzeFragment(m[2]);
      if (a.kind === "unique" && b.kind === "unique")
        return routeAnswer(a.place, b.place, false);
      if (a.kind === "ambiguous" && b.kind !== "none") {
        const destText =
          b.kind === "unique" ? placeQueryToken(b.place) : cleanFragment(m[2]);
        const text = a.roomNumber
          ? t("clarify_room_block", { n: a.roomNumber })
          : t("clarify_route_start", { q: a.label });
        return clarifyDraft(
          text,
          "route-start:" + a.label,
          placeClarifyOptions(a.places, (l) =>
            t("clarify_opt_route_from_to", {
              a: placeQueryToken(l),
              b: destText,
            }),
          ),
        );
      }
      if (a.kind === "unique" && b.kind === "ambiguous") {
        const text = b.roomNumber
          ? t("clarify_room_block", { n: b.roomNumber })
          : t("clarify_route_end", { q: b.label });
        return clarifyDraft(
          text,
          "route-end:" + b.label,
          placeClarifyOptions(b.places, (l) =>
            t("clarify_opt_route_from_to", {
              a: placeQueryToken(a.place),
              b: placeQueryToken(l),
            }),
          ),
        );
      }
    }
    // "how do I get to X"
    m =
      raw.match(
        /(?:how (?:do i|can i|to)?\s*(?:get|go) to|directions to|route to|way to|take me to|navigate to|go to)\s+(.+?)[?.!]*$/i,
      ) ||
      raw.match(
        /(?:как\s+(?:мне\s+)?(?:пройти|дойти|добраться|попасть)|маршрут|дорога|проведи)\s+(?:до|в|во|к|на)?\s*(.+?)[?.!]*$/i,
      ) ||
      raw.match(
        /^(.+?)\s+(?:қалай\s+(?:барамын|баруға|барам|жетемін|барады)|бару жолы|дейін жол).*$/i,
      );
    if (m) {
      const b = analyzeFragment(m[1]);
      if (b.kind === "unique") {
        const a =
          here && BYID[here] && here !== b.place.id ? BYID[here] : entrance;
        return routeAnswer(a, b.place, a.id === "c-entrance");
      }
      if (b.kind === "ambiguous") {
        const text = b.roomNumber
          ? t("clarify_room_block", { n: b.roomNumber })
          : t("clarify_route_end", { q: b.label });
        return clarifyDraft(
          text,
          "route-end:" + b.label,
          placeClarifyOptions(b.places, (l) =>
            t("clarify_opt_route_to", { p: placeQueryToken(l) }),
          ),
        );
      }
    }
    const generic = genericClarification(raw, q);
    if (generic) return generic;
    const cat = catOf(q);
    if (cat) {
      const hasProximity =
        /\b(?:near|nearby|at|around|close to)\b|рядом|поблизости|возле|около|жанында|маңында|қасында/u.test(
          q,
        );
      if (!hasProximity) {
        const toks = meaningfulTokens(raw);
        const isBareCategory =
          toks.length === 1 &&
          /^(?:food|eat|eating|hungry|lunch|canteen|cafeteria|meal|snack|coffee|cafe|drink|study|library|wifi|quiet|read|doctor|medical|sick|health|nurse|shop|market|buy|store|sport|tennis|еда|поесть|обед|столовая|кофе|кафе|учеба|библиотека|врач|медпункт|магазин|маркет|спорт|теннис|тамақ|асхана|оқу|кітапхана|дәрігер|дүкен)$/u.test(
            toks[0],
          );
        if (!isBareCategory) {
          const specific = analyzeFragment(raw);
          if (specific.kind === "unique" && specific.place.n) {
            return {
              text: t("bot_one"),
              content: {
                kind: "places",
                items: [placeSnapshot(specific.place)],
              },
              focusId: specific.place.id,
            };
          }
          if (specific.kind === "ambiguous" && toks.length >= 2) {
            return clarifyDraft(
              t("clarify_place", { q: specific.label }),
              "place:" + specific.label,
              placeClarifyOptions(specific.places, (l) =>
                t("clarify_opt_where", { p: placeQueryToken(l) }),
              ),
            );
          }
        }
      }
      const lm =
        raw.match(/\b(?:near|at|around|close to)\s+(.+?)[?.!]*$/i) ||
        raw.match(/(?:рядом с|возле|около|недалеко от|у)\s+(.+?)[?.!]*$/i) ||
        raw.match(
          /^(.+?)[\s-]*(?:жанында|маңында|қасында|жанындағы|маңындағы)/i,
        );
      let at: Place | null = null;
      if (lm) {
        const anchor = analyzeFragment(lm[1]);
        if (anchor.kind === "ambiguous") {
          const text = anchor.roomNumber
            ? t("clarify_room_block", { n: anchor.roomNumber })
            : t("clarify_place", { q: anchor.label });
          return clarifyDraft(
            text,
            "near:" + anchor.label,
            placeClarifyOptions(anchor.places, (l) =>
              raw.replace(lm[1].trim(), placeQueryToken(l)),
            ),
          );
        }
        if (anchor.kind === "unique") at = anchor.place;
      }
      if (at && CATMATCH[cat](at)) at = null;
      if (!at && here && BYID[here]) at = BYID[here];
      if (at) {
        const r = rank(at, cat).slice(0, 4);
        return {
          here: at.id,
          text: t("bot_near", { p: shortName(at) }),
          content: {
            kind: "places",
            items: r.map((x) =>
              placeSnapshot(x.l, whereOf(x.l) + " · " + hopsLabel(x.h)),
            ),
          },
        };
      }
      const all = LOC.filter(CATMATCH[cat]).slice(0, 6);
      return {
        text: t("bot_near_all"),
        content: { kind: "places", items: all.map((l) => placeSnapshot(l)) },
      };
    }
    const toks = meaningfulTokens(raw);
    const codeTokens = [
      ...new Set(toks.filter((w) => /^[a-i]\d{2,3}$/.test(w))),
    ];
    if (codeTokens.length === 2) {
      const pair = codeTokens
        .map((c) =>
          LOC.find(
            (l) =>
              (l.code || "").toLowerCase() === c ||
              (l.alt || "").toLowerCase() === c,
          ),
        )
        .filter((l): l is Place => Boolean(l));
      if (pair.length === 2 && pair[0].id !== pair[1].id) {
        const [p1, p2] = pair;
        return clarifyDraft(
          t("clarify_two_places", { a: shortName(p1), b: shortName(p2) }),
          `pair:${p1.id}:${p2.id}`,
          [
            {
              label: t("clarify_opt_route_label", {
                a: shortName(p1),
                b: shortName(p2),
              }),
              query: t("clarify_opt_route_from_to", {
                a: placeQueryToken(p1),
                b: placeQueryToken(p2),
              }),
            },
            {
              label: t("clarify_opt_route_label", {
                a: shortName(p2),
                b: shortName(p1),
              }),
              query: t("clarify_opt_route_from_to", {
                a: placeQueryToken(p2),
                b: placeQueryToken(p1),
              }),
            },
            {
              id: p1.id,
              label: placeLabel(p1),
              detail: whereOf(p1),
              query: t("clarify_opt_where", { p: placeQueryToken(p1) }),
            },
            {
              id: p2.id,
              label: placeLabel(p2),
              detail: whereOf(p2),
              query: t("clarify_opt_where", { p: placeQueryToken(p2) }),
            },
          ],
        );
      }
    }
    const analyzed = analyzeFragment(raw);
    if (analyzed.kind === "unique") {
      return {
        text: t("bot_one"),
        content: { kind: "places", items: [placeSnapshot(analyzed.place)] },
        focusId: analyzed.place.id,
      };
    }
    if (analyzed.kind === "ambiguous") {
      const text = analyzed.roomNumber
        ? t("clarify_room_block", { n: analyzed.roomNumber })
        : t("clarify_place", { q: analyzed.label });
      return clarifyDraft(
        text,
        "place:" + analyzed.label,
        placeClarifyOptions(analyzed.places, (l) =>
          t("clarify_opt_where", { p: placeQueryToken(l) }),
        ),
      );
    }
    if (!toks.length) {
      return clarifyDraft(
        t("clarify_vague"),
        "vague",
        translatedList(lang, "ex").map((example) => ({
          label: example,
          query: example,
        })),
      );
    }
    return { text: t("bot_none"), none: true };
  }
  function routeAnswer(a: Place, b: Place, fromEntrance: boolean): Draft {
    const R = route(a, b);
    if (R.same) return { text: t("same"), focusId: b.id, here: a.id };

    return {
      here: a.id,
      text: t("bot_route", { a: shortName(a), b: shortName(b) }),
      content: {
        kind: "route",
        from: a.id,
        to: b.id,
        path: R.path.slice(),
        steps: R.steps.slice(),
        ef: R.ef,
        target: b.code || nameOf(b),
        isBlock: b.type === "block",
        entranceNote: fromEntrance ? t("bot_from_entrance") : "",
      },
    };
  }
  function finish(input: AskInput, draft: Draft): Answer {
    return {
      text: draft.text,
      content: draft.content ?? null,
      focus: chatFocusFromAnswer(input.question, draft),
      here: draft.here ?? input.here,
    };
  }
  function ask(input: AskInput): Answer {
    return finish(
      input,
      ruleAnswer(input.question, input) ?? { text: t("bot_none") },
    );
  }
  function tryAsk(input: AskInput): Answer | null {
    const draft = ruleAnswer(input.question, input);
    return draft && !draft.none ? finish(input, draft) : null;
  }
  return {
    ask,
    tryAsk,
    search,
    route,
    blockName,
    floorName,
    shortName,
    whereOf,
    nameOf,
    miniTitle,
    chatFocusFromHistory,
  };
}
