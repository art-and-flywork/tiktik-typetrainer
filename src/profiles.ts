import { emptyState, type TrainingState } from "./adaptive";

export type LayoutId = "standard" | "sofle";
export type HelpMode = "none" | "hands" | "keyboard";

export interface Profile {
  id: string;
  name: string;
  layout: LayoutId;
  help: HelpMode;
  training: TrainingState;
  createdAt: number;
  /** Average wpm of the last run, so the next one starts from there instead of 0. */
  lastWpm?: number;
}

interface Store {
  activeId: string;
  profiles: Profile[];
}

const STORAGE_KEY = "tiktik.v1";

export function createProfile(name: string, layout: LayoutId): Profile {
  return {
    id: crypto.randomUUID(),
    name,
    layout,
    help: layout === "sofle" ? "keyboard" : "none",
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
        return { activeId, profiles };
      }
    }
  } catch {
    // Corrupt data: start fresh rather than break the app.
  }
  const first = createProfile("Default", "standard");
  return { activeId: first.id, profiles: [first] };
}

export function saveStore(store: Store): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function activeProfile(store: Store): Profile {
  return store.profiles.find((p) => p.id === store.activeId) ?? store.profiles[0];
}
