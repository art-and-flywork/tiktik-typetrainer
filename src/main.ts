import {
  getFocus,
  getInsights,
  getTrainingState,
  nextWords,
  recordCorrection,
  recordKeystroke,
  setTrainingState,
} from "./adaptive";
import { renderGuide } from "./keyboard";
import { pressLogo } from "./logo";
import { activeProfile, createProfile, type LayoutId, loadStore, saveStore } from "./profiles";
import { type RunSample, initSummaryHover, renderSummaryChart, renderSummaryStats } from "./summary";

type CharState = "pending" | "correct" | "incorrect";

interface Char {
  value: string;
  state: CharState;
  el: HTMLSpanElement;
  corrected: boolean; // was wrong (or erased) before and typed again
  typedAt?: number; // when it was typed correctly, to take it back out of the WPM on backspace
}

type Mark = "error" | "correction";

interface GraphPoint {
  x: number; // center of the typed char, in line coordinates
  wpm: number;
  // What is currently drawn; eases towards x/wpm every frame so nothing pops in.
  shownX: number;
  shownWpm: number;
}

const BUFFER_AHEAD = 80; // small buffer so adaptive word choice kicks in quickly
const KEEP_BEHIND = 200; // drop typed chars beyond this to keep the DOM small
const WPM_WINDOW_MS = 10_000;
const WPM_MIN_WINDOW_MS = 3_000; // shortest window to measure over at the start of a run
const SMOOTHING = 12; // scroll easing: higher = snappier, lower = floatier
const GRAPH_HEIGHT = 100;
const GRAPH_SMOOTHING = 6; // how fast graph values settle
const COUNTER_SMOOTHING = 4; // how fast the WPM counter number settles
const SVG_NS = "http://www.w3.org/2000/svg";

function requireEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as unknown as T;
}

const line = requireEl<HTMLDivElement>("line");
const input = requireEl<HTMLInputElement>("typing-input");
const hint = requireEl<HTMLParagraphElement>("hint");
const statChars = requireEl<HTMLSpanElement>("stat-chars");
const statErrors = requireEl<HTMLSpanElement>("stat-errors");
const statWpm = requireEl<HTMLSpanElement>("stat-wpm");
const statFocus = requireEl<HTMLSpanElement>("stat-focus");
const statCorrections = requireEl<HTMLSpanElement>("stat-corrections");
const statAccuracy = requireEl<HTMLSpanElement>("stat-accuracy");
const accuracyMeter = requireEl<HTMLParagraphElement>("accuracy-meter");
const graphMarks = requireEl<SVGGElement>("graph-marks");
const profileSelect = requireEl<HTMLDivElement>("profile-select");
const profileButton = requireEl<HTMLButtonElement>("profile-button");
const profileCurrent = requireEl<HTMLSpanElement>("profile-current");
const profileList = requireEl<HTMLUListElement>("profile-list");
const newProfileButton = requireEl<HTMLButtonElement>("new-profile");
const profileDialog = requireEl<HTMLDialogElement>("profile-dialog");
const summaryDialog = requireEl<HTMLDialogElement>("summary-dialog");
const summaryChart = requireEl<SVGSVGElement>("summary-chart");
const summaryStats = requireEl<HTMLElement>("summary-stats");
initSummaryHover(requireEl<HTMLDivElement>("summary-plot"));
const guideEl = requireEl<HTMLElement>("guide");
const handsEl = requireEl<HTMLElement>("hands");
const helpMode = requireEl<HTMLFieldSetElement>("help-mode");
const helpers = requireEl<HTMLDivElement>("helpers");
const helpersToggle = requireEl<HTMLButtonElement>("helpers-toggle");

