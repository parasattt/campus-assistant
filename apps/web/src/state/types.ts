import type { Campus, Language, Place, Route, Turn } from "@sdu/shared";

import type { CachedRoute } from "./route-cache";

export type Block = Place["b"];
export type Point = [number, number];
export type View =
  "search" | "map" | "places" | "favorites" | "ask" | "account" | "route";
export type Tab = Exclude<View, "account" | "route">;
export type Category = Exclude<Place["cat"], "block"> | "all";
export type Endpoints = { from: string | null; to: string | null };
export type BrowserState = {
  lang: Language;
  tab: Tab;
  view: View;
  floor: number;
  sel: string | null;
  selBlock: Block | null;
  route: Endpoints;
  routeRes: Route | null;
  here: string | null;
  recent: string[];
  favorites: string[];
  favStorageError: boolean;
  cachedRoutes: CachedRoute[];
  routeStorageError: boolean;
  cat: Category;
  chatHistory: Turn[];
  chatStorageError: boolean;
  chatFocus: string | null;
  user: { email: string } | null;
  acctPrev: View | null;
  showRoute: boolean;
  prevTab: Tab;
};
export type PlaceLabels = {
  blockName: (block: Block) => string;
  floorName: (floor: number) => string;
  nameOf: (place: Place) => string;
  whereOf: (place: Place) => string;
  shortName: (place: Place) => string;
};
export type DomHelpers = {
  $: typeof import("../ui/dom").$;
  $$: typeof import("../ui/dom").$$;
  t: (
    key: string,
    values?: Record<string, string | number | undefined>,
  ) => string;
  esc: typeof import("../ui/dom").esc;
  ico: typeof import("../ui/dom").ico;
  col: typeof import("../ui/dom").col;
  isPhone: typeof import("../ui/dom").isPhone;
};
export type PlaceContext = DomHelpers &
  PlaceLabels & {
    S: BrowserState;
    BYID: Record<string, Place>;
    campus: Campus;
    LOC: Place[];
    ORDER: Block[];
    FAC: Campus["faculty"];
    tileHTML: (place: Place) => string;
  };
