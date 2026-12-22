import { FINGERS, type Finger, type Hand, fingerFor, handOf } from "./fingers";

/**
 * Learns which letters, letter pairs (bigrams) and fingers are weak or strong, and picks
 * words that practice weak items while surrounding them with strong ones, so practice
 * stays encouraging instead of a wall of mistakes.
 */

export interface Stat {
  attempts: number;
  errorRate: number; // exponential moving average, 0..1
  avgMs: number; // exponential moving average of time to type it
  hesitationRate?: number; // moving average, 0..1: how often you pause before it
}

export interface RhythmStat {
  samples: number;
  hesitations: number;
}

/** Everything that is learned about a typist; stored per profile. */
export interface TrainingState {
  letters: Record<string, Stat>;
  bigrams: Record<string, Stat>;
  fingers: Partial<Record<Finger, Stat>>;
  globalAvgMs: number;
  rhythm: { betweenWords: RhythmStat; withinWords: RhythmStat };
  hesitations: Record<string, number>; // bigram -> decaying hesitation count
  totals: { keystrokes: number; errors: number; corrections: number };
}

export function emptyState(): TrainingState {
  return {
    letters: {},
    bigrams: {},
    fingers: {},
    globalAvgMs: 0,
    rhythm: {
      betweenWords: { samples: 0, hesitations: 0 },
      withinWords: { samples: 0, hesitations: 0 },
    },
    hesitations: {},
    totals: { keystrokes: 0, errors: 0, corrections: 0 },
  };
}

const ALPHA = 0.15; // weight of each new sample in the moving averages
const MIN_ATTEMPTS = 4; // ignore items we have not seen often enough
const MAX_INTERVAL_MS = 1500; // longer pauses are breaks, not slowness
const WEAK_THRESHOLD = 0.35;
const HESITATION_WEIGHT = 2; // pausing before a key often is a weakness too, not only errors
const FINGER_WEIGHT = 0.5; // how much a weak finger makes its letters count as weak
const MAX_WEAK = 3;
const MAX_STRONG = 10;

let ALL_WORDS: readonly string[] = [];

/** The words to practise with: the chosen language's list. */
export function setWordList(words: readonly string[]): void {
  ALL_WORDS = words;
}

let state: TrainingState = emptyState();
const recentResults: boolean[] = []; // last typed chars this session, true = correct

export function setTrainingState(next: TrainingState): void {
  state = next;
}

export function getTrainingState(): TrainingState {
  return state;
}

const isLetter = (c: string): boolean => c >= "a" && c <= "z";

function update(stat: Stat | undefined, correct: boolean, ms: number | null, hesitated: boolean | null): Stat {
  const s = stat ?? { attempts: 0, errorRate: 0, avgMs: 0, hesitationRate: 0 };
  s.attempts++;
  s.errorRate += ALPHA * ((correct ? 0 : 1) - s.errorRate);
  if (ms !== null && correct) s.avgMs = s.avgMs === 0 ? ms : s.avgMs + ALPHA * (ms - s.avgMs);
  if (hesitated !== null) {
    const h = s.hesitationRate ?? 0;
    s.hesitationRate = h + ALPHA * ((hesitated ? 1 : 0) - h);
  }
  return s;
}

function updateRhythm(r: RhythmStat, hesitated: boolean): void {
  r.samples++;
  if (hesitated) r.hesitations++;
  // Keep it a recent picture rather than an all-time average.
  if (r.samples > 400) {
    r.samples /= 2;
    r.hesitations /= 2;
  }
}

