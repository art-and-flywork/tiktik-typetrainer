import handsUrl from "./assets/hands.png";
import { FINGERS, type Finger, KEYMAPS, type KeymapId, fingerFor } from "./fingers";
import type { LayoutId } from "./profiles";

/** A key on the guide, positioned in key units (1 = one key width). */
interface KeyDef {
  label: string;
  char: string | null; // what typing it produces; null for keys we only draw
  x: number;
  y: number;
  w?: number;
  finger: Finger | null;
}

function key(label: string, x: number, y: number, w = 1, fingerOverride?: Finger): KeyDef {
  const char = label === "space" ? " " : label.length === 1 ? label : null;
  return { label, char, x, y, w, finger: fingerOverride ?? (char ? fingerFor(char) : null) };
}

/** Classic row-staggered board. */
function standardBoard(rows: readonly string[]): KeyDef[] {
  const offsets = [0, 0.25, 0.75];
  const keys: KeyDef[] = [];
  rows.forEach((letters, y) => [...letters].forEach((c, x) => keys.push(key(c, x + offsets[y], y))));
  keys.push(key("space", 2.5, 3, 5, "rt"));
  return keys;
}

/** Split row-staggered board (like the Kinesis Freestyle or Logitech Ergo): two halves, two space bars. */
function splitRowBoard(rows: readonly string[]): KeyDef[] {
  const offsets = [0, 0.25, 0.75];
  const gap = 1.6;
  const keys: KeyDef[] = [];
  rows.forEach((letters, y) =>
    [...letters].forEach((c, x) => keys.push(key(c, x + offsets[y] + (x >= 5 ? gap : 0), y))),
  );
  keys.push(key("", 1.5, 3, 3.5, "lt"), key("space", 5.5 + gap, 3, 3.5, "rt"));
  return keys;
}

/**
 * Column-staggered split board, 6 columns per half (outer column blank here).
 * `stagger` is the vertical offset per column of the left half; the right half mirrors it.
 */
function columnBoard(
  rows: readonly string[],
  stagger: readonly number[],
  rightStart: number,
  thumbs: (rightStart: number) => KeyDef[],
): KeyDef[] {
  const rightStagger = [...stagger].reverse();
  const keys: KeyDef[] = [];
  for (let row = 0; row < 3; row++) {
    const letters = [...rows[row]];
    for (let col = 0; col < 6; col++) {
      keys.push(key(col === 0 ? "" : letters[col - 1], col, row + stagger[col]));
      keys.push(key(col === 5 ? "" : letters[col + 5], rightStart + col, row + rightStagger[col]));
    }
  }
  return [...keys, ...thumbs(rightStart)];
}

/** Sofle: gentle stagger, thumb keys in an arc. Space on the right inner thumb. */
function sofleBoard(rows: readonly string[]): KeyDef[] {
  return columnBoard(rows, [0.45, 0.45, 0.2, 0, 0.2, 0.3], 7.4, (r) => [
    key("", 2.7, 3.55),
    key("", 3.75, 3.6),
    key("", 4.85, 3.75, 1, "lt"),
    key("space", r + 0.15, 3.75, 1, "rt"),
    key("", r + 1.25, 3.6),
    key("", r + 2.3, 3.55),
  ]);
}

/** Corne: compact 3×6 with a stronger pinky stagger and three thumb keys tucked under each half. */
function corneBoard(rows: readonly string[]): KeyDef[] {
  return columnBoard(rows, [0.6, 0.6, 0.25, 0, 0.25, 0.4], 7.2, (r) => [
    key("", 3.1, 3.55),
    key("", 4.15, 3.6),
    key("", 5.2, 3.7, 1.1, "lt"),
    key("space", r - 0.3, 3.7, 1.1, "rt"),
    key("", r + 0.85, 3.6),
    key("", r + 1.9, 3.55),
  ]);
}

const BOARDS: Record<LayoutId, (rows: readonly string[]) => KeyDef[]> = {
  standard: standardBoard,
  split: splitRowBoard,
  sofle: sofleBoard,
  corne: corneBoard,
};

export interface FingerGuide {
  highlight(char: string | null): void;
  markWeak(fingers: Finger[]): void;
}

