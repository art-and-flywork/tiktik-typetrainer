import { KEYMAPS, type KeymapId } from "./fingers";
import { LANGUAGES, type LanguageId } from "./languages";
import { emptyState, type TrainingState } from "./adaptive";

/** Board shape. Older profiles only had "standard" and "sofle". */
export type LayoutId = "standard" | "split" | "sofle" | "corne";
export const LAYOUTS: readonly LayoutId[] = ["standard", "split", "sofle", "corne"];
export type HelpMode = "none" | "hands" | "keyboard";

export interface Profile {
  id: string;
  name: string;
  layout: LayoutId;
  keymap: KeymapId;
  help: HelpMode;
  training: TrainingState;
  createdAt: number;
  /** Average wpm of the last run, so the next one starts from there instead of 0. */
  lastWpm?: number;
}

interface Store {
  activeId: string;
  profiles: Profile[];
  /** Language of the interface and the practice words. */
  language: LanguageId;
}

/** First visit: follow the browser's language when we have it. */
function defaultLanguage(): LanguageId {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const id = tag.slice(0, 2).toLowerCase();
    if (LANGUAGES.some((l) => l.id === id)) return id as LanguageId;
  }
  return "en";
}

const STORAGE_KEY = "tiktik.v1";

export function createProfile(name: string, layout: LayoutId, keymap: KeymapId = "qwerty"): Profile {
  return {
    id: crypto.randomUUID(),
    name,
    layout,
    keymap,
    // On a split board the keyboard guide is useful from the start.
    help: layout === "standard" ? "none" : "keyboard",
    training: emptyState(),
    createdAt: Date.now(),
  };
}

/** Fill in fields that older saved data may lack. */
function normalize(p: Profile): Profile {
  const base = emptyState();
  const t = p.training ?? base;
  // Older data used on/off switches instead of one help mode.
  const legacy = p as Profile & { showFingers?: boolean; showHands?: boolean; showKeyboard?: boolean };
  if (!p.help) {
    p.help = legacy.showHands ? "hands" : legacy.showKeyboard || legacy.showFingers ? "keyboard" : "none";
  }
  delete legacy.showFingers;
  delete legacy.showHands;
  delete legacy.showKeyboard;
  return {
    ...createProfile(p.name ?? "Profile", p.layout ?? "standard"),
    ...p,
    layout: LAYOUTS.includes(p.layout) ? p.layout : "standard",
    keymap: p.keymap && p.keymap in KEYMAPS ? p.keymap : "qwerty",
    training: {
      ...base,
      ...t,
      rhythm: { ...base.rhythm, ...t.rhythm },
      totals: { ...base.totals, ...t.totals },
    },
  };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Store;
      if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        const profiles = parsed.profiles.map(normalize);
        const activeId = profiles.some((p) => p.id === parsed.activeId) ? parsed.activeId : profiles[0].id;
        const language = LANGUAGES.some((l) => l.id === parsed.language) ? parsed.language : defaultLanguage();
        return { activeId, profiles, language };
      }
    }
  } catch {
    // Corrupt data: start fresh rather than break the app.
  }
  const first = createProfile("Default", "standard");
  return { activeId: first.id, profiles: [first], language: defaultLanguage() };
}

export function saveStore(store: Store): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function activeProfile(store: Store): Profile {
  return store.profiles.find((p) => p.id === store.activeId) ?? store.profiles[0];
}