// Profiles: everything learned is stored per keyboard profile.
const store = loadStore();
const profile = activeProfile(store);
setTrainingState(profile.training);
const guide = renderGuide(
  requireEl<HTMLElement>("keyboard"),
  requireEl<SVGSVGElement>("hands-drawing"),
  profile.layout,
);
const graphLabelHigh = requireEl<HTMLSpanElement>("graph-label-high");
const graphLabelLow = requireEl<HTMLSpanElement>("graph-label-low");
const graphLine = requireEl<SVGPathElement>("graph-line");
const graphArea = requireEl<SVGPathElement>("graph-area");
const stage = document.querySelector<HTMLElement>(".stage");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const chars: Char[] = [];
let index = 0;
let correct = 0;
let errors = 0;
let corrections = 0;
const recentKeystrokes: boolean[] = []; // for the rolling accuracy, true = correct
const RECENT_ACCURACY_SIZE = 100;
const marks = new Map<HTMLSpanElement, Mark>();
let marksDirty = false;
const runSamples: RunSample[] = []; // whole run, for the summary
let removedWidth = 0; // width of chars removed from the front

// Timestamps (ms) of correctly typed chars, for the rolling WPM.
const correctTimes: number[] = [];
let firstKeyAt: number | null = null;
let lastKeyAt: number | null = null;

let targetOffset = 0;
let renderedOffset = 0;

const graphPoints: GraphPoint[] = [];
// Eased y-axis range, follows the typist's own recent speed.
let graphMin = 0;
let graphMax = 60;
let rangeInitialized = false;
const MIN_RANGE_SPAN = 15; // WPM; keeps small wobbles from looking like wild peaks
let shownWpm = profile.lastWpm ?? 0; // eased value for the counter
const graph = document.querySelector<SVGSVGElement>(".graph");

function appendWords(count: number): void {
  const text = nextWords(count).join(" ") + " ";
  const fragment = document.createDocumentFragment();
  for (const value of text) {
    const el = document.createElement("span");
    el.className = "char";
    el.textContent = value;
    fragment.append(el);
    chars.push({ value, state: "pending", el, corrected: false });
  }
  // Keep the graph as the last child so it stays on top of the text layer.
  line.insertBefore(fragment, line.querySelector(".graph"));
}

function ensureBuffer(): void {
  while (chars.length - index < BUFFER_AHEAD) appendWords(6);
}

function trimBehind(): void {
  const excess = index - KEEP_BEHIND;
  if (excess <= 0) return;
  const removed = chars.splice(0, excess);
  for (const c of removed) {
    removedWidth += c.el.getBoundingClientRect().width;
    c.el.remove();
  }
  index -= excess;
  for (const c of removed) if (marks.delete(c.el)) marksDirty = true;
  // Compensate with padding so positions (and graph points) do not jump.
  line.style.paddingLeft = `${removedWidth}px`;
  const firstX = chars[0].el.offsetLeft;
  while (graphPoints.length > 1 && graphPoints[1].x < firstX) graphPoints.shift();
}

function updatePosition(): void {
  const current = chars[index];
  targetOffset = current.el.offsetLeft;
  for (const c of chars) c.el.classList.remove("is-current");
  current.el.classList.add("is-current");
  guide.highlight(current.value);
}

function render(c: Char): void {
  c.el.classList.toggle("is-correct", c.state === "correct");
  c.el.classList.toggle("is-incorrect", c.state === "incorrect");
  c.el.classList.toggle("is-corrected", c.corrected && c.state === "correct");
}

function currentWpm(now: number): number {
  const prior = profile.lastWpm;
  if (firstKeyAt === null) return prior ?? 0;
  while (correctTimes.length && now - correctTimes[0] > WPM_WINDOW_MS) correctTimes.shift();
  const elapsed = now - firstKeyAt;
  if (elapsed >= WPM_WINDOW_MS) return correctTimes.length / 5 / (WPM_WINDOW_MS / 60_000);
  // Still warming up. The first key only starts the clock, so it doesn't count.
  const chars = Math.max(0, correctTimes.length - 1);
  if (prior) {
    // Fill the part of the 10 s window we haven't typed yet with last run's speed:
    // the value starts there and slides over to the real speed as the window fills.
    const words = chars / 5 + prior * ((WPM_WINDOW_MS - elapsed) / 60_000);
    return words / (WPM_WINDOW_MS / 60_000);
  }
  // No history yet: never divide by less than a few seconds, or a quick opening
  // burst over a tiny window shows up as a huge spike.
  return chars / 5 / (Math.max(elapsed, WPM_MIN_WINDOW_MS) / 60_000);
}

