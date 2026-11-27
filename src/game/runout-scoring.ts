// Rocket Run-Out© scoring for one rack.
//
// This is a copy of scoreRack() from the Rocket Pool Tour app
// (rocket/lib/rro/scoring.ts), which is the reference implementation of the
// published rule. If the rule changes there, change it here too.

/** `rro9` = 4 solids, 4 stripes, the 8. `rro11` = 5 + 5 + the 8 (Pro, the tour format). */
export type Variant = "rro9" | "rro11";

export type BreakResult = "made" | "dry" | "scratch";

export interface RackInput {
  game: Variant;
  breakResult: BreakResult;
  tookBallInHand: boolean;
  /** Balls of each suit pocketed in the rack, break included. */
  solids: number;
  stripes: number;
  /** The 8 was pocketed after a full suit was down. */
  eightLegal: boolean;
}

export type RackOutcome = "break_and_run" | "dry_break_and_run" | "ball_in_hand_run" | "salvage" | "incomplete";

export interface RackScore {
  points: number;
  balls: number;
  outcome: RackOutcome;
}

export const SUIT_SIZE: Record<Variant, number> = { rro9: 4, rro11: 5 };

export const VARIANT_LABEL: Record<Variant, string> = {
  rro9: "Rocket Run-Out",
  rro11: "Rocket Run-Out Pro",
};

export const POINTS = {
  BREAK_AND_RUN: 200,
  DRY_BREAK_AND_RUN: 150,
  BALL_IN_HAND_RUN: 100,
  SALVAGE_MAX: 60,
  PER_BALL: 10,
  MAX: 200,
} as const;

export const OUTCOME_LABEL: Record<RackOutcome, string> = {
  break_and_run: "Break and Run",
  dry_break_and_run: "Dry Break and Run",
  ball_in_hand_run: "Ball-in-Hand Run",
  salvage: "Salvage",
  incomplete: "Incomplete Run",
};

/** A match is 5 racks per player. */
export const RACKS_PER_MATCH = 5;

export function scoreRack(r: RackInput): RackScore {
  const suit = SUIT_SIZE[r.game];
  const best = Math.max(r.solids, r.stripes);
  const ranOut = r.eightLegal && best >= suit;
  const balls = r.solids + r.stripes + (ranOut ? 1 : 0);

  // Scratch on the break: ball in hand, but the rack is capped at 60.
  if (r.breakResult === "scratch") {
    const raw = ranOut ? POINTS.SALVAGE_MAX : best * POINTS.PER_BALL;
    return { points: Math.min(raw, POINTS.SALVAGE_MAX), balls, outcome: "salvage" };
  }

  if (ranOut) {
    // Ball in hand is always available after the break; taking it caps the
    // run at 100 regardless of what the break did.
    if (r.tookBallInHand) return { points: POINTS.BALL_IN_HAND_RUN, balls, outcome: "ball_in_hand_run" };
    if (r.breakResult === "made") return { points: POINTS.BREAK_AND_RUN, balls, outcome: "break_and_run" };
    return { points: POINTS.DRY_BREAK_AND_RUN, balls, outcome: "dry_break_and_run" };
  }

  // Missed before completing the run: 10 per ball, whichever suit is highest.
  return { points: best * POINTS.PER_BALL, balls, outcome: "incomplete" };
}