/** Record one keystroke: what should have been typed, the char before it, and how it went. */
export function recordKeystroke(
  expected: string,
  previous: string | null,
  correct: boolean,
  intervalMs: number | null,
): void {
  recentResults.push(correct);
  if (recentResults.length > 40) recentResults.shift();
  state.totals.keystrokes++;
  if (!correct) state.totals.errors++;

  const ms = intervalMs !== null && intervalMs < MAX_INTERVAL_MS ? intervalMs : null;

  // Rhythm: a hesitation is a clearly longer gap than usual, but not a real break.
  // Pauses at the start of a word are mostly reading ahead, so only pauses inside a
  // word count against a letter or letter pair.
  let letterHesitation: boolean | null = null;
  if (ms !== null && correct && state.globalAvgMs > 0) {
    const hesitated = ms > Math.max(state.globalAvgMs * 2, state.globalAvgMs + 250);
    const between = expected === " " || previous === " ";
    if (!between) letterHesitation = hesitated;
    updateRhythm(between ? state.rhythm.betweenWords : state.rhythm.withinWords, hesitated);
    if (hesitated && !between && previous && isLetter(previous) && isLetter(expected)) {
      for (const k of Object.keys(state.hesitations)) {
        state.hesitations[k] *= 0.97;
        if (state.hesitations[k] < 0.1) delete state.hesitations[k];
      }
      const pair = previous + expected;
      state.hesitations[pair] = (state.hesitations[pair] ?? 0) + 1;
    }
  }

  if (ms !== null && correct) {
    state.globalAvgMs = state.globalAvgMs === 0 ? ms : state.globalAvgMs + 0.05 * (ms - state.globalAvgMs);
  }

  const finger = fingerFor(expected);
  if (finger) state.fingers[finger] = update(state.fingers[finger], correct, ms, letterHesitation);

  if (!isLetter(expected)) return;
  state.letters[expected] = update(state.letters[expected], correct, ms, letterHesitation);
  if (previous && isLetter(previous)) {
    const pair = previous + expected;
    state.bigrams[pair] = update(state.bigrams[pair], correct, ms, letterHesitation);
  }
}

export function recordCorrection(): void {
  state.totals.corrections++;
}

function weakness(stat: Stat | undefined): number {
  if (!stat || stat.attempts < MIN_ATTEMPTS) return 0;
  const slowness = state.globalAvgMs > 0 && stat.avgMs > 0 ? Math.max(0, stat.avgMs / state.globalAvgMs - 1) : 0;
  return stat.errorRate * 3 + slowness + (stat.hesitationRate ?? 0) * HESITATION_WEIGHT;
}

function letterWeakness(letter: string): number {
  const finger = fingerFor(letter);
  const fingerPart = finger ? weakness(state.fingers[finger]) * FINGER_WEIGHT : 0;
  return weakness(state.letters[letter]) + fingerPart;
}

function ranked(entries: Array<[string, Stat]>, score: (k: string) => number): Array<[string, number]> {
  return entries
    .filter(([, s]) => s.attempts >= MIN_ATTEMPTS)
    .map(([k]): [string, number] => [k, score(k)])
    .sort((a, b) => b[1] - a[1]);
}

export interface Focus {
  weakLetters: string[];
  weakBigrams: string[];
  strongLetters: string[];
}

export function getFocus(): Focus {
  const letters = ranked(Object.entries(state.letters), letterWeakness);
  const bigrams = ranked(Object.entries(state.bigrams), (k) => weakness(state.bigrams[k]));
  return {
    weakLetters: letters.filter(([, w]) => w > WEAK_THRESHOLD).slice(0, MAX_WEAK).map(([k]) => k),
    weakBigrams: bigrams.filter(([, w]) => w > WEAK_THRESHOLD).slice(0, MAX_WEAK).map(([k]) => k),
    strongLetters: letters
      .filter(([, w]) => w < WEAK_THRESHOLD / 2)
      .slice(-MAX_STRONG)
      .map(([k]) => k),
  };
}

export interface FingerInsight {
  finger: Finger;
  attempts: number;
  errorRate: number;
  relativeSpeed: number; // time per key relative to overall average; >1 is slower
  weakness: number;
}

export interface Insights {
  fingers: FingerInsight[];
  hands: Record<Hand, { errorRate: number; relativeSpeed: number; attempts: number }>;
  weakFingers: Finger[];
  rhythm: { betweenWords: number; withinWords: number }; // hesitation share, 0..1
  stickyCombos: string[];
}

