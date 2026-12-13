import type { Campus, Place, Route, Session, Turn } from "@sdu/shared";
import type { Api } from "./api/client";
import type { BrowserState, Block, View } from "./state/types";
import type { CachedRoute } from "./state/route-cache";
import { $, $$, esc, ico, isPhone, col } from "./ui/dom";
import { z } from "zod";
import { createChatView } from "./pages/chat";
import { createAccountView } from "./pages/account";
type SheetMode =
  | { kind: "route" }
  | { kind: "place"; id: string }
  | { kind: "block"; b: Block }
  | { kind: "hwing" };
type FullRoute = Extract<Route, { same?: false }>;
import {
  blockSchema,
  campusTools,
  feedbackExport,
  languageSchema,
  norm,
} from "@sdu/shared";
import { NetworkError, RequestError } from "./api/client";
import { detectLanguage, translate } from "./i18n";
import { registerOffline } from "./pwa/register";
import {
  readGuestFavorites,
  readGuestTurns,
  restoreSession,
  guestChatKey,
  guestFavoritesKey,
} from "./state/account";
import { store } from "./state/storage";
import { createRouteCache } from "./state/route-cache";
import { createPlaces } from "./pages/places";
import { renderGoogle } from "./pages/google";
import { createMap } from "./ui/map";
import { createSpeech } from "./ui/speech";
export async function mountNavigator(
  campus: Campus,
  api: Api,
  initialSession: Session | null,
) {
  const {
    places: LOC,
    faculty: FAC,
    order: ORDER,
    anchors: ANCH,
    wings: WING,
    barrels: BARREL,
  } = campus;
  const BYID: Record<string, Place> = Object.assign(
    Object.create(null),
    Object.fromEntries(LOC.map((place) => [place.id, place])),
  );
  const ICON: Partial<Record<Place["type"], string>> = {
    classroom: "room",
    lecture_hall: "lecture",
    block: "blocks",
  };
  const CATS: BrowserState["cat"][] = [
    "all",
    "rooms",
    "halls",
    "food",
    "study",
    "health",
    "services",
    "sport",
  ];
  const S: BrowserState = {
    lang: "en",
    tab: "search",
    view: "search",
    floor: 1,
    sel: null,
    selBlock: null,
    route: { from: null, to: null },
    routeRes: null,
    here: null,
    recent: [],
    favorites: [],
    favStorageError: false,
    cachedRoutes: [],
    routeStorageError: false,
    cat: "all",
    chatHistory: [],
    chatStorageError: false,
    chatFocus: null,
    user: null,
    acctPrev: null,
    showRoute: false,
    prevTab: "search",
  };
  const t = (
    key: string,
    values?: Record<string, string | number | undefined>,
  ) => translate(S.lang, key, values);
  function tileHTML(l: Place) {
    const label =
      l.type === "lecture_hall"
        ? l.alt
        : l.code
          ? l.code
          : l.type === "block"
            ? l.b
            : null;
    return `<span class="tile" style="--c:${col(l.b)}">${label ? esc(label) : ico(l.icon || ICON[l.type] || "pin")}</span>`;
  }

  const engines = {
    en: campusTools(campus, "en"),
    ru: campusTools(campus, "ru"),
    kk: campusTools(campus, "kk"),
  };
  const tools = () => engines[S.lang];
  const nameOf = (place: Place) => tools().nameOf(place);
  const whereOf = (place: Place) => tools().whereOf(place);
  const shortName = (place: Place) => tools().shortName(place);
  const miniTitle = (place: Place) => tools().miniTitle(place);
  const floorName = (floor: number) => tools().floorName(floor);
  const blockName = (block: Block) => tools().blockName(block);
  const route = (from: Place, to: Place) => tools().route(from, to);
  const search = (q: string, limit: number) => tools().search(q, limit);
  const {
    speech,
    speechControlsHTML,
    syncSpeechControls,
    stopSpeech,
    setSpeechRoute,
    playSpeech,
    pauseSpeech,
  } = createSpeech({ S, $$, t, esc, ico });
  const { drawMap, setVB, ptOf, zoom, focusAt, fitPts, reset } = createMap({
    S,
    $,
    $$,
    t,
    esc,
    col,
    ORDER,
    ANCH,
    FAC,
    BARREL,
    LOC,
    BYID,
    WING,
    blockName,
    nameOf,
    isPhone,
  });
  const {
    ROUTE_CACHE_KEY,
    validCachedRoute,
    readCachedRoutes,
    restoreCachedRoute,
    rememberRoute,
    cacheDate,
    renderCachedRoutes,
  } = createRouteCache({
    S,
    BYID,
    ORDER,
    $,
    t,
    esc,
    ico,
    shortName,
    store,
    tileHTML,
  });
  const {
    applyI18n,
    renderQuick,
    renderNext,
    stationSub,
    renderSpine,
    favoriteButton,
    syncFavoriteButtons,
    renderPopular,
    renderRecent,
    renderFavorites,
    addRecent,
    cardHTML,
    qSuggest,
    closeSearchSuggestions,
    updateSuggestionSelection,
    showSearchSuggestions,
    chooseSearchSuggestion,
    renderResults,
    renderCats,
    renderPlaces,
    renderLegend,
    clearExpanded,
    expand,
  } = createPlaces({
    S,
    $,
    $$,
    t,
    esc,
    ico,
    LOC,
    ORDER,
    FAC,
    CATS,
    BYID,
    store,
    col,
    tileHTML,
    nameOf,
    shortName,
    whereOf,
    blockName,
    floorName,
    norm,
    search,
    showOnMap,
    campus,
    blockBodyHTML,
    isPhone,
  });
  const { renderChatStatus, renderChatHistory, renderAskEx } = createChatView({
    S,
    BYID,
    t,
    whereOf,
    miniTitle,
    tileHTML,
    summaryHTML,
  });
  const { showAcctErr, renderAccount } = createAccountView(S, t);
  const offline: {
    state: Parameters<Parameters<typeof registerOffline>[0]>[0];
  } = { state: "preparing" };
  function renderOfflineStatus() {
    const key = {
      file: "offline_file",
      preparing: "offline_preparing",
      ready: "offline_ready",
      unavailable: "offline_unavailable",
      conflict: "offline_conflict",
      error: "offline_error",
    }[offline.state];
    $("#offline-status").innerHTML =
      `${ico("info")}<span>${esc(t(key))}${navigator.onLine === false ? " " + esc(t("offline_disconnected")) : ""}</span>`;
  }
  function renderAll() {
    applyI18n();
    renderQuick();
    renderNext();
    renderOfflineStatus();
    renderCachedRoutes();
    renderSpine();
    renderPopular();
    renderRecent();
    const results = renderResults();
    if (qSuggest.open) showSearchSuggestions(results);
    renderCats();
    renderPlaces();
    renderFavorites();
    renderLegend();
    renderAskEx();
    renderAccount();
    drawMap();
    renderSheet();
    if (S.view === "route") renderRoute();
  }
  let sheetMode: SheetMode | null = null;
  function blockBodyHTML(b: Block) {
    const fac = FAC[b];
    const fl = [
      ...new Set(
        LOC.filter((l) => l.b === b && l.type !== "block").map((l) => l.f),
      ),
    ].sort();
    const roomsHere = LOC.filter(
      (l) =>
        l.b === b &&
        l.f === S.floor &&
        (l.type === "classroom" || l.type === "lecture_hall") &&
        (b !== "H" || !l.hwing),
    );
    const svcs = LOC.filter((l) => l.b === b && l.n);
    return `<dl class="kv">${fac ? `<dt>${esc(t("faculty"))}</dt><dd>${esc(fac[S.lang])}</dd>` : ""}<dt>${esc(t("floors"))}</dt><dd>${fl.map(floorName).join(", ") || "—"}</dd></dl>
 <div style="display:flex;flex-direction:column;gap:8px"><div class="row between"><h2>${esc(t("rooms_on", { f: floorName(S.floor) }))}</h2><div class="seg">${fl
   .filter((f) => f <= 3)
   .map(
     (f) =>
       `<button data-act="floor" data-f="${f}" aria-pressed="${S.floor === f}">${f}F</button>`,
   )
   .join("")}</div></div>
 ${
   roomsHere.length
     ? `<div class="roomlist">${roomsHere
         .sort((a, c) =>
           a.code!.localeCompare(c.code!, undefined, { numeric: true }),
         )
         .map(
           (l) =>
             `<button data-act="open" data-id="${l.id}">${esc(l.type === "lecture_hall" ? l.alt + " · " + l.code : l.code)}</button>`,
         )
         .join("")}</div>`
     : `<p class="sub" style="margin:0">${esc(t("no_rooms"))}</p>`
 }</div>
 ${b === "H" ? `<div class="acts"><button class="btn" data-act="hwing">${ico("blocks")}${esc(t("hwing_open"))}</button></div>` : ""}
 <div style="display:flex;flex-direction:column;gap:6px"><h2>${esc(t("services"))}</h2>${svcs.length ? `<div class="fl">${svcs.map((l) => `<button data-act="open" data-id="${l.id}">${tileHTML(l)}<span class="res-main"><b>${esc(nameOf(l))}</b><small>${esc(floorName(l.f))}</small></span></button>`).join("")}</div>` : `<p class="sub" style="margin:0">${esc(t("none_known"))}</p>`}</div>
 <div class="acts"><button class="btn primary" data-act="route" data-id="blk-${b}">${ico("route")}${esc(t("route_here"))}</button><button class="btn" data-act="blocksearch" data-b="${b}">${ico("search")}${esc(t("search_block"))}</button></div>`;
  }
  function hwingBodyHTML() {
    const hw = LOC.filter((l) => l.b === "H" && l.hwing === 1);
    const sortByCode = (list: Place[]) =>
      list.slice().sort((a, c) =>
        (a.code ?? "").localeCompare(c.code ?? "", undefined, {
          numeric: true,
        }),
      );
    const basement = sortByCode(
      hw.filter((l) => l.type === "classroom" && /^H0\d$/.test(l.code ?? "")),
    );
    const f1 = sortByCode(
      hw.filter(
        (l) =>
          l.type === "classroom" && l.f === 1 && !/^H0\d$/.test(l.code ?? ""),
      ),
    );
    const f2 = sortByCode(
      hw.filter((l) => l.type === "classroom" && l.f === 2),
    );
    const f3 = hw.filter((l) => l.f === 3);
    const roomGroup = (heading: string, rooms: Place[]) =>
      `<div style="display:flex;flex-direction:column;gap:8px"><h2>${esc(heading)}</h2><div class="roomlist">${rooms
        .map(
          (l) =>
            `<button data-act="open" data-id="${l.id}">${esc(l.code ?? nameOf(l))}</button>`,
        )
        .join("")}</div></div>`;
    return `${roomGroup(t("basement"), basement)}
 ${roomGroup(floorName(1), f1)}
 ${roomGroup(floorName(2), f2)}
 <div style="display:flex;flex-direction:column;gap:6px"><h2>${esc(floorName(3))}</h2><div class="fl">${f3
   .map(
     (l) =>
       `<button data-act="open" data-id="${l.id}">${tileHTML(l)}<span class="res-main"><b>${esc(nameOf(l))}</b><small>${esc(floorName(l.f))}</small></span></button>`,
   )
   .join("")}</div></div>
 <div class="acts"><button class="btn primary" data-act="route" data-id="blk-H">${ico("route")}${esc(t("route_here"))}</button><button class="btn" data-act="block" data-b="H">${ico("blocks")}${esc(blockName("H"))}</button></div>`;
  }
  function renderSheet() {
    const sh = $("#sheet");
    if (!sheetMode) {
      sh.hidden = true;
      $("#mapwrap").classList.remove("has-sheet");
      return;
    }
    sh.hidden = false;
    $("#mapwrap").classList.add("has-sheet");
    let title = "",
      body = "",
      favorite = "";
    if (sheetMode.kind === "place") {
      const l = BYID[sheetMode.id];
      title = `<b>${esc(l.code ? (l.type === "lecture_hall" ? l.alt + " · " + l.code : l.code) : nameOf(l))}</b><small>${esc(l.code ? nameOf(l) : whereOf(l))}</small>`;
      body = cardHTML(l, { noMap: true, start: true });
      favorite = favoriteButton(l);
    } else if (sheetMode.kind === "block") {
      const b = sheetMode.b;
      title = `<b style="color:${col(b)}">${esc(blockName(b))}</b><small>${esc(stationSub(b))}</small>`;
      body = blockBodyHTML(b);
      favorite = favoriteButton(BYID["blk-" + b]);
    } else if (sheetMode.kind === "hwing") {
      title = `<b style="color:${col("H")}">${esc(t("hwing_title"))}</b><small>${esc(t("hwing_sub"))}</small>`;
      body = hwingBodyHTML();
      favorite = favoriteButton(BYID["blk-H"]);
    } else if (sheetMode.kind === "route" && S.routeRes) {
      const R = S.routeRes;
      title = `<b>${esc(shortName(R.from))} → ${esc(shortName(R.to))}</b><small>${esc(t("approx"))}</small>`;
      body = R.same
        ? `<p>${esc(t("same"))}</p>`
        : `${summaryHTML(R.path, R.ef, R.to.type === "block" ? null : (R.to.code ?? nameOf(R.to)))}${speechControlsHTML()}<ol class="steps">${R.steps.map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ol><div class="note warn">${ico("alert")}<span>${esc(t("route_note"))}</span></div>`;
    }
    $("#sheet-t").innerHTML = title;
    $("#sheet-b").innerHTML = body;
    $("#sheet-fav").innerHTML = favorite;
    syncSheetHandle();
    syncSpeechControls();
  }
  function openSheet(m: SheetMode) {
    sheetMode = m;
    sheetCollapsed(false);
    renderSheet();
  }
  /* drag the sheet on phones */
  (function () {
    const g = $("#grab"),
      sh = $("#sheet"),
      handle = $("#sheet-handle");
    let y0: number | null = null,
      dy = 0;
    g.addEventListener("pointerdown", (e) => {
      const button =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!isPhone() || (button && button !== handle)) return;
      y0 = e.clientY;
      dy = 0;
      sh.style.transition = "none";
      g.setPointerCapture(e.pointerId);
    });
    g.addEventListener("pointermove", (e) => {
      if (y0 == null) return;
      dy = e.clientY - y0;
      const base = sh.classList.contains("collapsed")
        ? sh.offsetHeight - 92
        : 0;
      sh.style.transform = `translateY(${Math.max(0, base + dy)}px)`;
    });
    const end = () => {
      if (y0 == null) return;
      sh.style.transition = "";
      sh.style.transform = "";
      const wasCol = sh.classList.contains("collapsed");
      if (Math.abs(dy) < 6) sheetCollapsed(!wasCol);
      else if (dy > 60) {
        if (wasCol) {
          if (sheetMode && sheetMode.kind === "route") stopSpeech();
          sheetMode = null;
          S.selBlock = null;
          renderSheet();
          drawMap();
        } else sheetCollapsed(true);
      } else if (dy < -40) sheetCollapsed(false);
      y0 = null;
    };
    g.addEventListener("pointerup", end);
    g.addEventListener("pointercancel", end);
    handle.addEventListener("click", (e) => {
      if (e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
      }
    }); // pointer gestures are handled above; keyboard clicks still toggle
  })();

  /* =========================================================
   9. ROUTE VIEW
   ========================================================= */
  function summaryHTML(path: Block[], floor: number, target: string | null) {
    const parts = path.map(
      (b) => `<span style="--c:${col(b)}"><i></i>${b}</span>`,
    );
    let h = parts.join("<em>→</em>");
    if (floor > 1 && target !== null) h += `<em>→</em><span>${floor}F</span>`;
    if (target !== null) h += `<em>→</em><span>${esc(target)}</span>`;
    return `<div class="summary" aria-label="${esc(path.map(blockName).join(", "))}">${h}</div>`;
  }
  function metroHTML(R: FullRoute) {
    const items = [];
    const n = R.path.length;
    R.path.forEach((b, i) => {
      const first = i === 0,
        last = i === n - 1;
      let title = blockName(b),
        sub = stationSub(b),
        cls = "";
      if (first) {
        title =
          R.from.type === "block"
            ? blockName(b)
            : R.from.code
              ? R.from.type === "lecture_hall"
                ? R.from.alt + " · " + R.from.code
                : R.from.code
              : nameOf(R.from);
        sub = blockName(b) + " · " + floorName(R.sf);
      } else if (!last) cls = "pass";
      if (last && !first) {
        title = blockName(b);
      }
      items.push(
        `<li class="${cls}" style="--c:${col(b)}"><span class="dot"></span><button class="st" data-act="block" data-b="${b}"><span class="L">${b}</span><span class="T"><b>${esc(title)}</b><small>${esc(sub)}</small></span></button></li>`,
      );
    });
    const lb = R.path[n - 1];
    if (R.ef !== (n === 1 ? R.sf : 1) && R.to.type !== "block")
      items.push(
        `<li class="stair" style="--c:${col(lb)}"><span class="dot"></span><div class="st"><span class="L">${ico("stairs")}</span><span class="T"><b>${esc(t("floor_change", { f: floorName(R.ef) }))}</b></span></div></li>`,
      );
    if (R.to.type !== "block" || n === 1)
      items.push(
        `<li class="end" style="--c:${col(lb)}"><span class="dot"></span><div class="st"><span class="L">${ico("pin")}</span><span class="T"><b>${esc(R.to.code ? (R.to.type === "lecture_hall" ? R.to.alt + " · " + R.to.code : R.to.code) : nameOf(R.to))}</b><small>${esc(R.to.code ? nameOf(R.to) : whereOf(R.to))}</small></span></div></li>`,
      );
    else {
      items[items.length - 1] = items[items.length - 1].replace(
        '<li class="',
        '<li class="end ',
      );
    }
    return `<ul class="metro card" style="padding:6px 8px 6px 4px">${items.join("")}</ul>`;
  }
  function renderRoute(cached?: CachedRoute) {
    const f = S.route.from && BYID[S.route.from],
      to = S.route.to && BYID[S.route.to];
    const rf = $<HTMLInputElement>("#rf"),
      rt = $<HTMLInputElement>("#rt");
    if (document.activeElement !== rf) rf.value = f ? labelInput(f) : rf.value;
    if (document.activeElement !== rt)
      rt.value = to ? labelInput(to) : rt.value;
    const out = $("#rout");
    if (!f || !to) {
      S.routeRes = null;
      setSpeechRoute(null);
      out.innerHTML = `<p class="sub">${esc(t("need_both"))}</p>`;
      return;
    }
    const useCache =
      cached &&
      validCachedRoute(cached) &&
      cached.from === f.id &&
      cached.to === to.id &&
      cached.lang === S.lang;
    const R = useCache ? restoreCachedRoute(cached) : route(f, to);
    S.routeRes = R;
    setSpeechRoute(R);
    if (R.same) {
      out.innerHTML = `<div class="card">${esc(t("same"))}</div>`;
      return;
    }
    rememberRoute(R, useCache ? cached : null);
    out.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px"><span class="tag">${esc(t("approx"))}</span>${summaryHTML(R.path, R.ef, R.to.type === "block" ? null : (R.to.code ?? nameOf(R.to)))}</div>
 ${useCache ? `<div class="note">${ico("info")}<span>${esc(t("offline_routes_saved", { date: cacheDate(cached.generatedAt) }))}</span></div>` : ""}
 ${metroHTML(R)}
 <div style="display:flex;flex-direction:column;gap:10px"><h2>${esc(t("steps"))}</h2>${speechControlsHTML()}<ol class="steps">${R.steps.map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ol></div>
 <div class="note warn">${ico("alert")}<span>${esc(t("route_note"))}</span></div>
 <div class="acts"><button class="btn primary" data-act="routemap">${ico("map")}${esc(t("view_map"))}</button></div>`;
    syncSpeechControls();
  }
  function labelInput(l: Place) {
    return l.type === "block"
      ? blockName(l.b)
      : l.code
        ? (l.type === "lecture_hall" ? l.alt + " · " + l.code : l.code) +
          " — " +
          nameOf(l)
        : nameOf(l);
  }
  function openRoute(o: { from?: string; to?: string; cached?: CachedRoute }) {
    if (o.to) S.route.to = o.to;
    if (o.from) S.route.from = o.from;
    if (!S.route.from)
      S.route.from = S.here && S.here !== S.route.to ? S.here : "c-entrance";
    if (S.route.from === S.route.to && o.to) S.route.from = "c-entrance";
    S.prevTab = S.tab;
    setView("route");
    renderRoute(o.cached);
    S.showRoute = true;
    drawMap();
    if (!isPhone()) showRouteOnMap(false);
    if (S.route.from) S.here = S.route.from;
  }
  function showRouteOnMap(switchTab: boolean) {
    const R = S.routeRes;
    if (!R || R.same) return;
    S.showRoute = true;
    S.sel = null;
    S.selBlock = null;
    if (switchTab && isPhone()) {
      setView("map", true);
      openSheet({ kind: "route" });
      sheetCollapsed(true);
    } else if (!isPhone()) {
      sheetMode = null;
      renderSheet();
    }
    drawMap();
    const pts = [
      ptOf(R.from),
      ...R.path.map((b) => ANCH[b]),
      ptOf(R.to),
    ].filter(Boolean);
    requestAnimationFrame(() => fitPts(pts));
  }
  function syncSheetHandle() {
    const collapsed = $("#sheet").classList.contains("collapsed"),
      handle = $("#sheet-handle"),
      body = $("#sheet-b"),
      label = t(collapsed ? "sheet_expand" : "sheet_collapse");
    handle.setAttribute("aria-expanded", String(!collapsed));
    handle.setAttribute("aria-label", label);
    handle.title = label;
    body.inert = collapsed;
    if (collapsed) body.setAttribute("aria-hidden", "true");
    else body.removeAttribute("aria-hidden");
  }
  function sheetCollapsed(v: boolean) {
    $("#sheet").classList.toggle("collapsed", v);
    syncSheetHandle();
  }
  /* autocomplete for From/To */
  function attachSugg(input: HTMLInputElement, key: "from" | "to") {
    const box = input.parentElement!.querySelector<HTMLElement>(".sugg")!;
    let items: Place[] = [],
      idx = -1;
    const close = () => {
      box.hidden = true;
      idx = -1;
    };
    const show = () => {
      items = search(input.value || "", 7);
      if (!input.value.trim())
        items = [
          "c-entrance",
          "b-lib",
          "D218",
          "g-medical",
          "e-redcanteen",
        ].map((id) => BYID[id]);
      box.innerHTML = items
        .map(
          (l, i) =>
            `<button type="button" data-i="${i}" class="${i === idx ? "on" : ""}">${tileHTML(l)}<span class="res-main"><b>${esc(l.code ? (l.type === "lecture_hall" ? l.alt + " · " + l.code : l.code) : nameOf(l))}</b><small>${esc(l.code ? nameOf(l) + " · " + whereOf(l) : whereOf(l))}</small></span></button>`,
        )
        .join("");
      box.hidden = !items.length;
    };
    const pick = (l: Place) => {
      S.route[key] = l.id;
      input.value = labelInput(l);
      close();
      renderRoute();
      S.showRoute = true;
      drawMap();
      if (!isPhone()) showRouteOnMap(false);
    };
    input.addEventListener("focus", () => {
      input.select();
      show();
    });
    input.addEventListener("input", () => {
      if (speech.state !== "idle") stopSpeech();
      idx = -1;
      show();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        idx = Math.min(items.length - 1, idx + 1);
        show();
        e.preventDefault();
      } else if (e.key === "ArrowUp") {
        idx = Math.max(0, idx - 1);
        show();
        e.preventDefault();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const l = items[idx >= 0 ? idx : 0];
        if (l) pick(l);
        else {
          $("#rout").innerHTML =
            `<div class="note warn">${ico("alert")}<span>${esc(t("unknown", { q: input.value }))}</span></div>`;
        }
      } else if (e.key === "Escape") close();
    });
    box.addEventListener("pointerdown", (e) => e.preventDefault());
    box.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest("button") : null;
      if (b) pick(items[Number(b.dataset.i)]);
    });
    input.addEventListener("blur", () =>
      setTimeout(() => {
        close();
        const cur = S.route[key] && BYID[S.route[key]];
        if (cur) input.value = labelInput(cur);
      }, 120),
    );
  }
  attachSugg($<HTMLInputElement>("#rf"), "from");
  attachSugg($<HTMLInputElement>("#rt"), "to");
  $("#askform").addEventListener("submit", (e) => {
    e.preventDefault();
    const i = $<HTMLInputElement>("#askq");
    ask(i.value);
    i.value = "";
    i.focus();
  });
  function openAccount() {
    S.acctPrev = S.view === "account" ? S.acctPrev : S.view;
    showAcctErr(null);
    setView("account");
    renderAccount();
    refreshGoogle();
  }
  function setView(v: View, keepSpeech?: boolean) {
    if (v !== "route" && !keepSpeech) stopSpeech();
    if (v !== "search") closeSearchSuggestions();
    S.view = v;
    if (v !== "route" && v !== "account") S.tab = v;
    document.body.dataset.tab = v;
    ["search", "map", "places", "favorites", "ask", "account", "route"].forEach(
      (x) => {
        const el = $("#v-" + x);
        if (x === "map") {
          el.hidden = !(v === "map");
        } else el.hidden = x !== v;
      },
    );
    $$(".tab").forEach((b) => {
      if (b.dataset.tab === v) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    $("#panel").scrollTop = 0;
    if (v === "map" && isPhone()) requestAnimationFrame(() => setVB());
  }
  function showOnMap(id: string) {
    const l = BYID[id];
    if (!l) return;
    stopSpeech();
    S.sel = l.type === "block" ? null : id;
    S.selBlock = l.type === "block" ? l.b : null;
    S.showRoute = false;
    if (l.type !== "block" && l.f !== S.floor) S.floor = l.f <= 3 ? l.f : 1;
    addRecent(id);
    if (isPhone()) setView("map");
    if (l.type === "block") openSheet({ kind: "block", b: l.b });
    else openSheet({ kind: "place", id });
    drawMap();
    const p = ptOf(l);
    if (p)
      requestAnimationFrame(() =>
        focusAt(p[0], p[1], l.type === "block" ? 300 : 240),
      );
  }
  function selectBlock(b: Block) {
    stopSpeech();
    S.selBlock = b;
    S.sel = null;
    S.showRoute = false;
    if (isPhone()) setView("map");
    openSheet({ kind: "block", b });
    drawMap();
    const p = ANCH[b];
    requestAnimationFrame(() =>
      focusAt(
        p[0],
        p[1] + (["D", "E", "F", "G", "H", "I"].includes(b) ? 0 : 20),
        320,
      ),
    );
  }
  function selectHwing() {
    stopSpeech();
    S.selBlock = "H";
    S.sel = null;
    S.showRoute = false;
    if (isPhone()) setView("map");
    openSheet({ kind: "hwing" });
    drawMap();
    requestAnimationFrame(() => focusAt(386, 98, 280));
  }
  document.addEventListener("click", (e) => {
    const a =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>("[data-act]")
        : null;
    if (!a) return;
    const act = a.dataset.act,
      id = a.dataset.id ?? "";
    switch (act) {
      case "tab":
        setView(a.dataset.tab as View);
        if (a.dataset.tab === "search")
          setTimeout(() => {
            if (!isPhone()) $<HTMLInputElement>("#q").focus();
          }, 0);
        if (a.dataset.tab === "ask")
          setTimeout(
            () =>
              $("#thread").lastElementChild &&
              $("#thread").lastElementChild?.scrollIntoView({ block: "end" }),
            0,
          );
        break;
      case "lang": {
        const lang = languageSchema.parse(a.dataset.lang);
        if (S.lang !== lang) {
          stopSpeech();
          S.lang = lang;
          if (S.routeRes) {
            const f = BYID[S.route.from ?? ""],
              to = BYID[S.route.to ?? ""];
            S.routeRes = f && to ? route(f, to) : null;
            setSpeechRoute(S.routeRes);
          }
        }
        store.set("lang", S.lang);
        renderAll();
        refreshGoogle();
        break;
      }
      case "theme": {
        const cur =
          document.documentElement.dataset.theme ||
          (matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light");
        const nx = cur === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = nx;
        store.set("theme", nx);
        themeIcon();
        break;
      }
      case "favorite": {
        if (!Object.prototype.hasOwnProperty.call(BYID, id)) break;
        const favoriteIndex = [
          ...$("#favorites").querySelectorAll<HTMLElement>(".fav-btn"),
        ].indexOf(a);
        enqueue(
          async () => {
            const ids = S.favorites.includes(id)
              ? S.favorites.filter((x) => x !== id)
              : [...S.favorites, id];
            if (S.user) S.favorites = await api.saveFavorites(ids);
            else {
              localStorage.setItem(guestFavoritesKey, JSON.stringify(ids));
              S.favorites = ids;
            }
            S.favStorageError = false;
            syncFavoriteButtons();
            renderFavorites();
            renderAccount();
            if (favoriteIndex >= 0) {
              const buttons = Array.from(
                $("#favorites").querySelectorAll<HTMLButtonElement>(".fav-btn"),
              );
              (
                buttons[Math.min(favoriteIndex, buttons.length - 1)] ||
                $('#favorites [data-tab="search"]')
              ).focus();
            }
          },
          () => {
            S.favStorageError = true;
            renderFavorites();
          },
        );
        break;
      }
      case "qclear":
        $<HTMLInputElement>("#q").value = "";
        closeSearchSuggestions();
        renderResults();
        $<HTMLInputElement>("#q").focus();
        break;
      case "setq":
        $<HTMLInputElement>("#q").value = a.dataset.q ?? "";
        renderResults();
        break;
      case "quick": {
        const tg = a.dataset.target!;
        if (tg.startsWith("q:")) {
          $<HTMLInputElement>("#q").value =
            tg === "q:canteen"
              ? S.lang === "ru"
                ? "столовая"
                : S.lang === "kk"
                  ? "асхана"
                  : "canteen"
              : S.lang === "en"
                ? "coffee"
                : "кофе";
          setView("search");
          renderResults();
        } else {
          expand(tg);
          showOnMap(tg);
          if (!isPhone()) {
            $<HTMLInputElement>("#q").value = BYID[tg].n?.[S.lang] ?? "";
            renderResults();
          }
        }
        break;
      }
      case "toggle": {
        if (BYID[id].type === "block") {
          selectBlock(BYID[id].b);
          break;
        }
        const open = a.getAttribute("aria-expanded") === "true";
        expand(open ? null : id);
        const li = a.closest(".res")!;
        if (open) {
          li.querySelector(".res-card")?.remove();
          a.setAttribute("aria-expanded", "false");
        } else {
          const d = document.createElement("div");
          d.className = "res-card";
          d.innerHTML = cardHTML(BYID[id]);
          li.appendChild(d);
          a.setAttribute("aria-expanded", "true");
          addRecent(id);
          if (!isPhone()) {
            S.sel = id;
            S.selBlock = null;
            S.showRoute = false;
            if (BYID[id].f) S.floor = BYID[id].f;
            if (a.closest("#favorites")) openSheet({ kind: "place", id });
            drawMap();
            const p = ptOf(BYID[id]);
            if (p) focusAt(p[0], p[1], 300);
          }
        }
        break;
      }
      case "open":
        showOnMap(id);
        break;
      case "map":
        showOnMap(id);
        break;
      case "poi":
        showOnMap(id);
        break;
      case "barrel": {
        const n = Number(a.dataset.n);
        const l = LOC.find((x) => x.barrel === n && x.f === S.floor);
        if (l) showOnMap(l.id);
        break;
      }
      case "block":
        selectBlock(blockSchema.parse(a.dataset.b));
        break;
      case "hwing":
        selectHwing();
        break;
      case "route":
        addRecent(id);
        openRoute({ to: id });
        break;
      case "speech-play":
        playSpeech();
        break;
      case "speech-pause":
        pauseSpeech();
        break;
      case "speech-stop":
        stopSpeech();
        break;
      case "from":
        openRoute({ from: id });
        break;
      case "openroute":
        S.route = { from: a.dataset.from ?? null, to: a.dataset.to ?? null };
        openRoute({});
        break;
      case "cached-route": {
        const saved = S.cachedRoutes[Number(a.dataset.index)];
        if (saved && validCachedRoute(saved)) {
          S.route = { from: saved.from, to: saved.to };
          openRoute({ cached: saved });
        }
        break;
      }
      case "routemap":
        showRouteOnMap(true);
        break;
      case "route-back":
        S.showRoute = false;
        sheetMode = null;
        renderSheet();
        drawMap();
        setView(S.prevTab || "search");
        break;
      case "swap": {
        const x = S.route.from;
        S.route.from = S.route.to;
        S.route.to = x;
        $<HTMLInputElement>("#rf").value = "";
        $<HTMLInputElement>("#rt").value = "";
        renderRoute();
        drawMap();
        if (!isPhone()) showRouteOnMap(false);
        break;
      }
      case "floor":
        S.floor = Number(a.dataset.f);
        drawMap();
        renderSheet();
        break;
      case "sheet-toggle":
        sheetCollapsed(!$("#sheet").classList.contains("collapsed"));
        break;
      case "zin":
        zoom(1 / 1.35);
        break;
      case "zout":
        zoom(1.35);
        break;
      case "zfit":
        reset();
        break;
      case "sheet-close":
        if (sheetMode && sheetMode.kind === "route") stopSpeech();
        sheetMode = null;
        S.selBlock = null;
        S.sel = null;
        S.showRoute = false;
        renderSheet();
        drawMap();
        break;
      case "recent-clear":
        S.recent = [];
        store.set("recent", []);
        renderRecent();
        break;
      case "cat":
        S.cat = a.dataset.cat as BrowserState["cat"];
        renderCats();
        renderPlaces();
        break;
      case "askex":
        ask(a.textContent ?? "");
        break;
      case "clarify":
        ask(a.dataset.q ?? "", true);
        break;
      case "account":
        openAccount();
        break;
      case "account-back":
        setView(S.acctPrev && S.acctPrev !== "account" ? S.acctPrev : "search");
        break;
      case "signout":
        signOut();
        break;
      case "feedback":
        setFeedback(id, a.dataset.v, a);
        break;
      case "fb-export":
        exportFeedback();
        break;
      case "blocksearch":
        setView("search");
        $<HTMLInputElement>("#q").value = (a.dataset.b ?? "") + (S.floor || 1);
        clearExpanded();
        renderResults();
        $<HTMLInputElement>("#q").focus();
        break;
    }
  });
  $<HTMLInputElement>("#q").addEventListener("input", () => {
    clearExpanded();
    const results = renderResults();
    if ($<HTMLInputElement>("#q").value.trim()) showSearchSuggestions(results);
    else closeSearchSuggestions();
  });
  $<HTMLInputElement>("#q").addEventListener("focus", () => {
    if ($<HTMLInputElement>("#q").value.trim() && !qSuggest.open)
      showSearchSuggestions(search($<HTMLInputElement>("#q").value, 12));
  });
  $<HTMLInputElement>("#q").addEventListener("blur", () =>
    setTimeout(() => {
      if (!$(".search").contains(document.activeElement))
        closeSearchSuggestions();
    }, 120),
  );
  $<HTMLInputElement>("#q").addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape" && qSuggest.open) {
      e.preventDefault();
      closeSearchSuggestions();
      return;
    }
    if (
      (e.key === "ArrowDown" || e.key === "ArrowUp") &&
      $<HTMLInputElement>("#q").value.trim()
    ) {
      e.preventDefault();
      if (!qSuggest.open)
        showSearchSuggestions(search($<HTMLInputElement>("#q").value, 12));
      if (qSuggest.items.length) {
        qSuggest.index =
          e.key === "ArrowDown"
            ? (qSuggest.index + 1) % qSuggest.items.length
            : qSuggest.index < 0
              ? qSuggest.items.length - 1
              : (qSuggest.index - 1 + qSuggest.items.length) %
                qSuggest.items.length;
        updateSuggestionSelection();
      }
      return;
    }
    if (e.key === "Enter") {
      if (qSuggest.open && qSuggest.items.length) {
        e.preventDefault();
        chooseSearchSuggestion(
          qSuggest.items[qSuggest.index < 0 ? 0 : qSuggest.index],
        );
        return;
      }
      const f = $("#results .res-row");
      if (f && f.getAttribute("aria-expanded") !== "true") f.click();
    }
  });
  $("#q-suggestions").addEventListener("mousedown", (e) => e.preventDefault());
  $("#q-suggestions").addEventListener("click", (e) => {
    const option =
      e.target instanceof Element
        ? e.target.closest<HTMLElement>('[role="option"]')
        : null;
    if (option)
      chooseSearchSuggestion(qSuggest.items[Number(option.dataset.index)]);
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.target instanceof Element && !e.target.closest(".search"))
      closeSearchSuggestions();
  });
  $<HTMLInputElement>("#pf").addEventListener("input", renderPlaces);
  function themeIcon() {
    const dark =
      (document.documentElement.dataset.theme ||
        (matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light")) === "dark";
    $<SVGUseElement>("#themebtn use").setAttribute(
      "href",
      dark ? "#i-sun" : "#i-moon",
    );
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener(
    "change",
    themeIcon,
  );
  window.addEventListener("resize", () => {
    if (!isPhone() && $("#sheet").classList.contains("collapsed"))
      sheetCollapsed(false);
    setVB();
  });
  window.addEventListener("pagehide", stopSpeech);
  let queue = Promise.resolve();
  let session: Session | null = null;
  let googleKey: string | null = null;
  const pendingTurns = new Set<string>();
  function enqueue(operation: () => Promise<void>, onError: () => void) {
    queue = queue.then(operation).catch(async (error) => {
      console.warn("Navigator action failed", error);
      if (error instanceof RequestError && error.status === 401 && S.user) {
        try {
          await applySession(await restoreSession(api));
        } catch (refreshError) {
          console.warn("Could not refresh the account session", refreshError);
        }
      }
      onError();
    });
  }
  function setupOffline() {
    registerOffline((state) => {
      offline.state = state;
      renderOfflineStatus();
    });
  }
  function refreshGoogle() {
    if (S.view !== "account") return;
    const button = $("#google-button");
    const clientId = session?.googleClientId;
    $("#dev-auth").hidden = !session?.devAuth || !!S.user;
    $("#exam-auth").hidden = !session?.examAuth || !!S.user;
    if (S.user || !clientId) {
      button.textContent =
        S.user || session?.devAuth || session?.examAuth
          ? ""
          : t("acct_google_unavailable");
      googleKey = null;
      return;
    }
    const key = clientId + ":" + S.lang;
    if (googleKey === key) return;
    googleKey = key;
    void renderGoogle(button, clientId, S.lang, (credential) => {
      enqueue(
        async () => {
          await applySession(await api.google(credential));
          signalAccountChange();
          $("#acct-who").focus();
        },
        () => showAcctErr("acct_err_net"),
      );
    }).catch((error) => {
      console.warn("Google sign-in could not load", error);
      googleKey = null;
      button.textContent = t("acct_google_unavailable");
    });
  }
  function signalAccountChange() {
    try {
      localStorage.setItem("sdunav.accountChanged", String(Date.now()));
    } catch (error) {
      console.warn("Could not notify other tabs of the session change", error);
    }
  }
  async function applySession(next: Session | null) {
    const previous = S.user?.email ?? null;
    session = next;
    S.user = next?.user ?? null;
    S.favStorageError = false;
    S.chatStorageError = false;
    S.favorites = [];
    S.chatHistory = [];
    S.chatFocus = null;
    if (previous !== (S.user?.email ?? null)) S.here = null;
    pendingTurns.clear();
    if (S.user) {
      const [favorites, turns] = await Promise.all([
        api.favorites(),
        api.turns(),
      ]);
      S.favorites = favorites;
      S.chatHistory = turns;
    } else {
      try {
        S.favorites = readGuestFavorites();
      } catch (error) {
        console.warn("Could not restore guest favorites", error);
        S.favStorageError = true;
      }
      try {
        S.chatHistory = readGuestTurns();
      } catch (error) {
        console.warn("Could not restore guest chat", error);
        S.chatStorageError = true;
      }
    }
    S.chatFocus = tools().chatFocusFromHistory(S.chatHistory);
    renderAll();
    refreshGoogle();
  }
  $("#dev-auth").addEventListener("submit", (event) => {
    event.preventDefault();
    const email = $<HTMLInputElement>("#dev-email").value.trim();
    enqueue(
      async () => {
        await applySession(await api.devSignIn(email));
        signalAccountChange();
        $("#acct-who").focus();
      },
      () => showAcctErr("acct_err_net"),
    );
  });
  $("#exam-auth").addEventListener("submit", (event) => {
    event.preventDefault();
    const email = $<HTMLInputElement>("#exam-email").value.trim();
    const password = $<HTMLInputElement>("#exam-password").value;
    enqueue(
      async () => {
        showAcctErr(null);
        try {
          await applySession(await api.examSignIn(email, password));
        } catch (error) {
          if (error instanceof RequestError && error.status === 401) {
            showAcctErr("acct_err_exam");
            return;
          }
          throw error;
        }
        $<HTMLInputElement>("#exam-password").value = "";
        signalAccountChange();
        $("#acct-who").focus();
      },
      () => showAcctErr("acct_err_net"),
    );
  });
  function signOut() {
    enqueue(
      async () => {
        await applySession(await api.logout());
        signalAccountChange();
        $("#acctbtn").focus();
      },
      () => showAcctErr("acct_err_net"),
    );
  }
  function ask(value: string, directChoice = false) {
    const question = value.trim();
    if (!question) return;
    enqueue(
      async () => {
        const lastTurn = S.chatHistory[S.chatHistory.length - 1];
        const clarification =
          !directChoice && lastTurn?.content?.kind === "clarify"
            ? lastTurn.content
            : null;
        const input = {
          question,
          lang: S.lang,
          focus: S.chatFocus,
          here: S.here,
          ...(clarification ? { clarification } : {}),
        };
        let answer;
        try {
          answer = await api.ask(input);
        } catch (error) {
          if (
            !(error instanceof NetworkError) &&
            !(error instanceof RequestError && error.status >= 500)
          )
            throw error;
          answer = tools().ask(input);
        }
        const createdAt = Date.now();
        const turn = {
          id: createdAt.toString(36) + "-" + crypto.randomUUID(),
          createdAt,
          question,
          answer: answer.text,
          content: answer.content,
          contextLocation: answer.focus,
        };
        if (S.user) {
          try {
            await api.saveTurn(turn);
          } catch (error) {
            if (
              !(error instanceof NetworkError) &&
              !(error instanceof RequestError && error.status >= 500)
            )
              throw error;
            pendingTurns.add(turn.id);
          }
        } else {
          S.chatHistory = readGuestTurns();
          localStorage.setItem(
            guestChatKey,
            JSON.stringify([...S.chatHistory, turn]),
          );
        }
        S.chatHistory = [...S.chatHistory, turn];
        S.chatFocus = answer.focus;
        S.here = answer.here;
        if (answer.content?.kind === "route") {
          const result = route(
            BYID[answer.content.from],
            BYID[answer.content.to],
          );
          rememberRoute(result, null);
        }
        S.chatStorageError = pendingTurns.size > 0;
        renderChatHistory(true);
        renderAccount();
      },
      () => {
        S.chatStorageError = true;
        renderChatStatus();
      },
    );
  }
  function setFeedback(
    id: string,
    rating: string | undefined,
    button: HTMLElement,
  ) {
    enqueue(
      async () => {
        if (rating !== "up" && rating !== "down")
          throw new TypeError("Invalid feedback rating");
        const turns = S.user ? S.chatHistory : readGuestTurns();
        const turn = turns.find((item) => item.id === id);
        if (!turn) return;
        const next = turn.feedback === rating ? null : rating;
        if (S.user) {
          if (pendingTurns.has(id)) {
            await api.saveTurn(turn);
            pendingTurns.delete(id);
          }
          if (next) await api.setFeedback(id, next);
          else await api.removeFeedback(id);
        }
        const updated = turns.map<Turn>((item) =>
          item.id === id
            ? {
                ...item,
                feedback: next ?? undefined,
                feedbackAt: next ? Date.now() : undefined,
              }
            : item,
        );
        if (!S.user)
          localStorage.setItem(guestChatKey, JSON.stringify(updated));
        S.chatHistory = updated;
        S.chatStorageError = pendingTurns.size > 0;
        const group = button.closest<HTMLElement>(".fb")!;
        group
          .querySelectorAll<HTMLButtonElement>(".fb-btn")
          .forEach((item) =>
            item.setAttribute("aria-pressed", String(item.dataset.v === next)),
          );
        group.querySelector(".fb-msg")!.textContent = t(
          next ? "fb_thanks" : "fb_cleared",
        );
        renderChatStatus();
        renderAccount();
      },
      () => {
        S.chatStorageError = true;
        renderChatStatus();
      },
    );
  }
  function exportFeedback() {
    enqueue(
      async () => {
        const data = feedbackExport(S.chatHistory, null, Date.now());
        if (!data.items.length) return;
        const blob = S.user
          ? await api.exportFeedback()
          : new Blob([JSON.stringify(data, null, 2)], {
              type: "application/json",
            });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "sdunav-feedback.json";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      () => showAcctErr("acct_err_net"),
    );
  }

  const savedLanguage = languageSchema.safeParse(store.get("lang", null));
  S.lang = savedLanguage.data ?? detectLanguage(navigator.language);
  const theme = store.get("theme", null);
  if (theme === "dark" || theme === "light")
    document.documentElement.dataset.theme = theme;
  S.recent = z.array(z.string()).safeParse(store.get("recent", [])).data ?? [];
  S.cachedRoutes = readCachedRoutes(store.get(ROUTE_CACHE_KEY, []));
  themeIcon();
  setView("search");
  await applySession(initialSession);
  setupOffline();
  document.body.dataset.navigatorReady = "true";
  window.addEventListener("online", () => {
    if (!S.user || !pendingTurns.size) return;
    enqueue(
      async () => {
        for (const turn of S.chatHistory)
          if (pendingTurns.has(turn.id)) {
            await api.saveTurn(turn);
            pendingTurns.delete(turn.id);
          }
        S.chatStorageError = false;
        renderChatStatus();
      },
      () => {
        S.chatStorageError = true;
        renderChatStatus();
      },
    );
  });
  window.addEventListener("storage", (event) => {
    if (
      event.key === null ||
      event.key === "sdunav.accountChanged" ||
      (!S.user && [guestFavoritesKey, guestChatKey].includes(event.key ?? ""))
    ) {
      enqueue(
        async () =>
          applySession(
            event.key === "sdunav.accountChanged"
              ? await restoreSession(api)
              : session,
          ),
        () => showAcctErr("acct_err_net"),
      );
    }
    if (event.key === null || event.key === "sdunav." + ROUTE_CACHE_KEY) {
      S.cachedRoutes = readCachedRoutes(store.get(ROUTE_CACHE_KEY, []));
      S.routeStorageError = false;
      renderCachedRoutes();
    }
  });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches)
    $("#mapwrap").classList.remove("map-opening");
  else setTimeout(() => $("#mapwrap").classList.remove("map-opening"), 1750);
  document.documentElement.dataset.ready = "true";
}
