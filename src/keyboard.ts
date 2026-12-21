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
  leftHandEl: SVGSVGElement,
  rightHandEl: SVGSVGElement,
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

  const fingerEls = new Map<Finger, SVGRectElement>();
  drawHand(leftHandEl, ["lp", "lr", "lm", "li", "lt"], fingerEls);
  drawHand(rightHandEl, ["rt", "ri", "rm", "rr", "rp"], fingerEls);

  let activeKey: HTMLElement | null = null;
  let activeFinger: SVGRectElement | null = null;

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

/** Five rounded bars per hand, ordered left to right as they appear on screen. */
function drawHand(svg: SVGSVGElement, order: Finger[], out: Map<Finger, SVGRectElement>): void {
  svg.replaceChildren();
  const isLeft = order[0] === "lp";
  // Finger lengths, from the outside in, with the thumb shortest and lowest.
  const lengths: Record<string, number> = { p: 34, r: 46, m: 52, i: 44, t: 26 };
  const w = 12;
  const gap = 5;
  order.forEach((finger, i) => {
    const kind = finger[1];
    const isThumb = kind === "t";
    const h = lengths[kind];
    const x = i * (w + gap) + (isThumb ? (isLeft ? 4 : -4) : 0);
    const y = 70 - h - (isThumb ? -8 : 0);
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(w));
    rect.setAttribute("height", String(h));
    rect.setAttribute("rx", "6");
    rect.classList.add("finger", `finger-${finger}`);
    svg.append(rect);
    out.set(finger, rect);
  });
  svg.setAttribute("viewBox", `-6 0 ${5 * (w + gap) + 6} 80`);
}