function updateStats(): void {
  statChars.textContent = String(correct);
  statErrors.textContent = String(errors);
  statCorrections.textContent = String(corrections);
  const f = getFocus();
  const focus = [...f.weakLetters, ...f.weakBigrams];
  statFocus.textContent = focus.length ? focus.join(" ") : "–";

  const ok = recentKeystrokes.filter(Boolean).length;
  const accuracy = recentKeystrokes.length ? (ok / recentKeystrokes.length) * 100 : 100;
  statAccuracy.textContent = String(Math.round(accuracy));
  accuracyMeter.dataset.level = accuracy >= 96 ? "good" : accuracy >= 90 ? "ok" : "low";
}


function updateInsights(): void {
  guide.markWeak(getInsights().weakFingers);
}

const SVG_NS_MARKS = "http://www.w3.org/2000/svg";

/** Errors and corrections as small ticks in the graph, at the char where they happened. */
function drawMarks(): void {
  marksDirty = false;
  graphMarks.replaceChildren();
  for (const [el, kind] of marks) {
    const x = (el.offsetLeft + el.offsetWidth / 2).toFixed(1);
    const tick = document.createElementNS(SVG_NS_MARKS, "line");
    tick.setAttribute("x1", x);
    tick.setAttribute("x2", x);
    tick.setAttribute("y1", "0");
    tick.setAttribute("y2", String(GRAPH_HEIGHT));
    tick.classList.add("mark-tick", `mark-${kind}`);
    const dot = document.createElementNS(SVG_NS_MARKS, "circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", String(GRAPH_HEIGHT + 7));
    dot.setAttribute("r", "2.5");
    dot.classList.add("mark-dot", `mark-${kind}`);
    graphMarks.append(tick, dot);
  }
}

let saveTimer: number | undefined;
function scheduleSave(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 1000);
}
function saveNow(): void {
  profile.training = getTrainingState();
  // Remember this run's average speed once it's long enough to mean something.
  const runMs = firstKeyAt !== null && lastKeyAt !== null ? lastKeyAt - firstKeyAt : 0;
  if (runMs >= WPM_WINDOW_MS) profile.lastWpm = Math.round(correct / 5 / (runMs / 60_000));
  saveStore(store);
}

