import { getFocus, getInsights } from "./adaptive";
import { FINGER_NAMES } from "./fingers";

export interface RunSample {
  t: number; // seconds since the run started
  wpm: number;
  error: boolean;
}

export interface RunData {
  samples: RunSample[];
  correct: number;
  errors: number;
  corrections: number;
  durationMs: number;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const W = 600;
const H = 160;
const PAD_BOTTOM = 14;

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Overview chart of the whole run: WPM line with error ticks along the bottom. */
export function renderSummaryChart(svg: SVGSVGElement, run: RunData): void {
  svg.replaceChildren();
  const { samples } = run;
  if (samples.length < 2) return;

  const tMax = Math.max(samples[samples.length - 1].t, 1);
  const peak = Math.max(...samples.map((s) => s.wpm));
  const top = Math.max(20, Math.ceil((peak * 1.1) / 10) * 10);
  const plotH = H - PAD_BOTTOM;
  const x = (t: number): number => (t / tMax) * W;
  const y = (wpm: number): number => plotH - (wpm / top) * plotH;

  const defs = el("defs", {});
  const gradient = el("linearGradient", { id: "summary-gradient", gradientUnits: "userSpaceOnUse", x1: "0", y1: String(plotH), x2: "0", y2: "0" });
  gradient.append(el("stop", { offset: "0", class: "stop-low" }), el("stop", { offset: "0.5", class: "stop-mid" }), el("stop", { offset: "1", class: "stop-high" }));
  defs.append(gradient);
  svg.append(defs);

  for (let i = 0; i <= 4; i++) {
    const gy = (plotH / 4) * i;
    svg.append(el("line", { x1: "0", x2: String(W), y1: String(gy), y2: String(gy), class: "summary-grid" }));
  }

  const d = samples.map((s, i) => `${i ? "L" : "M"}${x(s.t).toFixed(1)},${y(s.wpm).toFixed(1)}`).join(" ");
  svg.append(el("path", { d: `${d} L${W},${plotH} L0,${plotH} Z`, class: "summary-area" }));
  svg.append(el("path", { d, class: "summary-line" }));

  for (const s of samples) {
    if (!s.error) continue;
    svg.append(el("line", { x1: x(s.t).toFixed(1), x2: x(s.t).toFixed(1), y1: String(plotH + 3), y2: String(H - 1), class: "summary-error" }));
  }

}

export function renderSummaryStats(dl: HTMLElement, run: RunData): void {
  const minutes = run.durationMs / 60_000;
  const avg = minutes > 0 ? run.correct / 5 / minutes : 0;
  const peak = Math.max(0, ...run.samples.map((s) => s.wpm));
  const typed = run.correct + run.errors;
  const accuracy = typed > 0 ? (run.correct / typed) * 100 : 100;
  const focus = getFocus();
  const insights = getInsights();
  const weakest = insights.weakFingers.map((f) => FINGER_NAMES[f]).join(", ");
  const pct = (n: number): string => `${Math.round(n * 100)}%`;
  const speed = (rel: number): string =>
    rel >= 1 ? `${Math.round((rel - 1) * 100)}% slower` : `${Math.round((1 - rel) * 100)}% faster`;
  const hand = (h: "left" | "right"): string => {
    const x = insights.hands[h];
    return x.attempts ? `${pct(x.errorRate)} errors · ${speed(x.relativeSpeed)}` : "not enough data yet";
  };

  const rows: Array<[string, string]> = [
    ["time", formatDuration(run.durationMs)],
    ["average", `${Math.round(avg)} wpm`],
    ["peak (10s)", `${Math.round(peak)} wpm`],
    ["accuracy", `${accuracy.toFixed(1)}%`],
    ["errors", `${run.errors} · ${run.corrections} corrected`],
    ["practice next", [...focus.weakLetters, ...focus.weakBigrams].join(" ") || "nothing stands out"],
    ["weakest finger", weakest || "none, nice"],
    ["left hand", hand("left")],
    ["right hand", hand("right")],
    ["hesitations", `${pct(insights.rhythm.betweenWords)} between words · ${pct(insights.rhythm.withinWords)} within words`],
    ["sticky combos", insights.stickyCombos.join(" ") || "none"],
  ];
  dl.replaceChildren();
  for (const [term, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    dl.append(dt, dd);
  }
}
