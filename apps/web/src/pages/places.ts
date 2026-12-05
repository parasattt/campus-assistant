import type { Place } from "@sdu/shared";
import type { Block, BrowserState, PlaceContext } from "../state/types";
import type { store as storage } from "../state/storage";
type CardOptions = { noMap?: boolean; start?: boolean };
export function createPlaces({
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
}: PlaceContext & {
  CATS: readonly BrowserState["cat"][];
  store: typeof storage;
  norm: (s: string) => string;
  search: (q: string, limit: number) => Place[];
  showOnMap: (id: string) => void;
  blockBodyHTML: (b: Block) => string;
}) {
  function applyI18n() {
    document.documentElement.lang = S.lang === "kk" ? "kk" : S.lang;
    $$("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t!)));
    $$<HTMLInputElement>("[data-tp]").forEach(
      (e) => (e.placeholder = t(e.dataset.tp!)),
    );
    $$("[data-ta]").forEach((e) => {
      e.setAttribute("aria-label", t(e.dataset.ta!));
      e.title = t(e.dataset.ta!);
    });
    $$("#langseg button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.lang === S.lang)),
    );
  }

  const QUICK = [
    ["library", "book", "b-lib"],
    ["food", "food", "q:canteen"],
    ["coffee", "cup", "q:coffee"],
    ["medical", "plus", "g-medical"],
    ["info", "info", "c-info"],
    ["wifi", "wifi", "c-wifi"],
  ];
  function renderQuick() {
    $("#quick").innerHTML = QUICK.map(
      ([k, i, target]) =>
        `<button class="chip" data-act="quick" data-target="${target}">${ico(i)}${esc(t("chip_" + k))}</button>`,
    ).join("");
  }
  function renderNext() {
    const lesson = campus.schedule[0],
      l = BYID[lesson.placeId];
    $("#nextcard").innerHTML =
      `<span class="tile" style="--c:${col("F")}">${esc(lesson.placeId)}</span>
 <div class="next-main"><span class="tag">${esc(lesson.demo ? t("demo") : "")}</span><small>${esc(t("next_title"))} · ${esc(lesson.time[S.lang])}</small><b>${esc(lesson.subject[S.lang])}</b><small>${esc(whereOf(l))}</small></div>
 <button class="btn primary sm" data-act="route" data-id="${esc(lesson.placeId)}">${ico("route")}<span class="sr">${esc(t("route_here"))}</span></button>`;
    $("#nextcard .btn").setAttribute(
      "aria-label",
      t("route_here") + ": " + lesson.placeId,
    );
  }
  function stationSub(b: Block) {
    return FAC[b]?.[S.lang] ?? t("st_sub_" + b);
  }
  function spineHTML() {
    return ORDER.map((b, i) => {
      const cls = b === "A" || b === "B" ? "branch" : "";
      return `<li class="${cls}" style="--c:${col(b)};--station-index:${i}"><span class="dot"></span><button class="st" data-act="block" data-b="${b}"><span class="L">${b}</span><span class="T"><b>${esc(blockName(b))}</b><small>${esc(stationSub(b))}${b === "A" || b === "B" ? " · " + esc(t("branch")) : ""}</small></span>${ico("chev", "chev")}</button></li>`;
    }).join("");
  }
  function renderSpine() {
    $("#spine").innerHTML = spineHTML();
    $("#spine2").innerHTML = spineHTML();
  }
  const POPULAR = [
    "b-lib",
    "D218",
    "e-redcanteen",
    "g-medical",
    "c-info",
    "F201",
  ];
  function favoriteLabel(l: Place, saved: boolean) {
    return t(saved ? "favorite_remove" : "favorite_add", { p: shortName(l) });
  }
  function favoriteButton(l: Place) {
    const saved = S.favorites.includes(l.id),
      label = favoriteLabel(l, saved);
    return `<button type="button" class="fav-btn" data-act="favorite" data-id="${esc(l.id)}" aria-pressed="${saved}" aria-label="${esc(label)}" title="${esc(label)}">${ico("star")}</button>`;
  }
  function syncFavoriteButtons() {
    $$(".fav-btn").forEach((b) => {
      const l = BYID[b.dataset.id!];
      if (!l) return;
      const saved = S.favorites.includes(l.id),
        label = favoriteLabel(l, saved);
      b.setAttribute("aria-pressed", String(saved));
      b.setAttribute("aria-label", label);
      b.title = label;
    });
  }
  function rowHTML(l: Place, open: boolean) {
    return `<li class="res"><div class="res-head"><button class="res-row" data-act="toggle" data-id="${esc(l.id)}" aria-expanded="${open ? "true" : "false"}">${tileHTML(l)}<span class="res-main"><b>${esc(l.type === "lecture_hall" ? nameOf(l) + " · " + l.code : nameOf(l))}</b><small>${esc(whereOf(l))}</small></span>${ico("chev", "chev")}</button>${favoriteButton(l)}</div>${open ? `<div class="res-card">${cardHTML(l)}</div>` : ""}</li>`;
  }
  function renderFavorites() {
    const ids = S.favorites.filter((id) =>
      Object.prototype.hasOwnProperty.call(BYID, id),
    );
    $("#favorites").innerHTML = ids.length
      ? `<ul class="list">${ids.map((id) => rowHTML(BYID[id], false)).join("")}</ul>`
      : `<div class="empty"><b>${esc(t("favorites_empty"))}</b><span class="sub" style="margin:0">${esc(t("favorites_hint"))}</span><div class="acts"><button class="btn" data-act="tab" data-tab="search">${ico("search")}${esc(t("favorites_find"))}</button></div></div>`;
    const warning = $("#favorites-warning");
    warning.hidden = !S.favStorageError;
    warning.innerHTML = S.favStorageError
      ? `${ico("alert")}<span>${esc(t("favorites_error"))}</span>`
      : "";
  }
  function renderPopular() {
    $("#popular").innerHTML = POPULAR.map((id) =>
      rowHTML(BYID[id], false),
    ).join("");
  }
  function renderRecent() {
    const ids = S.recent.filter((id) => BYID[id]);
    $("#recentwrap").hidden = !ids.length;
    $("#recent").innerHTML = ids
      .slice(0, 5)
      .map((id) => rowHTML(BYID[id], false))
      .join("");
  }
  function addRecent(id: string) {
    if (!BYID[id] || id.startsWith("blk-")) return;
    S.recent = [id, ...S.recent.filter((x) => x !== id)].slice(0, 8);
    store.set("recent", S.recent);
    renderRecent();
  }

  /* place card with room-code decoder */
  function decoderHTML(l: Place) {
    const m = (l.code || "").match(/^([A-I])(\d)(\d{1,2})$/);
    if (!m) return "";
    const wing = m[2] === "0";
    const line = wing
      ? t("dec_line_h", { r: m[3] })
      : t("dec_line", {
          b: blockName(m[1] as Block),
          f: floorName(+m[2]),
          r: m[3],
        });
    return `<div class="dec" style="--c:${col(l.b)}" aria-label="${esc(line)}"><div><span>${m[1]}</span><small>${esc(t("dec_block"))}</small></div><div><span>${m[2]}</span><small>${esc(wing ? t("dec_wing") : t("dec_floor"))}</small></div><div><span>${m[3]}</span><small>${esc(t("dec_room"))}</small></div></div><div class="decline">${esc(line)}</div>`;
  }
  const DUAL_DOOR_PAIR: Record<string, string> = {
    I110: "I111",
    I111: "I110",
    I210: "I211",
    I211: "I210",
    I310: "I311",
    I311: "I310",
  };
  function posNote(l: Place) {
    if (l.code && DUAL_DOOR_PAIR[l.code])
      return `<div class="note">${ico("info")}<span>${esc(t("i_dual_door", { other: DUAL_DOOR_PAIR[l.code] }))}</span></div>`;
    if (l.between)
      return `<div class="note">${ico("pin")}<span>${esc(t("pos_between"))}</span></div>`;
    if (l.pos)
      return `<div class="note">${ico("pin")}<span>${esc(t("pos_map"))}</span></div>`;
    if (l.type === "block") return "";
    return `<div class="note">${ico("info")}<span>${esc(t("pos_block"))}</span></div>`;
  }
  function cardHTML(l: Place, opts?: CardOptions) {
    opts = opts || {};
    if (l.type === "block") return blockBodyHTML(l.b);
    const faculty = FAC[l.b];
    const fac =
      faculty && (l.type === "classroom" || l.type === "lecture_hall")
        ? `<span class="fac">${esc(faculty[S.lang])}</span>`
        : "";
    const alias =
      l.type === "lecture_hall"
        ? `<span class="alias">${esc(t("also"))}: <b>${esc(l.alt)}</b> · <b>${esc(l.code)}</b></span>`
        : "";
    const head = l.code
      ? decoderHTML(l)
      : `<div class="meta"><b style="font-size:16px">${esc(nameOf(l))}</b><span class="fac">${esc(whereOf(l))}</span></div>`;
    return `<div class="pc">${head}${alias || fac ? `<div class="meta">${alias}${fac}</div>` : ""}${posNote(l)}
 <div class="acts"><button class="btn primary" data-act="route" data-id="${esc(l.id)}">${ico("route")}${esc(t("route_here"))}</button>${opts.noMap ? "" : `<button class="btn" data-act="map" data-id="${esc(l.id)}">${ico("map")}${esc(t("show_map"))}</button>`}${opts.start ? `<button class="btn ghost" data-act="from" data-id="${esc(l.id)}">${esc(t("start_here"))}</button>` : ""}</div></div>`;
  }

  /* search results and the main search combobox */
  const qSuggest = { open: false, items: [] as Place[], index: -1 };
  function highlightMatch(text: string, query: string) {
    const s = String(text),
      q = query.trim().toLowerCase(),
      i = q ? s.toLowerCase().indexOf(q) : -1;
    return i < 0
      ? esc(s)
      : esc(s.slice(0, i)) +
          "<mark>" +
          esc(s.slice(i, i + q.length)) +
          "</mark>" +
          esc(s.slice(i + q.length));
  }
  function closeSearchSuggestions() {
    qSuggest.open = false;
    qSuggest.index = -1;
    $("#q-popup").hidden = true;
    $<HTMLInputElement>("#q").setAttribute("aria-expanded", "false");
    $<HTMLInputElement>("#q").removeAttribute("aria-activedescendant");
    $("#q-suggest-status").textContent = "";
  }
  function updateSuggestionSelection() {
    const options = $$('#q-suggestions [role="option"]');
    options.forEach((el, i) =>
      el.setAttribute("aria-selected", String(i === qSuggest.index)),
    );
    if (qSuggest.index >= 0 && options[qSuggest.index]) {
      $<HTMLInputElement>("#q").setAttribute(
        "aria-activedescendant",
        options[qSuggest.index].id,
      );
      options[qSuggest.index].scrollIntoView({ block: "nearest" });
    } else $<HTMLInputElement>("#q").removeAttribute("aria-activedescendant");
  }
  function showSearchSuggestions(items: Place[]) {
    const q = $<HTMLInputElement>("#q").value;
    if (!q.trim()) {
      closeSearchSuggestions();
      return;
    }
    qSuggest.items = items.slice(0, 7);
    qSuggest.index = -1;
    qSuggest.open = true;
    $("#q-suggestions").innerHTML = qSuggest.items
      .map((l, i) => {
        const name =
          l.type === "lecture_hall" ? nameOf(l) + " · " + l.code : nameOf(l);
        return `<div role="option" id="q-option-${i}" data-index="${i}" aria-selected="false">${tileHTML(l)}<span class="res-main"><b>${highlightMatch(name, q)}</b><small>${highlightMatch(whereOf(l), q)}</small></span></div>`;
      })
      .join("");
    const empty = $("#q-suggest-empty");
    empty.hidden = !!qSuggest.items.length;
    empty.textContent = t("suggest_empty");
    $("#q-popup").hidden = false;
    $<HTMLInputElement>("#q").setAttribute("aria-expanded", "true");
    $<HTMLInputElement>("#q").removeAttribute("aria-activedescendant");
    $("#q-suggest-status").textContent = qSuggest.items.length
      ? t("suggest_count", { n: qSuggest.items.length })
      : t("suggest_none");
  }
  function chooseSearchSuggestion(l: Place) {
    if (!l) return;
    $<HTMLInputElement>("#q").value =
      l.code || (l.type === "block" ? blockName(l.b) : nameOf(l));
    lastExpanded = l.id;
    closeSearchSuggestions();
    renderResults();
    showOnMap(l.id);
  }
  let lastExpanded: string | null = null;
  function renderResults() {
    const q = $<HTMLInputElement>("#q").value;
    const has = !!q.trim();
    $("#qclear").hidden = !has;
    $("#home").style.display = has ? "none" : "flex";
    $("#results").hidden = !has;
    if (!has) return [];
    const r = search(q, 12);
    if (!r.length) {
      $("#results").innerHTML =
        `<div class="empty"><b>${esc(t("no_results", { q: q.trim() }))}</b><span class="sub" style="margin:0">${esc(t("no_results_hint"))}</span><div class="chips">${["D101", "A2", "F201"].map((c) => `<button class="chip" data-act="setq" data-q="${c}">${c}</button>`).join("")}<button class="chip" data-act="quick" data-target="b-lib">${ico("book")}${esc(t("chip_library"))}</button></div></div>`;
      return r;
    }
    const n = norm(q);
    const exact =
      r.length <= 2 ||
      r.some(
        (l) =>
          (l.code || "").toLowerCase() === n ||
          (l.alt || "").toLowerCase() === n,
      );
    $("#results").innerHTML =
      `<div class="count" style="margin-bottom:8px" aria-live="polite">${esc(t("found", { n: r.length }))}</div><ul class="list">${r.map((l, i) => rowHTML(l, (i === 0 && exact) || l.id === lastExpanded)).join("")}</ul>`;
    return r;
  }

  /* places */
  function renderCats() {
    $("#cats").innerHTML = CATS.map(
      (c) =>
        `<button class="chip" data-act="cat" data-cat="${c}" aria-pressed="${S.cat === c}">${esc(t("c_" + c))}</button>`,
    ).join("");
  }
  function renderPlaces() {
    const f = $<HTMLInputElement>("#pf").value.trim();
    let items = LOC.filter(
      (l) => l.type !== "block" && (S.cat === "all" || l.cat === S.cat),
    );
    if (f) {
      const ids = new Set(search(f, 400).map((l) => l.id));
      items = items.filter((l) => ids.has(l.id));
    }
    const groups: Record<string, Place[]> = {},
      ordk: Record<string, number> = {};
    items.forEach((l) => {
      const room = l.type === "classroom";
      const k = room ? blockName(l.b) : t("c_" + l.cat);
      ordk[k] = room
        ? 100 + ORDER.slice().reverse().indexOf(l.b)
        : CATS.findIndex((cat) => cat === l.cat);
      (groups[k] = groups[k] || []).push(l);
    });
    const keys = Object.keys(groups).sort((a, b) => ordk[a] - ordk[b]);
    $("#pcount").textContent = t("n_places", { n: items.length });
    $("#plist").innerHTML =
      keys
        .map(
          (k) =>
            `<h2 class="grouph">${esc(k)}</h2><ul class="list">${groups[k]
              .sort(
                (a, b) =>
                  (b.key || 0) - (a.key || 0) ||
                  String(a.code || nameOf(a)).localeCompare(
                    String(b.code || nameOf(b)),
                    undefined,
                    { numeric: true },
                  ),
              )
              .map((l) => rowHTML(l, l.id === lastExpanded))
              .join("")}</ul>`,
        )
        .join("") ||
      `<div class="empty"><b>${esc(t("no_results", { q: f }))}</b><span class="sub" style="margin:0">${esc(t("no_results_hint"))}</span></div>`;
  }
  function renderLegend() {
    const L = [
      ["door", "--bC", "leg_entr", "c-entrance"],
      ["lecture", "--barrel", "leg_barrel", "D117"],
      ["book", "--lib", "leg_study", "study-barrel-a"],
      ["book", "--lib", "leg_lib", "b-lib"],
      ["plus", "--pink", "leg_med", "g-medical"],
      ["heart", "--accent", "leg_relax", "h-relax"],
      ["info", "--bC", "leg_info", "c-info"],
    ];
    $("#legend").innerHTML = L.map(
      ([i, c, k, id]) =>
        `<button data-act="map" data-id="${id}"><span class="tile" style="--c:var(${c})">${ico(i)}</span><span>${esc(t(k))}</span></button>`,
    ).join("");
  }

  return {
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
    clearExpanded: () => {
      lastExpanded = null;
    },
    expand: (id: string | null) => {
      lastExpanded = id;
    },
  };
}