export function getInsights(): Insights {
  const fingers: FingerInsight[] = FINGERS.map((finger) => {
    const s = state.fingers[finger];
    return {
      finger,
      attempts: s?.attempts ?? 0,
      errorRate: s?.errorRate ?? 0,
      relativeSpeed: s && s.avgMs > 0 && state.globalAvgMs > 0 ? s.avgMs / state.globalAvgMs : 1,
      weakness: weakness(s),
    };
  });

  const hand = (h: Hand) => {
    const own = fingers.filter((f) => handOf(f.finger) === h && f.attempts >= MIN_ATTEMPTS && f.finger !== "lt" && f.finger !== "rt");
    const total = own.reduce((n, f) => n + f.attempts, 0);
    if (total === 0) return { errorRate: 0, relativeSpeed: 1, attempts: 0 };
    return {
      errorRate: own.reduce((n, f) => n + f.errorRate * f.attempts, 0) / total,
      relativeSpeed: own.reduce((n, f) => n + f.relativeSpeed * f.attempts, 0) / total,
      attempts: total,
    };
  };

  const share = (r: RhythmStat): number => (r.samples > 0 ? r.hesitations / r.samples : 0);

  return {
    fingers,
    hands: { left: hand("left"), right: hand("right") },
    weakFingers: fingers
      .filter((f) => f.weakness > WEAK_THRESHOLD)
      .sort((a, b) => b.weakness - a.weakness)
      .slice(0, 2)
      .map((f) => f.finger),
    rhythm: { betweenWords: share(state.rhythm.betweenWords), withinWords: share(state.rhythm.withinWords) },
    stickyCombos: Object.entries(state.hesitations)
      .filter(([, n]) => n >= 1.5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k),
  };
}

/** Share of recent keystrokes that were wrong; used to ease off when it gets frustrating. */
function recentErrorRate(): number {
  if (recentResults.length < 10) return 0;
  return recentResults.filter((ok) => !ok).length / recentResults.length;
}

function weakHits(word: string, f: Focus): number {
  let hits = 0;
  for (const l of f.weakLetters) if (word.includes(l)) hits++;
  for (const b of f.weakBigrams) if (word.includes(b)) hits += 2;
  return hits;
}

function strongShare(word: string, f: Focus): number {
  if (f.strongLetters.length === 0) return 0.5;
  let strong = 0;
  for (const c of word) if (f.strongLetters.includes(c)) strong++;
  return strong / word.length;
}

function pickFrom(candidates: string[], avoid: readonly string[]): string {
  const pool = candidates.filter((w) => !avoid.includes(w));
  const list = pool.length ? pool : candidates;
  return list[Math.floor(Math.random() * list.length)];
}

let wordsSinceFocus = 0;
const recentWords: string[] = []; // not repeated within a few words, so lines stay varied
const RECENT_WORDS = 8;

/**
 * Next words to show. Roughly every third word targets a weak item (less often when
 * the typist is making many mistakes); the words around it lean on strong letters.
 */
export function nextWords(count: number): string[] {
  const f = getFocus();
  const hasFocus = f.weakLetters.length + f.weakBigrams.length > 0;
  const focusEvery = recentErrorRate() > 0.12 ? 5 : 3;
  const out: string[] = [];

  for (let i = 0; i < count; i++) {
    let word: string;
    wordsSinceFocus++;
    if (hasFocus && wordsSinceFocus >= focusEvery) {
      wordsSinceFocus = 0;
      // Words with a weak item, preferring ones that are otherwise made of strong letters.
      const scored = ALL_WORDS.filter((w) => weakHits(w, f) > 0)
        .map((w) => ({ w, s: weakHits(w, f) * 2 + strongShare(w, f) }))
        .sort((a, b) => b.s - a.s);
      word = scored.length
        ? pickFrom(scored.slice(0, 12).map((x) => x.w), recentWords)
        : pickFrom([...ALL_WORDS], recentWords);
    } else {
      // Comfort words: no weak items, mostly strong letters.
      const comfortable = ALL_WORDS.filter((w) => weakHits(w, f) === 0)
        .map((w) => ({ w, s: strongShare(w, f) + Math.random() * 0.3 }))
        .sort((a, b) => b.s - a.s);
      const pool = comfortable.slice(0, Math.max(40, Math.floor(comfortable.length * 0.4)));
      word = pickFrom(pool.map((x) => x.w), recentWords);
    }
    out.push(word);
    recentWords.push(word);
    if (recentWords.length > RECENT_WORDS) recentWords.shift();
  }
  return out;
}
