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

/** Letter layouts: three rows of ten keys, left to right, as typed by touch typists. */
export type KeymapId = "qwerty" | "azerty" | "qwertz" | "colemak" | "dvorak";

export const KEYMAPS: Record<KeymapId, { name: string; rows: [string, string, string] }> = {
  qwerty: { name: "QWERTY", rows: ["qwertyuiop", "asdfghjkl;", "zxcvbnm,./"] },
  azerty: { name: "AZERTY", rows: ["azertyuiop", "qsdfghjklm", "wxcvbn,;:!"] },
  qwertz: { name: "QWERTZ", rows: ["qwertzuiop", "asdfghjkl;", "yxcvbnm,.-"] },
  colemak: { name: "Colemak", rows: ["qwfpgjluy;", "arstdhneio", "zxcvbkm,./"] },
  dvorak: { name: "Dvorak", rows: ["',.pyfgcrl", "aoeuidhtns", ";qjkxbmwvz"] },
};

/** Which finger presses each of the ten columns; the same on every board shape. */
export const COLUMN_FINGERS: readonly Finger[] = ["lp", "lr", "lm", "li", "li", "ri", "ri", "rm", "rr", "rp"];

const BY_CHAR = new Map<string, Finger>();

/** Use this letter layout for finger lookups (call once at start). */
export function setKeymap(id: KeymapId): void {
  BY_CHAR.clear();
  for (const row of (KEYMAPS[id] ?? KEYMAPS.qwerty).rows) {
    [...row].forEach((c, col) => BY_CHAR.set(c, COLUMN_FINGERS[col]));
  }
  BY_CHAR.set(" ", "rt");
}
setKeymap("qwerty");

export function fingerFor(char: string): Finger | null {
  return BY_CHAR.get(char.toLowerCase()) ?? null;
}

export function handOf(finger: Finger): Hand {
  return finger.startsWith("l") ? "left" : "right";
}
