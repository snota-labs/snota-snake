// Persistence boundary (DESIGN.md → Cross-cutting concerns). The only module
// touching localStorage. Key names and value formats are fixed by live user
// data (DESIGN.md → Constraints → Persisted user data); don't change them.
//
// Storage may be unavailable (even accessing `localStorage` can throw) or
// refuse writes. A failed read behaves as though nothing is stored; a failed
// write is skipped. Either way the game plays on, just without remembering.
import { storageKeyPrefix } from "./config";

export type InputMode = "touch" | "keyboard";
export type GameMode = "one" | "two";

const bestKey = `${storageKeyPrefix}-best`;
const inputModeKey = `${storageKeyPrefix}-input-mode`;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Skipped: the value just isn't remembered.
  }
}

/**
 * The stored single-player best, 0 if none. A non-numeric stored value
 * comes back as NaN, as it always has, and setBestIfHigher never replaces it.
 */
export function getBest(): number {
  return Number(read(bestKey) ?? 0);
}

/**
 * The best-score guard. Stores `score` as the new best, as a decimal string,
 * only in single-player and only when it beats `best` (the current best).
 * Returns the best after the call: `score` if it won, else `best`. The
 * return value stands even when the write itself fails.
 */
export function setBestIfHigher(
  score: number,
  { mode, best }: { mode: GameMode; best: number },
): number {
  if (mode !== "one" || !(score > best)) return best;
  write(bestKey, String(score));
  return score;
}

/** The stored layout override, or null if none or not a known layout. */
export function getInputMode(): InputMode | null {
  const saved = read(inputModeKey);
  return saved === "touch" || saved === "keyboard" ? saved : null;
}

export function setInputMode(mode: InputMode): void {
  write(inputModeKey, mode);
}
