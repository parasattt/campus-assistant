import { z } from "zod";
import { blockSchema, languageSchema, type Route } from "@sdu/shared";
import type { PlaceContext } from "./types";
import type { store as storage } from "./storage";
const cachedRoute = z.object({
  from: z.string(),
  to: z.string(),
  lang: languageSchema,
  path: z.array(blockSchema).min(1).max(20),
  steps: z.array(z.string().min(1).max(2000)).min(1).max(50),
  sf: z.int().min(1).max(10),
  ef: z.int().min(1).max(10),
  generatedAt: z.int().min(0).max(8640000000000000),
  viewedAt: z.int().min(0).max(8640000000000000),
});
export type CachedRoute = z.infer<typeof cachedRoute>;
export function createRouteCache({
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
}: Pick<
  PlaceContext,
  "S" | "BYID" | "ORDER" | "$" | "t" | "esc" | "ico" | "shortName" | "tileHTML"
> & { store: typeof storage }) {
  const ROUTE_CACHE_KEY = "cachedRoutes.v1",
    ROUTE_CACHE_LIMIT = 10;
  function validCachedRoute(
    value: z.infer<ReturnType<typeof z.json>>,
  ): value is CachedRoute {
    const result = cachedRoute.safeParse(value);
    if (!result.success) return false;
    const r = result.data;
    return (
      r.from !== r.to &&
      r.path.every((b) => ORDER.includes(b)) &&
      r.path[0] === BYID[r.from]?.b &&
      r.path.at(-1) === BYID[r.to]?.b
    );
  }
  function readCachedRoutes(
    value: z.infer<ReturnType<typeof z.json>>,
  ): CachedRoute[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    return value
      .filter((r): r is CachedRoute => {
        if (!validCachedRoute(r)) return false;
        const key = JSON.stringify([r.from, r.to]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, ROUTE_CACHE_LIMIT);
  }
  function restoreCachedRoute(
    r: CachedRoute,
  ): Extract<Route, { same?: false }> {
    return {
      from: BYID[r.from],
      to: BYID[r.to],
      path: r.path.slice(),
      steps: r.steps.slice(),
      sf: r.sf,
      ef: r.ef,
    };
  }
  function rememberRoute(R: Route | null, source: CachedRoute | null) {
    if (!R || R.same || !Array.isArray(R.steps) || !Array.isArray(R.path))
      return;
    const i = S.cachedRoutes.findIndex(
        (r) => r.from === R.from.id && r.to === R.to.id,
      ),
      old = i < 0 ? null : S.cachedRoutes[i];
    if (
      !source &&
      !S.routeStorageError &&
      i === 0 &&
      old &&
      old.lang === S.lang &&
      old.sf === R.sf &&
      old.ef === R.ef &&
      JSON.stringify(old.path) === JSON.stringify(R.path) &&
      JSON.stringify(old.steps) === JSON.stringify(R.steps)
    )
      return;
    const now = Date.now(),
      record = {
        from: R.from.id,
        to: R.to.id,
        lang: S.lang,
        path: R.path.slice(),
        steps: R.steps.slice(),
        sf: R.sf,
        ef: R.ef,
        generatedAt: source ? source.generatedAt : now,
        viewedAt: now,
      };
    if (!validCachedRoute(record)) return;
    S.cachedRoutes = [
      record,
      ...S.cachedRoutes.filter(
        (r) => r.from !== record.from || r.to !== record.to,
      ),
    ].slice(0, ROUTE_CACHE_LIMIT);
    S.routeStorageError = !store.set(ROUTE_CACHE_KEY, S.cachedRoutes);
    renderCachedRoutes();
  }
  function cacheDate(value: number) {
    return new Date(value).toLocaleString(
      S.lang === "kk" ? "kk-KZ" : S.lang === "ru" ? "ru-RU" : "en-GB",
      {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      },
    );
  }
  function renderCachedRoutes() {
    const list = $("#cached-routes");
    list.innerHTML = S.cachedRoutes.length
      ? `<ul class="list">${S.cachedRoutes
          .map((r, i) => {
            const from = BYID[r.from],
              to = BYID[r.to];
            return `<li class="res"><button type="button" class="res-row" style="width:100%" data-act="cached-route" data-index="${i}">${tileHTML(to)}<span class="res-main"><b>${esc(shortName(from))} → ${esc(shortName(to))}</b><small>${esc(t("offline_routes_saved", { date: cacheDate(r.generatedAt) }))}</small></span>${ico("chev", "chev")}</button></li>`;
          })
          .join("")}</ul>`
      : `<div class="empty"><b>${esc(t("offline_routes_empty"))}</b><span class="sub" style="margin:0">${esc(t("offline_routes_hint"))}</span></div>`;
    const warning = $("#cached-routes-warning");
    warning.hidden = !S.routeStorageError;
    warning.innerHTML = S.routeStorageError
      ? `${ico("alert")}<span>${esc(t("offline_routes_storage_error"))}</span>`
      : "";
  }
  return {
    ROUTE_CACHE_KEY,
    validCachedRoute,
    readCachedRoutes,
    restoreCachedRoute,
    rememberRoute,
    cacheDate,
    renderCachedRoutes,
  };
}
