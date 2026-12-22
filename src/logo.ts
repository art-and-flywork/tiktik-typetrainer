import { fingerFor, handOf } from "./fingers";

/**
 * The logo types along: every keystroke presses one "tik" down like a key, the first
 * for the left hand and the second for the right, with a springy release.
 */
const PRESS: Keyframe[] = [
  { transform: "translateY(0) scale(1, 1)" },
  { transform: "translateY(3px) scale(1.06, 0.86)", offset: 0.18, easing: "cubic-bezier(0.3, 0, 0.6, 1)" },
  { transform: "translateY(-2px) scale(0.98, 1.04)", offset: 0.5, easing: "ease-in-out" },
  { transform: "translateY(0.75px) scale(1.01, 0.98)", offset: 0.75, easing: "ease-in-out" },
  { transform: "translateY(0) scale(1, 1)" },
];

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

export function pressLogo(char: string): void {
  if (reduceMotion.matches) return;
  const finger = fingerFor(char);
  if (!finger) return;
  const el = document.getElementById(handOf(finger) === "left" ? "logo-left" : "logo-right");
  if (!el) return;
  // A new press restarts the bounce instead of queueing up behind the previous one.
  for (const a of el.getAnimations()) a.cancel();
  el.animate(PRESS, { duration: 380 });
}
