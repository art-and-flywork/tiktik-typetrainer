import { randomWords } from "./words";

type CharState = "pending" | "correct" | "incorrect";

interface Char {
  value: string;
  state: CharState;
  el: HTMLSpanElement;
}

const BUFFER_AHEAD = 200; // keep at least this many untyped chars rendered
const KEEP_BEHIND = 200; // drop typed chars beyond this to keep the DOM small

function requireEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

const line = requireEl<HTMLDivElement>("line");
const input = requireEl<HTMLInputElement>("typing-input");
const hint = requireEl<HTMLParagraphElement>("hint");
const statChars = requireEl<HTMLSpanElement>("stat-chars");
const statErrors = requireEl<HTMLSpanElement>("stat-errors");
const statWpm = requireEl<HTMLSpanElement>("stat-wpm");
const stage = document.querySelector<HTMLElement>(".stage");

const chars: Char[] = [];
let index = 0;
let correct = 0;
let errors = 0;
// Timestamps (ms) of correctly typed chars, for the rolling WPM.
const correctTimes: number[] = [];
let firstKeyAt: number | null = null;
const WPM_WINDOW_MS = 10_000;

// Scroll smoothing: the rendered offset eases towards the target offset each frame.
let targetOffset = 0;
let renderedOffset = 0;
const SMOOTHING = 12; // higher = snappier, lower = floatier
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Width of chars removed from the front, so the line offset stays continuous.
let removedWidth = 0;

function appendWords(count: number): void {
  const text = randomWords(count).join(" ") + " ";
  const fragment = document.createDocumentFragment();
  for (const value of text) {
    const el = document.createElement("span");
    el.className = "char";
    el.textContent = value;
    fragment.append(el);
    chars.push({ value, state: "pending", el });
  }
  line.append(fragment);
}

function ensureBuffer(): void {
  while (chars.length - index < BUFFER_AHEAD) appendWords(20);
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
  // Compensate with padding so the visual position does not jump.
  line.style.paddingLeft = `${removedWidth}px`;
}

function updatePosition(): void {
  const current = chars[index];
  targetOffset = current.el.offsetLeft;
  for (const c of chars) c.el.classList.remove("is-current");
  current.el.classList.add("is-current");
}

function render(c: Char): void {
  c.el.classList.toggle("is-correct", c.state === "correct");
  c.el.classList.toggle("is-incorrect", c.state === "incorrect");
}

function updateStats(): void {
  statChars.textContent = String(correct);
  statErrors.textContent = String(errors);
}

function typeChar(key: string): void {
  const current = chars[index];
  if (key === current.value) {
    current.state = "correct";
    correct++;
    correctTimes.push(performance.now());
  } else {
    current.state = "incorrect";
    errors++;
  }
  render(current);
  index++;
  ensureBuffer();
  trimBehind();
  updatePosition();
  updateStats();
}

function backspace(): void {
  if (index === 0) return;
  index--;
  const current = chars[index];
  if (current.state === "correct") {
    correct--;
    correctTimes.pop();
  }
  current.state = "pending";
  render(current);
  updatePosition();
  updateStats();
}

function updateWpm(): void {
  if (firstKeyAt === null) return;
  const now = performance.now();
  while (correctTimes.length && now - correctTimes[0] > WPM_WINDOW_MS) correctTimes.shift();
  // Until 10 seconds have passed, average over the time typed so far.
  const windowMs = Math.min(WPM_WINDOW_MS, Math.max(now - firstKeyAt, 1000));
  const wpm = correctTimes.length / 5 / (windowMs / 60_000);
  statWpm.textContent = String(Math.round(wpm));
}

function tick(time: number, last: number): void {
  const dt = Math.min((time - last) / 1000, 0.1);
  const diff = targetOffset - renderedOffset;
  renderedOffset = reduceMotion || Math.abs(diff) < 0.05 ? targetOffset : renderedOffset + diff * (1 - Math.exp(-SMOOTHING * dt));
  line.style.transform = `translate3d(${-renderedOffset}px, 0, 0)`;
  requestAnimationFrame((next) => tick(next, time));
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (firstKeyAt === null && event.key.length === 1) firstKeyAt = performance.now();
  if (event.key === "Backspace") {
    event.preventDefault();
    backspace();
  } else if (event.key.length === 1) {
    event.preventDefault();
    typeChar(event.key);
  }
}

function focusInput(): void {
  input.focus({ preventScroll: true });
}

input.addEventListener("keydown", onKeyDown);
input.addEventListener("focus", () => hint.classList.add("is-hidden"));
input.addEventListener("blur", () => hint.classList.remove("is-hidden"));
stage?.addEventListener("click", focusInput);
document.addEventListener("keydown", (event) => {
  if (document.activeElement !== input && event.key.length === 1) focusInput();
});

ensureBuffer();
updatePosition();
renderedOffset = targetOffset; // no glide on first paint
requestAnimationFrame((time) => tick(time, time));
setInterval(updateWpm, 250);
focusInput();
