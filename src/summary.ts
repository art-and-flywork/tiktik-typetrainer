import { getFocus, getInsights } from "./adaptive";
import { fingerName, t } from "./i18n";

export interface RunSample {
  t: number; // seconds since the run started
  wpm: number; // live value at that moment (not used for the chart)
  error: boolean;
  removed?: boolean; // deleted again with backspace
}

export interface CurvePoint {
  t: number;
  wpm: number;
}

const CURVE_SIGMA_S = 1.5; // smoothing width of the summary curve
const CURVE_STEP_S = 0.25;

/**
 * WPM over the run, looking both back and ahead (a Gaussian window of ~3 s): the speed
 * you actually typed at each moment, without the lag of a trailing average. Near the
 * start and end the window is cut off and rescaled, so there is no ramp at either end.
 */
export function wpmCurve(samples: RunSample[]): CurvePoint[] {
  if (samples.length < 2) return [];
  const end = samples[samples.length - 1].t;
  // The first key only starts the clock, so it is not counted as typed time.
  const times = samples.slice(1).filter((s) => !s.error && !s.removed).map((s) => s.t);
  const sigma = CURVE_SIGMA_S;
  const erf = (x: number): number => {
    // Abramowitz–Stegun approximation, plenty for a chart.
    const sign = Math.sign(x);
    const a = Math.abs(x);
    const k = 1 / (1 + 0.3275911 * a);
    const y = 1 - ((((1.061405429 * k - 1.453152027) * k + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-a * a);
    return sign * y;
  };
  const mass = (t: number): number =>
    0.5 * (erf((end - t) / (sigma * Math.SQRT2)) - erf((0 - t) / (sigma * Math.SQRT2)));
  const points: CurvePoint[] = [];
  const steps = Math.max(2, Math.ceil(end / CURVE_STEP_S));
  for (let i = 0; i <= steps; i++) {
    const t = (end * i) / steps;
    let sum = 0;
    for (const k of times) {
      const d = (k - t) / sigma;
      if (d > -4 && d < 4) sum += Math.exp(-0.5 * d * d);
    }
    const charsPerSecond = sum / (sigma * Math.sqrt(2 * Math.PI)) / Math.max(mass(t), 0.25);
    points.push({ t, wpm: (charsPerSecond * 60) / 5 });
  }
  return points;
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

/** What the hover readout needs to map a pointer position back to a sample. */
interface ChartScale {
  samples: CurvePoint[];
  tMin: number;
  tMax: number;
  low: number;
  high: number;
}
let scale: ChartScale | null = null;
const PLOT_BOTTOM = (H - PAD_BOTTOM) / H; // fraction of the chart height where the plot ends

/** Overview chart of the whole run: WPM line with error ticks along the bottom. */
export function renderSummaryChart(svg: SVGSVGElement, run: RunData): void {
  svg.replaceChildren();
  scale = null;
  const samples = wpmCurve(run.samples);
  if (samples.length < 2) return;

  const tMin = samples[0].t;
  const tMax = Math.max(samples[samples.length - 1].t, tMin + 1);
  const values = samples.map((s) => s.wpm);
  // Range from the slowest to the fastest moment, rounded outward to 5 wpm.
  let low = Math.max(0, Math.floor(Math.min(...values) / 5) * 5);
  let high = Math.ceil(Math.max(...values) / 5) * 5;
  if (high - low < 10) high = low + 10;
  const plotH = H - PAD_BOTTOM;
  const x = (t: number): number => ((t - tMin) / (tMax - tMin)) * W;
  const y = (wpm: number): number => plotH - ((wpm - low) / (high - low)) * plotH;
  scale = { samples, tMin, tMax, low, high };

  const labelHigh = document.getElementById("summary-label-high");
  const labelLow = document.getElementById("summary-label-low");
  if (labelHigh) labelHigh.textContent = `${high} ${t("wpm")}`;
  if (labelLow) labelLow.textContent = `${low}`;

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

  for (const s of run.samples) {
    if (!s.error || s.t < tMin) continue;
    svg.append(el("line", { x1: x(s.t).toFixed(1), x2: x(s.t).toFixed(1), y1: String(plotH + 3), y2: String(H - 1), class: "summary-error" }));
  }
}

/** Hovering the chart shows a vertical line with the wpm at that moment. Call once. */
export function initSummaryHover(plot: HTMLElement): void {
  const cursor = document.getElementById("summary-cursor");
  const dot = document.getElementById("summary-dot");
  const readout = document.getElementById("summary-readout");
  if (!cursor || !dot || !readout) return;

  plot.addEventListener("pointermove", (event) => {
    if (!scale) return;
    const rect = plot.getBoundingClientRect();
    const fx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const at = scale.tMin + fx * (scale.tMax - scale.tMin);
    // Nearest sample in time (samples are sorted by t).
    const { samples } = scale;
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t < at) lo = mid;
      else hi = mid;
    }
    const s = Math.abs(samples[lo].t - at) <= Math.abs(samples[hi].t - at) ? samples[lo] : samples[hi];
    const px = ((s.t - scale.tMin) / (scale.tMax - scale.tMin)) * 100;
    const py = (1 - (s.wpm - scale.low) / (scale.high - scale.low)) * PLOT_BOTTOM * 100;
    cursor.hidden = false;
    cursor.style.left = `${px}%`;
    cursor.dataset.side = px > 75 ? "left" : "right";
    dot.style.top = `${py}%`;
    readout.textContent = `${Math.round(s.wpm)} ${t("wpm")} · ${formatDuration(s.t * 1000)}`;
  });
  plot.addEventListener("pointerleave", () => {
    cursor.hidden = true;
  });
}

export function renderSummaryStats(dl: HTMLElement, run: RunData): { wpm: number; accuracy: number } {
  const minutes = run.durationMs / 60_000;
  const avg = minutes > 0 ? run.correct / 5 / minutes : 0;
  const peak = Math.max(0, ...wpmCurve(run.samples).map((p) => p.wpm));
  const typed = run.correct + run.errors;
  const accuracy = typed > 0 ? (run.correct / typed) * 100 : 100;
  const focus = getFocus();
  const insights = getInsights();
  const weakest = insights.weakFingers.map(fingerName).join(", ");
  const pct = (n: number): string => `${Math.round(n * 100)}%`;
  const speed = (rel: number): string =>
    rel >= 1 ? t("slower", { n: Math.round((rel - 1) * 100) }) : t("faster", { n: Math.round((1 - rel) * 100) });
  const hand = (h: "left" | "right"): string => {
    const x = insights.hands[h];
    return x.attempts ? t("handStats", { errors: pct(x.errorRate), speed: speed(x.relativeSpeed) }) : t("notEnoughData");
  };

  const rows: Array<[string, string]> = [
    [t("time"), formatDuration(run.durationMs)],
    [t("average"), `${Math.round(avg)} ${t("wpm")}`],
    [t("peak"), `${Math.round(peak)} ${t("wpm")}`],
    [t("accuracy"), `${accuracy.toFixed(1)}%`],
    [t("errors"), `${run.errors} · ${t("correctedCount", { n: run.corrections })}`],
    [t("practiceNext"), [...focus.weakLetters, ...focus.weakBigrams].join(" ") || t("nothingStandsOut")],
    [t("weakestFinger"), weakest || t("noneNice")],
    [t("leftHand"), hand("left")],
    [t("rightHand"), hand("right")],
    [
      t("hesitations"),
      t("hesitationStats", { between: pct(insights.rhythm.betweenWords), within: pct(insights.rhythm.withinWords) }),
    ],
    [t("stickyCombos"), insights.stickyCombos.join(" ") || t("none")],
  ];
  dl.replaceChildren();
  for (const [term, value] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    dl.append(dt, dd);
  }
  return { wpm: avg, accuracy };
}