function percentile(sorted: number[], q: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

/** Range from the visible points: 10th to 90th percentile plus margin, at least MIN_RANGE_SPAN wide. */
function targetRange(): [number, number] {
  const values = graphPoints.map((p) => p.wpm).sort((a, b) => a - b);
  let low = percentile(values, 0.1);
  let high = percentile(values, 0.9);
  const pad = Math.max(2, (high - low) * 0.15);
  low -= pad;
  high += pad;
  if (high - low < MIN_RANGE_SPAN) {
    const center = (high + low) / 2;
    low = center - MIN_RANGE_SPAN / 2;
    high = center + MIN_RANGE_SPAN / 2;
  }
  if (low < 0) {
    high -= low;
    low = 0;
  }
  return [Math.floor(low / 5) * 5, Math.ceil(high / 5) * 5];
}

function setLabel(el: HTMLElement, value: number): void {
  const text = String(Math.round(value));
  if (el.textContent !== text) el.textContent = text;
}

function drawGraph(dt: number): void {
  graph?.classList.toggle("is-visible", graphPoints.length > 1);
  if (graphPoints.length === 0) {
    graphLine.setAttribute("d", "");
    graphArea.setAttribute("d", "");
    return;
  }
  const kValue = reduceMotion ? 1 : 1 - Math.exp(-GRAPH_SMOOTHING * dt);
  const kX = reduceMotion ? 1 : 1 - Math.exp(-SMOOTHING * dt);
  for (const p of graphPoints) {
    p.shownWpm += (p.wpm - p.shownWpm) * kValue;
    p.shownX += (p.x - p.shownX) * kX;
  }
  const [wantedMin, wantedMax] = targetRange();
  if (!rangeInitialized) {
    graphMin = wantedMin;
    graphMax = wantedMax;
    rangeInitialized = true;
  }
  const kRange = reduceMotion ? 1 : 1 - Math.exp(-GRAPH_SMOOTHING * 0.4 * dt);
  graphMin += (wantedMin - graphMin) * kRange;
  graphMax += (wantedMax - graphMax) * kRange;
  setLabel(graphLabelHigh, graphMax);
  setLabel(graphLabelLow, graphMin);

  const span = graphMax - graphMin;
  const y = (wpm: number): number => {
    const clamped = Math.min(Math.max(wpm, graphMin), graphMax);
    return GRAPH_HEIGHT - ((clamped - graphMin) / span) * GRAPH_HEIGHT;
  };

  const pts = graphPoints.map((p) => `${p.shownX.toFixed(1)},${y(p.shownWpm).toFixed(1)}`);
  const d = `M${pts.join(" L")}`;
  graphLine.setAttribute("d", d);
  const first = graphPoints[0].shownX.toFixed(1);
  const last = graphPoints[graphPoints.length - 1].shownX.toFixed(1);
  graphArea.setAttribute("d", `${d} L${last},${GRAPH_HEIGHT} L${first},${GRAPH_HEIGHT} Z`);
}

function typeChar(key: string): void {
  const now = performance.now();
  const current = chars[index];
  const previous = index > 0 ? chars[index - 1].value : null;
  const ok = key === current.value;

  recordKeystroke(current.value, previous, ok, lastKeyAt === null ? null : now - lastKeyAt);
  pressLogo(current.value);
  lastKeyAt = now;

  current.state = ok ? "correct" : "incorrect";
  if (ok) {
    correct++;
    correctTimes.push(now);
    current.typedAt = now;
  } else {
    errors++;
    marks.set(current.el, "error");
    marksDirty = true;
  }
  render(current);
  recentKeystrokes.push(ok);
  if (recentKeystrokes.length > RECENT_ACCURACY_SIZE) recentKeystrokes.shift();
  runSamples.push({ t: (now - (firstKeyAt ?? now)) / 1000, wpm: currentWpm(now), error: !ok });

  // A new point grows out of the previous one instead of appearing at its final spot.
  const x = current.el.offsetLeft + current.el.offsetWidth / 2;
  const prev = graphPoints[graphPoints.length - 1];
  graphPoints.push({
    x,
    wpm: currentWpm(now),
    shownX: prev ? prev.shownX : x,
    shownWpm: prev ? prev.shownWpm : currentWpm(now),
  });

  index++;
  ensureBuffer();
  trimBehind();
  updatePosition();
  updateStats();
  updateInsights();
  scheduleSave();
}

function backspace(): void {
  if (index === 0) return;
  index--;
  const current = chars[index];
  if (current.state === "correct") {
    correct--;
    // Take exactly this char's keystroke out of the WPM window (if it is still in it).
    const at = correctTimes.lastIndexOf(current.typedAt ?? -1);
    if (at !== -1) correctTimes.splice(at, 1);
    current.typedAt = undefined;
  }
  current.state = "pending";
  current.corrected = true;
  corrections++;
  recordCorrection();
  marks.set(current.el, "correction");
  marksDirty = true;
  render(current);
  graphPoints.pop();
  for (let i = runSamples.length - 1; i >= 0; i--) {
    if (runSamples[i].removed) continue;
    runSamples[i].removed = true;
    break;
  }
  updatePosition();
  updateStats();
}

function tick(time: number, last: number): void {
  const dt = Math.min((time - last) / 1000, 0.1);
  const diff = targetOffset - renderedOffset;
  renderedOffset =
    reduceMotion || Math.abs(diff) < 0.05
      ? targetOffset
      : renderedOffset + diff * (1 - Math.exp(-SMOOTHING * dt));
  line.style.transform = `translate3d(${-renderedOffset}px, 0, 0)`;
  drawGraph(dt);
  if (marksDirty) drawMarks();
  const kCounter = reduceMotion ? 1 : 1 - Math.exp(-COUNTER_SMOOTHING * dt);
  shownWpm += (currentWpm(performance.now()) - shownWpm) * kCounter;
  const label = String(Math.round(shownWpm));
  if (statWpm.textContent !== label) statWpm.textContent = label;
  requestAnimationFrame((next) => tick(next, time));
}

function openSummary(): void {
  if (runSamples.length < 2) return;
  const run = {
    samples: runSamples,
    correct,
    errors,
    corrections,
    durationMs: (lastKeyAt ?? 0) - (firstKeyAt ?? 0),
  };
  renderSummaryChart(summaryChart, run);
  renderSummaryStats(summaryStats, run);
  saveNow();
  summaryDialog.showModal();
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Escape") {
    event.preventDefault();
    openSummary();
    return;
  }
  if (event.key === "Backspace") {
    event.preventDefault();
    backspace();
  } else if (event.key.length === 1) {
    event.preventDefault();
    if (firstKeyAt === null) {
      firstKeyAt = performance.now();
      updateHint();
    }
    typeChar(event.key);
  }
}

