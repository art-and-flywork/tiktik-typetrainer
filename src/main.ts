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
const stage = document.querySelector<HTMLElement>(".stage");

const chars: Char[] = [];
let index = 0;
let correct = 0;
let errors = 0;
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
  const offset = current.el.offsetLeft;
  line.style.transform = `translateX(${-offset}px)`;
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
  if (current.state === "correct") correct--;
  current.state = "pending";
  render(current);
  updatePosition();
  updateStats();
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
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
// Position instantly on first paint, then enable the smooth transition.
line.style.transition = "none";
updatePosition();
requestAnimationFrame(() => {
  line.style.transition = "";
  focusInput();
});
