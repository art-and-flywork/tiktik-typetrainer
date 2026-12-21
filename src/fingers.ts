export type Finger = "lp" | "lr" | "lm" | "li" | "lt" | "rt" | "ri" | "rm" | "rr" | "rp";
export type Hand = "left" | "right";

export const FINGERS: readonly Finger[] = ["lp", "lr", "lm", "li", "lt", "rt", "ri", "rm", "rr", "rp"];

export const FINGER_NAMES: Record<Finger, string> = {
  lp: "left pinky",
  lr: "left ring",
  lm: "left middle",
  li: "left index",
  lt: "left thumb",
  rt: "right thumb",
  ri: "right index",
  rm: "right middle",
  rr: "right ring",
  rp: "right pinky",
};

// Standard touch-typing finger assignment; the same for row- and column-staggered boards.
const ASSIGNMENT: Record<Finger, string> = {
  lp: "qaz",
  lr: "wsx",
  lm: "edc",
  li: "rfvtgb",
  lt: "",
  rt: " ",
  ri: "yhnujm",
  rm: "ik,",
  rr: "ol.",
  rp: "p;/'",
};

const BY_CHAR = new Map<string, Finger>();
for (const finger of FINGERS) for (const c of ASSIGNMENT[finger]) BY_CHAR.set(c, finger);

export function fingerFor(char: string): Finger | null {
  return BY_CHAR.get(char.toLowerCase()) ?? null;
}

export function handOf(finger: Finger): Hand {
  return finger.startsWith("l") ? "left" : "right";
}
