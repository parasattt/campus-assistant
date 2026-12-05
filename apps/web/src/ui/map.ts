import type { Campus, Place } from "@sdu/shared";
import type { Block, Point, PlaceContext } from "../state/types";
type ViewBox = { x: number; y: number; w: number; h: number };
export function createMap({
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
}: Pick<
  PlaceContext,
  | "S"
  | "$"
  | "$$"
  | "t"
  | "esc"
  | "col"
  | "ORDER"
  | "FAC"
  | "LOC"
  | "BYID"
  | "blockName"
  | "nameOf"
  | "isPhone"
> & {
  ANCH: Campus["anchors"];
  WING: Campus["wings"];
  BARREL: Campus["barrels"];
}) {
  const svg = $<SVGSVGElement>("#map");
  const VB0 = { x: 30, y: -135, w: 470, h: 1120 };
  let vb = { ...VB0 };
  function setVB() {
    svg.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  }
  const BANDS: Partial<Record<Block, Point>> = {
    I: [-82, 10],
    H: [60, 152],
    G: [204, 296],
    F: [346, 438],
    E: [488, 580],
    D: [630, 722],
  };
  function shapes(b: Block) {
    switch (b) {
      case "I": {
        const topDivs =
          S.floor === 1
            ? "M219 -65v28M259 -67v28"
            : "M202 -64v27M227 -65v27M251 -67v28M276 -68v29";
        return `<path class="bk" d="M178 -62 300 -70v30L178 -36z"/><path class="bk" d="M178 -28h122v32H178z"/><path class="bk" d="M342 -98h34v30h-34z"/><path class="bk" d="M342 -64h34v48h-34z"/><path class="bk" d="M342 -12h34v30h-34z"/><g class="cell"><path d="${topDivs}M219 -28v32M259 -28v32"/></g>`;
      }
      case "H": {
        const topDivs =
          S.floor === 1
            ? "M219 77v28M259 75v28"
            : "M202 78v27M227 77v27M251 75v28M276 74v29";
        return `<path class="bk" d="M300 22h-20v54h20z"/><path class="bk" d="M178 80 300 72v30L178 106z"/><path class="bk" d="M178 114h122v32H178z"/><g class="cell"><path d="${topDivs}M219 114v32M259 114v32"/></g>`;
      }
      case "G":
        return `<path class="bk" d="M180 228 300 214v26l-120 8z"/><path class="bk" d="M180 258h120v31H180z"/><g class="cell"><path d="M204 225v21M228 222v22M252 220v23M276 217v24M204 258v31M228 258v31M252 258v31M276 258v31"/></g>`;
      case "F":
        return `<path class="bk" d="M180 370 300 355v26l-120 8z"/><path class="bk" d="M180 400h120v31H180z"/><g class="cell"><path d="M204 367v21M228 364v22M252 361v23M276 358v24M204 400v31M228 400v31M252 400v31M276 400v31"/></g>`;
      case "E":
        return `<path class="bk" d="M180 512 300 497v26l-120 8z"/><path class="bk" d="M180 543h120v31H180z"/><g class="cell"><path d="M204 509v21M228 506v22M252 503v23M276 500v24M204 543v31M228 543v31M252 543v31M276 543v31"/></g>`;
      case "D":
        return `<path class="bk" d="M180 655 300 640v26l-120 8z"/><path class="bk" d="M180 686h120v31H180z"/><g class="cell"><path d="M204 652v21M228 649v22M252 646v23M276 643v24M204 686v31M228 686v31M252 686v31M276 686v31"/></g>`;
      case "C":
        return `<path class="bk soft" d="M292 748h88l44 64-40 46-92-28z"/><path class="bk" d="M384 770l14-8 30 40-14 10z"/>`;
      case "A":
        return `<path class="bk" d="M90 786h20v-6h32v6h20v126H90z"/><path class="bk soft" d="M90 912h72v62H90z"/>`;
      case "B":
        return `<path class="bk soft" d="M166 800h126l26 60-4 50-20 30-62 14-66-6z"/><path class="bk" d="M204 804h46v13h-46zM208 826h66v12h-66z"/>`;
    }
    return "";
  }
  function drawMap() {
    const sel = S.sel ? BYID[S.sel] : null;
    const selB = S.selBlock || (sel ? sel.b : null);
    let s = "";
    for (const [key, [y0, y1]] of Object.entries(BANDS)) {
      const b = key as Block;
      s += `<rect class="band" x="-40" y="${y0}" width="620" height="${y1 - y0}" style="fill:${col(b)}"/>`;
    }
    s += `<path class="band" d="M340 740 L580 740 L580 990 L470 990 Z" style="fill:${col("C")}"/><path class="band" d="M60 930 H330 L440 990 H60Z" style="fill:${col("B")}"/>`;
    // corridor floor (extends from Block C all the way north to Block I back entrance)
    s += `<g><path class="floorpoly" d="M298 -112h36v130h-36z"/><path class="floorpoly" d="M298 18h36v130l-4 10v300l42 14 18 50 8 80 7 100-10 45-40 10 -30-15z"/><path class="floorpoly" d="M334 18h18l8 82v58h-26z"/><path class="floorpoly" d="M290 742h96l42 70-44 50-90-30z"/><path class="floorpoly" d="M164 790h128l30 68-6 56-24 30-62 14-66-8z"/><path class="floorpoly" d="M334 150h18l40 40 30 60 -10 50-78 8z"/></g>`;
    // other building shapes (not in dataset)
    s += `<path d="M342 222l30-24 50 50-30 27z" fill="var(--bldg)" opacity=".7"/><path d="M355 280l13-12 32 24-17 18z" fill="var(--barrel)" opacity=".55"/>`;
    s += `<path d="M328 320h104v30l-22 30v67h-82z" fill="var(--canteen)"/><path d="M328 452h70v66h-70z" fill="var(--canteen-2)"/>`;
    s += `<path d="M279 165h20v47h-20z" fill="var(--pink)"/><path d="M279 590h25v47h-25z" fill="var(--bC)" opacity=".9"/>`;
    // A one-time visual trace of the central C→I hallway (decorative, not routing geometry).
    s += `<path class="campus-spine-line" d="M347 800 L334 735 L320 615 L318 460 L323 310 L325 155 L326 -96"/>`;
    // blocks
    for (const b of ORDER) {
      const hasFloorPlaces =
        S.floor === 1 ||
        LOC.some((l) => l.b === b && l.type !== "block" && l.f === S.floor);
      const cls = [
        "blk",
        selB === b ? "sel" : "",
        !hasFloorPlaces ? "floor-empty" : "",
      ]
        .filter(Boolean)
        .join(" ");
      s += `<g class="${cls}" data-act="block" data-b="${b}" style="--c:${col(b)};--map-index:${ORDER.indexOf(b)}" tabindex="0" role="button" aria-label="${esc(blockName(b))}">${shapes(b)}</g>`;
    }
    // Block H right-hand wing (basement H01-H03, 1F H109-H111, 2F H209-H211, 3F Relax Room)
    const hwingSelected = sel?.hwing === 1 || (selB === "H" && !sel);
    const hwingLabel =
      S.floor === 1
        ? '<text class="hwing-lbl" x="386" y="96"><tspan x="386" dy="-5">H01–03</tspan><tspan x="386" dy="11">H109–111</tspan></text>'
        : S.floor === 2
          ? '<text class="hwing-lbl" x="386" y="98">H209–211</text>'
          : "";
    s += `<g class="blk hwing${hwingSelected ? " sel" : ""}" data-act="hwing" style="--c:${col("H")}" tabindex="0" role="button" aria-label="${esc(t("hwing_title"))}"><path class="bk soft" d="M352 30h26l50 64-10 54h-58l-8-48z"/>${hwingLabel}</g>`;
    // clickable classroom cells inside the selected block (D-I) for the active floor
    if (selB && ["D", "E", "F", "G", "H", "I"].includes(selB)) {
      const floorRooms = LOC.filter(
        (l) =>
          l.b === selB &&
          l.f === S.floor &&
          l.type === "classroom" &&
          !l.hwing &&
          l.pos,
      );
      for (const l of floorRooms) {
        const [rx, ry] = l.pos!;
        const isRightVert = selB === "I" && rx > 330;
        const isBottomH = selB === "H" && ry > 110;
        const isBottomI = selB === "I" && !isRightVert && ry > -32;
        const wide =
          !isRightVert &&
          ((selB === "H" && (isBottomH || S.floor === 1)) ||
            (selB === "I" && (isBottomI || S.floor === 1)));
        const w = isRightVert ? 30 : wide ? 36 : 21;
        const h = isRightVert
          ? ry < -64 || ry > -12
            ? 26
            : 20
          : isBottomH || isBottomI
            ? 26
            : 22;
        s += `<g class="room-hit${sel?.id === l.id ? " active" : ""}" data-act="open" data-id="${l.id}" role="button" tabindex="0" aria-label="${esc(nameOf(l))}"><rect x="${rx - w / 2}" y="${ry - h / 2}" width="${w}" height="${h}" rx="3"/><text x="${rx}" y="${ry}">${esc((l.code ?? "").slice(1))}</text></g>`;
      }
    }
    // barrels: 1F/2F round lecture halls (A1-D1, A2-D2), 3F study areas above each barrel
    const bl: Record<string, string> = { 1: "A", 2: "B", 3: "C", 4: "D" };
    for (const k in BARREL) {
      const [x, y] = BARREL[k];
      const r = k === "2" ? 20 : k === "4" ? 22 : 26;
      const isStudyFloor = S.floor === 3;
      const studyPlace = isStudyFloor
        ? LOC.find((l) => l.barrel === Number(k) && l.f === 3)
        : null;
      const hallLabel = `${bl[k]}${S.floor}`;
      const ariaLabel = studyPlace
        ? nameOf(studyPlace)
        : `${t("t_lecture_hall")} ${hallLabel}`;
      const barrelCls = isStudyFloor ? "barrel barrel-study" : "barrel";
      s += `<circle class="${barrelCls}" cx="${x}" cy="${y}" r="${r}" data-act="barrel" data-n="${k}" role="button" tabindex="0" aria-label="${esc(ariaLabel)}"/><text class="barrel-t${isStudyFloor ? " barrel-study-t" : ""}" x="${x}" y="${y}">${hallLabel}</text>`;
    }
    // Wi-Fi rings
    s += `<g opacity=".8"><circle cx="342" cy="825" r="22" fill="none" stroke="#5A55C9" stroke-width="3"/><circle cx="342" cy="825" r="15" fill="none" stroke="#5A55C9" stroke-width="3"/></g>`;
    // badges + side labels
    const lbl = (b: Block, y: number) => {
      const f = FAC[b];
      const lines = f ? f.lbl[S.lang] : [];
      return `<text class="lbl" x="170" y="${y - 10}"><tspan class="big" x="170">${esc(blockName(b))}</tspan>${lines.map((ln, i) => `<tspan class="small" x="170" dy="${i ? 12 : 15}">${esc(ln)}</tspan>`).join("")}</text>`;
    };
    for (const b of ["I", "H", "G", "F", "E", "D"] as const) {
      const [top, bottom] = BANDS[b]!;
      s += lbl(b, (top + bottom) / 2);
    }
    const badge = (b: Block, x: number, y: number) =>
      `<g class="badge" style="--c:${col(b)}" data-act="block" data-b="${b}"><circle cx="${x}" cy="${y}" r="12"/><text x="${x}" y="${y + 0.5}">${b}</text></g>`;
    s += badge("C", 448, 792) + badge("A", 126, 770) + badge("B", 212, 950);
    // WC markers from the map (decorative, not in dataset)
    [
      [289, 203],
      [289, 300],
      [289, 345],
      [289, 437],
      [289, 488],
      [289, 580],
      [289, 628],
      [289, 722],
    ].forEach(([x, y]) => {
      s += `<text class="wc" x="${x}" y="${y}">WC</text>`;
    });
    // POIs with verified map positions (floor-aware)
    for (const l of LOC) {
      if (
        !l.pos ||
        l.type === "lecture_hall" ||
        l.type === "classroom" ||
        l.barrel
      )
        continue;
      const [x, y] = l.pos;
      const c =
        l.cat === "health"
          ? "var(--pink)"
          : l.cat === "study" && l.type === "library"
            ? "var(--lib)"
            : l.type === "venue"
              ? "var(--bA)"
              : l.type === "sport"
                ? "var(--barrel)"
                : l.icon === "heart"
                  ? "var(--accent)"
                  : "var(--bC)";
      const poiCls = l.f === S.floor ? "poi" : "poi poi-dim";
      s += `<g class="${poiCls}" data-act="poi" data-id="${l.id}" role="button" tabindex="0" aria-label="${esc(nameOf(l))}" transform="translate(${x} ${y})"><circle r="10" fill="${c}"/><use href="#i-${l.icon}" x="-6.5" y="-6.5" width="13" height="13" style="color:#fff"/></g>`;
    }
    // route: follow the main central corridor first, then turn into the destination block hallway
    const HALL_Y: Partial<Record<Block, number>> = {
      D: 678,
      E: 535,
      F: 393,
      G: 251,
      H: 110,
      I: -32,
    };
    const isRightCorridorRoom = (l: Place) =>
      l.b === "I" && l.type === "classroom" && !!l.pos && l.pos[0] > 330;
    const isLeftWingRoom = (l: Place) =>
      l.type === "classroom" &&
      !l.hwing &&
      !isRightCorridorRoom(l) &&
      l.b in HALL_Y;
    if (S.routeRes && !S.routeRes.same && S.showRoute) {
      const R = S.routeRes;
      const pts: Point[] = [];
      const pushPt = (p: Point | undefined) => {
        if (!p) return;
        const prev = pts[pts.length - 1];
        if (!prev || Math.hypot(prev[0] - p[0], prev[1] - p[1]) > 1)
          pts.push(p);
      };
      const fp = ptOf(R.from);
      const tp = ptOf(R.to);
      pushPt(fp);
      if (R.from.b === R.to.b) {
        const hy = HALL_Y[R.from.b];
        if (
          hy !== undefined &&
          (isLeftWingRoom(R.from) ||
            isLeftWingRoom(R.to) ||
            isRightCorridorRoom(R.from) ||
            isRightCorridorRoom(R.to))
        ) {
          if (isLeftWingRoom(R.from)) pushPt([fp[0], hy]);
          else if (isRightCorridorRoom(R.from)) pushPt([316, fp[1]]);
          else pushPt(ANCH[R.from.b]);
          if (isLeftWingRoom(R.from) !== isLeftWingRoom(R.to))
            pushPt(ANCH[R.from.b]);
          if (isLeftWingRoom(R.to)) pushPt([tp[0], hy]);
          else if (isRightCorridorRoom(R.to)) pushPt([316, tp[1]]);
          else pushPt(ANCH[R.to.b]);
        }
      } else {
        if (isLeftWingRoom(R.from)) pushPt([fp[0], HALL_Y[R.from.b]!]);
        else if (isRightCorridorRoom(R.from)) pushPt([316, fp[1]]);
        else if (R.from.barrel) pushPt([325, fp[1]]);
        const skipFirst = isRightCorridorRoom(R.from);
        const skipLast = Boolean(R.to.barrel) || isRightCorridorRoom(R.to);
        const corridorBlocks = R.path.slice(
          skipFirst ? 1 : 0,
          skipLast ? -1 : undefined,
        );
        for (const b of corridorBlocks) pushPt(ANCH[b]);
        if (R.to.barrel) pushPt([325, tp[1]]);
        else if (isRightCorridorRoom(R.to)) pushPt([316, tp[1]]);
        else if (isLeftWingRoom(R.to)) pushPt([tp[0], HALL_Y[R.to.b]!]);
      }
      pushPt(tp);
      const d =
        "M" +
        pts
          .filter(Boolean)
          .map((p) => p.join(" "))
          .join(" L");
      let len = 0;
      for (let i = 1; i < pts.length; i++)
        len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      s += `<path class="route-casing" d="${d}"/><path class="route-line draw${R.to.b === "I" ? " " : ""}" style="--len:${Math.ceil(len) + 2}" d="${d}"/><path class="route-flow" d="${d}"/>`;
      s += `<circle cx="${fp[0]}" cy="${fp[1]}" r="8" fill="var(--surface)" stroke="var(--ink)" stroke-width="4"/>`;
      if (tp) s += pinSVG(tp);
    } else if (sel) {
      const p = ptOf(sel);
      if (p) s += pinSVG(p);
    }
    svg.innerHTML = s;
    svg.classList.toggle("dim", !!selB);
    svg.classList.toggle("floor2", S.floor !== 1);
    $$("#floorseg button").forEach((b) =>
      b.setAttribute("aria-pressed", String(Number(b.dataset.f) === S.floor)),
    );
    setVB();
  }
  function ptOf(l: Place): Point {
    return l.pos ?? (l.type === "classroom" ? WING[l.b] : null) ?? ANCH[l.b];
  }
  function pinSVG([x, y]: Point) {
    return `<circle class="pulse" cx="${x}" cy="${y}" r="16"/><g transform="translate(${x} ${y})"><path d="M0 0c-2-6-11-11-11-20a11 11 0 0 1 22 0c0 9-9 14-11 20z" fill="var(--route)" stroke="var(--surface)" stroke-width="2.5"/><circle cy="-20" r="4.2" fill="var(--surface)"/></g>`;
  }

  /* pan / zoom */
  let anim = 0;
  function animateTo(t2: ViewBox) {
    cancelAnimationFrame(anim);
    const from = { ...vb },
      dur = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420,
      t0 = performance.now();
    const step = (now: number) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1,
        e = 1 - Math.pow(1 - k, 3);
      for (const p of ["x", "y", "w", "h"] as const)
        vb[p] = from[p] + (t2[p] - from[p]) * e;
      setVB();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  function sheetOffset(h: number) {
    const sh = $("#sheet");
    if (!isPhone() || sh.hidden) return 0;
    return sh.classList.contains("collapsed") ? h * 0.06 : h * 0.22;
  }
  function focusAt(x: number, y: number, w: number) {
    const h = (w * VB0.h) / VB0.w;
    const sheetOff = sheetOffset(h);
    animateTo({ x: x - w / 2, y: y - h / 2 + sheetOff, w, h });
  }
  function fitPts(pts: Point[]) {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    pts.forEach(([x, y]) => {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    });
    const r = svg.getBoundingClientRect();
    const asp = r.width && r.height ? r.width / r.height : VB0.w / VB0.h;
    let w = Math.max(x1 - x0 + 140, 340),
      h = Math.max(y1 - y0 + 160, 420);
    if (w / h < asp) w = h * asp;
    else h = w / asp;
    const off = sheetOffset(h);
    animateTo({
      x: (x0 + x1) / 2 - w / 2,
      y: (y0 + y1) / 2 - h / 2 + off,
      w,
      h,
    });
  }
  function zoom(f: number, cx?: number, cy?: number) {
    const nw = Math.min(1400, Math.max(110, vb.w * f));
    const k = nw / vb.w;
    if (cx == null) {
      cx = vb.x + vb.w / 2;
      cy = vb.y + vb.h / 2;
    }
    vb = {
      x: cx - (cx - vb.x) * k,
      y: (cy ?? 0) - ((cy ?? 0) - vb.y) * k,
      w: nw,
      h: vb.h * k,
    };
    setVB();
  }
  function toSvg(e: Pick<MouseEvent, "clientX" | "clientY">) {
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }
  svg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = toSvg(e);
      zoom(Math.exp(e.deltaY * 0.0015), p.x, p.y);
    },
    { passive: false },
  );
  const ptrs = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch0: { d: number; w: number } | null = null;
  svg.addEventListener("pointerdown", (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), w: vb.w };
    }
  });
  svg.addEventListener("pointermove", (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev) return;
    const m = svg.getScreenCTM();
    if (!m) return;
    if (ptrs.size === 1) {
      const dx = e.clientX - prev.x,
        dy = e.clientY - prev.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4) {
        svg.classList.add("drag");
        if (!svg.hasPointerCapture(e.pointerId))
          svg.setPointerCapture(e.pointerId);
      }
      vb.x -= dx / m.a;
      vb.y -= dy / m.d;
      setVB();
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2 && pinch0) {
      moved = 99;
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const c = toSvg({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoom((pinch0.w * pinch0.d) / d / vb.w, c.x, c.y);
    }
  });
  const up = (e: PointerEvent) => {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch0 = null;
    svg.classList.remove("drag");
  };
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener(
    "click",
    (e) => {
      if (moved > 6) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  svg.addEventListener("keydown", (e) => {
    const action =
      e.target instanceof Element ? e.target.closest("[data-act]") : null;
    if ((e.key === "Enter" || e.key === " ") && action) {
      e.preventDefault();
      action.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });
  return {
    drawMap,
    setVB,
    ptOf,
    zoom,
    focusAt,
    fitPts,
    reset: () => animateTo({ ...VB0 }),
  };
}