/** Render keyboard + two abstract hands into the given elements. */
export function renderGuide(
  keyboardEl: HTMLElement,
  handsEl: SVGSVGElement,
  layout: LayoutId,
  keymap: KeymapId,
): FingerGuide {
  const keys = (BOARDS[layout] ?? standardBoard)(KEYMAPS[keymap].rows);
  keyboardEl.replaceChildren();
  keyboardEl.dataset.layout = layout;
  const width = Math.max(...keys.map((k) => k.x + (k.w ?? 1)));
  const height = Math.max(...keys.map((k) => k.y + 1));
  keyboardEl.style.setProperty("--cols", String(width));
  keyboardEl.style.setProperty("--rows", String(height));

  const keyEls = new Map<string, HTMLElement>();
  for (const k of keys) {
    const el = document.createElement("span");
    el.className = "key";
    if (k.finger) el.classList.add(`finger-${k.finger}`);
    if (!k.label) el.classList.add("is-blank");
    el.style.setProperty("--x", String(k.x));
    el.style.setProperty("--y", String(k.y));
    el.style.setProperty("--w", String(k.w ?? 1));
    el.textContent = k.label === "space" ? "␣" : k.label;
    keyboardEl.append(el);
    if (k.char) keyEls.set(k.char, el);
  }

  const fingerEls = new Map<Finger, SVGElement>();
  drawHands(handsEl, fingerEls);

  let activeKey: HTMLElement | null = null;
  let activeFinger: SVGElement | null = null;

  return {
    highlight(char) {
      activeKey?.classList.remove("is-next");
      activeFinger?.classList.remove("is-active");
      activeKey = char ? (keyEls.get(char.toLowerCase()) ?? null) : null;
      const finger = char ? fingerFor(char) : null;
      activeFinger = finger ? (fingerEls.get(finger) ?? null) : null;
      activeKey?.classList.add("is-next");
      activeFinger?.classList.add("is-active");
    },
    markWeak(weak) {
      for (const f of FINGERS) fingerEls.get(f)?.classList.toggle("is-weak", weak.includes(f));
    },
  };
}

const SVG_NS = "http://www.w3.org/2000/svg";

// Hand drawing by Matthijs: black lines on white, both hands in one 1774 × 887 image.
const HANDS_WIDTH = 1774;
const HANDS_HEIGHT = 887;

// Centre of each fingernail in the image, and the size of the soft circle on it.
const TIPS: Record<Finger, [number, number, number]> = {
  lp: [353, 276, 44],
  lr: [471, 191, 48],
  lm: [578, 150, 50],
  li: [677, 204, 48],
  lt: [790, 488, 52],
  rt: [995, 488, 52],
  ri: [1102, 204, 48],
  rm: [1198, 152, 50],
  rr: [1306, 193, 48],
  rp: [1424, 279, 44],
};

function svg<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/**
 * Draw the hand image with its white turned transparent and its lines recoloured to the
 * theme, then a soft circle on every fingertip that lights up for the finger to use.
 */
function thinLines(): SVGElement {
  const transfer = svg("feComponentTransfer", { in: "lines", result: "thin" });
  transfer.append(svg("feFuncA", { type: "linear", slope: 2, intercept: -0.75 }));
  return transfer;
}

function drawHands(root: SVGSVGElement, out: Map<Finger, SVGElement>): void {
  root.replaceChildren();
  root.setAttribute("viewBox", `0 0 ${HANDS_WIDTH} ${HANDS_HEIGHT}`);

  const defs = svg("defs", {});
  const filter = svg("filter", { id: "hand-ink", x: "0", y: "0", width: "1", height: "1" });
  filter.append(
    // Alpha = darkness of the line, colour comes from the flood below.
    svg("feColorMatrix", {
      in: "SourceGraphic",
      type: "matrix",
      values: "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.333 -0.333 -0.333 0 1",
      result: "lines",
    }),
    // Slightly thinner lines: drop the soft outer edge of each line, keep its core
    thinLines(),
    svg("feFlood", { class: "hand-ink", result: "ink" }),
    svg("feComposite", { in: "ink", in2: "thin", operator: "in" }),
  );
  defs.append(filter);

  const tips = svg("g", { class: "fingertips" });
  for (const [finger, [cx, cy, r]] of Object.entries(TIPS) as Array<[Finger, [number, number, number]]>) {
    const tip = svg("circle", { cx, cy, r, class: `fingertip finger-${finger}` });
    tips.append(tip);
    out.set(finger, tip);
  }

  const image = svg("image", {
    href: handsUrl,
    width: HANDS_WIDTH,
    height: HANDS_HEIGHT,
    filter: "url(#hand-ink)",
    class: "hand-image",
  });
  root.append(defs, tips, image);
}

/** A small outline drawing of a board shape, for picking one in the new-profile dialog. */
export function boardPreviewSvg(layout: LayoutId): string {
  const keys = (BOARDS[layout] ?? standardBoard)(KEYMAPS.qwerty.rows);
  const width = Math.max(...keys.map((k) => k.x + (k.w ?? 1)));
  const height = Math.max(...keys.map((k) => k.y + 1));
  const pad = 0.12;
  const rects = keys
    .map((k) => {
      const home = k.char !== null && "fj".includes(k.char) ? " is-home" : "";
      return `<rect class="preview-key${home}" x="${k.x + pad}" y="${k.y + pad}" width="${(k.w ?? 1) - pad * 2}" height="${1 - pad * 2}" rx="0.18"/>`;
    })
    .join("");
  return `<svg viewBox="-0.1 -0.1 ${width + 0.2} ${height + 0.2}" focusable="false">${rects}</svg>`;
}