function focusInput(): void {
  input.focus({ preventScroll: true });
}

input.addEventListener("keydown", onKeyDown);
// The clock only starts at the first typed letter; say so until then.
function updateHint(): void {
  const focused = document.activeElement === input;
  const started = firstKeyAt !== null;
  hint.textContent = !started
    ? focused
      ? "ready, the clock starts with your first letter"
      : "start typing, the clock starts with your first letter"
    : "start typing to continue · esc for a summary";
  hint.classList.toggle("is-hidden", started && focused);
}
updateHint();
input.addEventListener("focus", updateHint);
input.addEventListener("blur", updateHint);
stage?.addEventListener("click", focusInput);
document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]")) return;
  const active = document.activeElement;
  const typingElsewhere =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    (active instanceof Node && profileSelect.contains(active));
  if (active === input || typingElsewhere) return;
  if (event.key.length === 1 || event.key === "Escape") {
    event.preventDefault();
    focusInput();
    if (event.key === "Escape") openSummary();
  }
});

// Profile picker: a custom listbox (button + popup) that works the same in every browser.
const profileOptions: HTMLLIElement[] = store.profiles.map((p) => {
  const option = document.createElement("li");
  option.id = `profile-option-${p.id}`;
  option.className = "select-option";
  option.setAttribute("role", "option");
  option.setAttribute("aria-selected", String(p.id === profile.id));
  option.dataset.id = p.id;
  option.textContent = `${p.name} · ${p.layout}`;
  profileList.append(option);
  return option;
});
profileCurrent.textContent = `${profile.name} · ${profile.layout}`;
let activeOption = Math.max(0, store.profiles.findIndex((p) => p.id === profile.id));

function setActiveOption(index: number): void {
  activeOption = Math.min(profileOptions.length - 1, Math.max(0, index));
  profileOptions.forEach((option, i) => option.classList.toggle("is-active", i === activeOption));
  const option = profileOptions[activeOption];
  if (option) {
    profileList.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  }
}

function openProfileMenu(): void {
  profileSelect.dataset.open = "true";
  profileButton.setAttribute("aria-expanded", "true");
  setActiveOption(store.profiles.findIndex((p) => p.id === profile.id));
  profileList.focus({ preventScroll: true });
}

function closeProfileMenu(returnFocus = true): void {
  if (profileSelect.dataset.open !== "true") return;
  profileSelect.dataset.open = "false";
  profileButton.setAttribute("aria-expanded", "false");
  if (returnFocus) profileButton.focus({ preventScroll: true });
}

function chooseProfile(index: number): void {
  const chosen = store.profiles[index];
  if (!chosen || chosen.id === profile.id) return closeProfileMenu();
  saveNow();
  store.activeId = chosen.id;
  saveStore(store);
  location.reload();
}

