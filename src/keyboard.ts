import handsUrl from "./assets/hands.png";
import { FINGERS, type Finger, fingerFor } from "./fingers";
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

function standardLayout(): KeyDef[] {
  const rows: Array<[string, number]> = [
    ["qwertyuiop", 0],
    ["asdfghjkl;", 0.25],
    ["zxcvbnm,./", 0.75],
  ];
  const keys: KeyDef[] = [];
  rows.forEach(([letters, offset], y) => {
    [...letters].forEach((c, x) => keys.push(key(c, x + offset, y)));
  });
  keys.push(key("space", 2.5, 3, 5, "rt"));
  return keys;
}

/** Sofle: split, 6 columns per half, column stagger, QWERTY. Space on the right inner thumb. */
function sofleLayout(): KeyDef[] {
  const left = [
    ["", "q", "w", "e", "r", "t"],
    ["", "a", "s", "d", "f", "g"],
    ["", "z", "x", "c", "v", "b"],
  ];
  const right = [
    ["y", "u", "i", "o", "p", ""],
    ["h", "j", "k", "l", ";", ""],
    ["n", "m", ",", ".", "/", ""],
  ];
  const leftStagger = [0.45, 0.45, 0.2, 0, 0.2, 0.3];
  const rightStagger = [...leftStagger].reverse();
  const rightStart = 7.4;
  const keys: KeyDef[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      keys.push(key(left[row][col], col, row + leftStagger[col]));
      keys.push(key(right[row][col], rightStart + col, row + rightStagger[col]));
    }
  }
  // Thumb clusters
  keys.push(key("", 2.7, 3.55), key("", 3.75, 3.6), key("", 4.85, 3.75, 1, "lt"));
  keys.push(key("space", rightStart + 0.15, 3.75, 1, "rt"), key("", rightStart + 1.25, 3.6), key("", rightStart + 2.3, 3.55));
  return keys;
}

export interface FingerGuide {
  highlight(char: string | null): void;
  markWeak(fingers: Finger[]): void;
}

/** Render keyboard + two abstract hands into the given elements. */
export function renderGuide(
  keyboardEl: HTMLElement,
  handsEl: SVGSVGElement,
  layout: LayoutId,
): FingerGuide {
  const keys = layout === "sofle" ? sofleLayout() : standardLayout();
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
