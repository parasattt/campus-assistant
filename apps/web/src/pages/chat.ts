import {
  contentSchema,
  type AnswerContent,
  type Place,
  type Turn,
} from "@sdu/shared";
import { translatedList } from "../i18n";
import { $, esc, ico } from "../ui/dom";
import type {
  Block,
  BrowserState,
  DomHelpers,
  PlaceLabels,
} from "../state/types";
type Options = {
  S: BrowserState;
  BYID: Record<string, Place>;
  t: DomHelpers["t"];
  whereOf: PlaceLabels["whereOf"];
  miniTitle: (place: Place) => string;
  tileHTML: (place: Place) => string;
  summaryHTML: (path: Block[], floor: number, target: string | null) => string;
};
export function createChatView({
  S,
  BYID,
  t,
  whereOf,
  miniTitle,
  tileHTML,
  summaryHTML,
}: Options) {
  function miniHTML(l: Place, extra: string, title: string) {
    return `<div class="mini">${tileHTML(l)}<span class="res-main"><b>${esc(title === undefined ? miniTitle(l) : title)}</b><small>${esc(extra === undefined ? whereOf(l) : extra)}</small></span><span class="acts"><button class="btn sm" data-act="map" data-id="${esc(l.id)}" aria-label="${esc(t("show_map"))}">${ico("map")}</button><button class="btn sm primary" data-act="route" data-id="${esc(l.id)}" aria-label="${esc(t("route_here"))}">${ico("route")}</button></span></div>`;
  }
  function chatContentHTML(c: AnswerContent | null) {
    if (!c || !contentSchema.safeParse(c).success) return "";
    if (c.kind === "places")
      return c.items
        .map((item) => {
          const l = Object.prototype.hasOwnProperty.call(BYID, item.id)
            ? BYID[item.id]
            : null;
          return l
            ? miniHTML(l, item.detail, item.title)
            : `<div class="mini"><span class="res-main"><b>${esc(item.title)}</b><small>${esc(item.detail)}</small></span></div>`;
        })
        .join("");
    if (c.kind === "clarify")
      return `<div class="clarify-opts" role="group" aria-label="${esc(t("clarify_group"))}">${c.options
        .map(
          (option) =>
            `<button type="button" class="clarify-opt" data-act="clarify" data-q="${esc(option.query)}"><b>${esc(option.label)}</b>${option.detail ? `<small>${esc(option.detail)}</small>` : ""}</button>`,
        )
        .join("")}</div>`;
    const summary = summaryHTML(c.path, c.ef, c.isBlock ? null : c.target);
    const hasEndpoints =
      Object.prototype.hasOwnProperty.call(BYID, c.from) &&
      Object.prototype.hasOwnProperty.call(BYID, c.to);
    return `${summary}<ol class="steps">${c.steps.map((s) => `<li><span>${esc(s)}</span></li>`).join("")}</ol>${hasEndpoints ? `<div class="acts"><button class="btn sm primary" data-act="openroute" data-from="${esc(c.from)}" data-to="${esc(c.to)}">${ico("route")}${esc(t("bot_open_route"))}</button></div>` : ""}${c.entranceNote ? `<span class="sub" style="font-size:12.5px">${esc(c.entranceNote)}</span>` : ""}`;
  }
  function renderChatStatus() {
    const status = $("#chat-storage-status");
    status.className = "note" + (S.chatStorageError ? " warn" : "");
    const key = S.chatStorageError
      ? "chat_storage_error"
      : S.user
        ? "chat_synced"
        : "chat_storage_info";
    const label = document.createElement("span");
    label.textContent = t(key);
    status.innerHTML = ico(S.chatStorageError ? "alert" : "info");
    status.append(label);
  }
  function addMsg(
    who: "me" | "bot",
    text: string,
    html: string,
    scroll: boolean,
  ) {
    const d = document.createElement("div");
    d.className = "msg " + who;
    d.innerHTML = (text ? `<span>${esc(text)}</span>` : "") + (html || "");
    $("#thread").appendChild(d);
    if (scroll && S.view === "ask")
      d.scrollIntoView({
        block: "end",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  }
  function appendChatTurn(turn: Turn, scroll: boolean) {
    addMsg("me", turn.question, "", false);
    addMsg(
      "bot",
      turn.answer,
      chatContentHTML(turn.content) + feedbackHTML(turn),
      scroll,
    );
  }
  function renderChatHistory(scroll: boolean) {
    $("#thread").textContent = "";
    addMsg("bot", t("bot_hello"), "", false);
    S.chatHistory.forEach((turn) => appendChatTurn(turn, false));
    $("#askex").hidden = S.chatHistory.length > 0;
    renderChatStatus();
    if (scroll && S.view === "ask" && $("#thread").lastElementChild)
      $("#thread").lastElementChild?.scrollIntoView({ block: "end" });
  }
  function renderAskEx() {
    $("#askex").innerHTML = translatedList(S.lang, "ex")
      .map((x) => `<button class="chip" data-act="askex">${esc(x)}</button>`)
      .join("");
    renderChatHistory(false);
  }
  function feedbackHTML(turn: Turn) {
    const v =
      turn.feedback === "up" || turn.feedback === "down" ? turn.feedback : null;
    const b = (k: "up" | "down", i: string) =>
      `<button type="button" class="fb-btn" data-act="feedback" data-id="${esc(turn.id)}" data-v="${k}" aria-pressed="${v === k}">${ico(i)}<span>${esc(t("fb_" + k))}</span></button>`;
    return `<div class="fb" role="group" aria-label="${esc(t("fb_group"))}">${b("up", "thumbup")}${b("down", "thumbdown")}<span class="fb-msg" role="status"></span></div>`;
  }

  return { renderChatStatus, renderChatHistory, renderAskEx };
}
