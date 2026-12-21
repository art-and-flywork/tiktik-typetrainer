export const WORDS: readonly string[] = [
  "the", "of", "and", "to", "in", "is", "you", "that", "it", "he", "was", "for", "on", "are",
  "as", "with", "his", "they", "at", "be", "this", "have", "from", "or", "one", "had", "by",
  "word", "but", "not", "what", "all", "were", "we", "when", "your", "can", "said", "there",
  "use", "an", "each", "which", "she", "do", "how", "their", "if", "will", "up", "other",
  "about", "out", "many", "then", "them", "these", "so", "some", "her", "would", "make",
  "like", "him", "into", "time", "has", "look", "two", "more", "write", "go", "see", "number",
  "no", "way", "could", "people", "my", "than", "first", "water", "been", "call", "who",
  "oil", "its", "now", "find", "long", "down", "day", "did", "get", "come", "made", "may",
  "part", "over", "new", "sound", "take", "only", "little", "work", "know", "place", "year",
  "live", "me", "back", "give", "most", "very", "after", "thing", "our", "just", "name",
  "good", "sentence", "man", "think", "say", "great", "where", "help", "through", "much",
  "before", "line", "right", "too", "mean", "old", "any", "same", "tell", "boy", "follow",
  "came", "want", "show", "also", "around", "form", "three", "small", "set", "put", "end",
  "does", "another", "well", "large", "must", "big", "even", "such", "because", "turn",
  "here", "why", "ask", "went", "men", "read", "need", "land", "different", "home", "us",
  "move", "try", "kind", "hand", "picture", "again", "change", "off", "play", "spell", "air",
  "away", "animal", "house", "point", "page", "letter", "mother", "answer", "found", "study",
  "still", "learn", "should", "world", "high", "every", "near", "add", "food", "between",
  "own", "below", "country", "plant", "last", "school", "father", "keep", "tree", "never",
  "start", "city", "earth", "eye", "light", "thought", "head", "under", "story", "saw",
];

export function randomWords(count: number): string[] {
  return Array.from({ length: count }, () => WORDS[Math.floor(Math.random() * WORDS.length)]);
}

// Extra words so less common letters and combinations can be practiced too.
export const EXTRA_WORDS: readonly string[] = [
  "box", "fix", "mix", "six", "next", "text", "extra", "exact", "relax", "taxi", "wax", "fox",
  "zero", "zone", "size", "lazy", "crazy", "prize", "freeze", "dozen", "puzzle", "amaze",
  "quick", "quiet", "quite", "queen", "quest", "equal", "squad", "liquid", "question", "quote",
  "jump", "joke", "job", "join", "just", "enjoy", "major", "object", "jacket", "judge", "jazz",
  "key", "kick", "kind", "king", "kitchen", "knock", "know", "dark", "park", "black", "back",
  "very", "visit", "voice", "value", "every", "over", "never", "level", "travel", "vivid",
  "with", "think", "thank", "three", "throw", "other", "father", "weather", "rhythm",
  "check", "chair", "child", "much", "each", "reach", "teach", "watch", "match", "church",
  "shop", "show", "wish", "fresh", "short", "should", "sharp", "finish", "smash",
  "wrong", "write", "wrap", "when", "white", "while", "whole", "wheel", "whisper",
  "young", "yellow", "yes", "yet", "year", "you", "your", "early", "happy", "dry", "sky",
  "glad", "gold", "grow", "green", "great", "glow", "bright", "night", "light", "fight",
  "people", "simple", "apple", "purple", "please", "play", "plan", "place", "planet",
  "bring", "brown", "break", "bread", "broken", "number", "remember", "member", "behind",
  "climb", "clock", "close", "cloud", "click", "clean", "clear", "cycle", "music", "magic",
  "front", "frame", "friend", "from", "field", "flow", "fly", "flat", "fluffy", "effort",
];
