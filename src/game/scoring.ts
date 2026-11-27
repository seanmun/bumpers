const NAMES: Record<string, string> = {
  "-3": "Albatross",
  "-2": "Eagle",
  "-1": "Birdie",
  "0": "Par",
  "1": "Bogey",
  "2": "Double bogey",
  "3": "Triple bogey",
};

/** Golf name for a hole score. */
export function resultName(strokes: number, par: number): string {
  if (strokes === 1) return "Ace";
  const d = strokes - par;
  return NAMES[String(d)] ?? (d > 0 ? `+${d}` : String(d));
}

/** Score relative to par, golf style: E, +2, −1. */
export function relativeToPar(d: number): string {
  return d === 0 ? "E" : d > 0 ? `+${d}` : `−${-d}`;
}

/** Scorecard marking: circles for under par, squares for over. */
export function markClass(d: number): string {
  if (d <= -2) return "eagle";
  if (d === -1) return "birdie";
  if (d === 1) return "bogey";
  if (d >= 2) return "double";
  return "";
}