profileButton.addEventListener("click", () => {
  if (profileSelect.dataset.open === "true") closeProfileMenu();
  else openProfileMenu();
});
profileButton.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    openProfileMenu();
  }
});
profileList.addEventListener("keydown", (event) => {
  switch (event.key) {
    case "ArrowDown":
      setActiveOption(activeOption + 1);
      break;
    case "ArrowUp":
      setActiveOption(activeOption - 1);
      break;
    case "Home":
      setActiveOption(0);
      break;
    case "End":
      setActiveOption(profileOptions.length - 1);
      break;
    case "Enter":
    case " ":
      chooseProfile(activeOption);
      break;
    case "Escape":
      closeProfileMenu();
      break;
    case "Tab":
      closeProfileMenu(false);
      return;
    default:
      return;
  }
  event.preventDefault();
  event.stopPropagation();
});
profileOptions.forEach((option, index) => {
  option.addEventListener("pointermove", () => {
    if (index !== activeOption) setActiveOption(index);
  });
  option.addEventListener("click", () => chooseProfile(index));
});
document.addEventListener("pointerdown", (event) => {
  if (event.target instanceof Node && !profileSelect.contains(event.target)) closeProfileMenu(false);
});
profileList.addEventListener("focusout", (event) => {
  if (!(event.relatedTarget instanceof Node && profileSelect.contains(event.relatedTarget))) closeProfileMenu(false);
});

newProfileButton.addEventListener("click", () => {
  profileDialog.querySelector("form")?.reset();
  profileDialog.showModal();
});
profileDialog.addEventListener("close", () => {
  if (profileDialog.returnValue !== "create") return focusInput();
  const form = profileDialog.querySelector("form");
  if (!form) return;
  const data = new FormData(form);
  const name = String(data.get("name") ?? "").trim() || "Profile";
  const layout = (data.get("layout") === "sofle" ? "sofle" : "standard") as LayoutId;
  saveNow();
  const created = createProfile(name, layout);
  store.profiles.push(created);
  store.activeId = created.id;
  saveStore(store);
  location.reload();
});
summaryDialog.addEventListener("close", () => {
  if (summaryDialog.returnValue === "new") location.reload();
  else focusInput();
});

// Panel toggles, remembered per profile
function applyToggles(): void {
  guideEl.hidden = profile.help !== "keyboard";
  handsEl.hidden = profile.help !== "hands";
  for (const radio of helpMode.querySelectorAll<HTMLInputElement>("input[name=help]")) {
    radio.checked = radio.value === profile.help;
  }
  updateInsights();
}
// Helpers switch: a button that unfolds into the options and folds back after a choice or 5s idle
const HELPERS_IDLE_MS = 5000;
let helpersTimer: number | undefined;

// The switch animates to its exact width; measure it (fonts may change it after load).
function measureHelpers(): void {
  const inner = helpMode.querySelector<HTMLElement>(".segmented-options");
  if (inner) helpers.style.setProperty("--options-width", `${inner.offsetWidth + 8}px`);
}
measureHelpers();
document.fonts?.ready.then(measureHelpers);

function setHelpersOpen(open: boolean): void {
  if (open) measureHelpers();
  helpers.dataset.open = String(open);
  helpersToggle.setAttribute("aria-expanded", String(open));
  window.clearTimeout(helpersTimer);
  if (open) {
    helpersTimer = window.setTimeout(() => setHelpersOpen(false), HELPERS_IDLE_MS);
    helpMode.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
  }
}

helpersToggle.addEventListener("click", () => {
  const open = helpers.dataset.open !== "true";
  setHelpersOpen(open);
  if (!open) focusInput();
});
// Any interaction with the open options restarts the 5 second countdown
for (const type of ["pointermove", "keydown"]) {
  helpMode.addEventListener(type, () => {
    if (helpers.dataset.open === "true") setHelpersOpen(true);
  });
}
helpMode.addEventListener("click", (event) => {
  // A click on an option (also the current one) folds the switch back
  if ((event.target as HTMLElement).closest("label")) {
    window.setTimeout(() => {
      setHelpersOpen(false);
      focusInput();
    }, 150);
  }
});
helpMode.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "Enter") {
    event.preventDefault();
    event.stopPropagation();
    setHelpersOpen(false);
    focusInput();
  }
});
helpMode.addEventListener("change", (event) => {
  const value = (event.target as HTMLInputElement).value;
  profile.help = value === "hands" || value === "keyboard" ? value : "none";
  applyToggles();
  saveNow();
});
window.addEventListener("beforeunload", saveNow);
applyToggles();

ensureBuffer();
updatePosition();
renderedOffset = targetOffset; // no glide on first paint
requestAnimationFrame((time) => tick(time, time));
focusInput();
