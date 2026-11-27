// Rocket Run-Out©, played solo: a match of five racks. Break, pick solids or
// stripes, run them out and make the 8 last. Every rack produces a score.
//
// Rules as published at therocketpooltour.com/format.
import type { Point } from "./course";
import { makeBall, stopBall, type Ball } from "./physics";
import { dropCue, respot } from "./rules";
import {
  OUTCOME_LABEL,
  RACKS_PER_MATCH,
  scoreRack,
  SUIT_SIZE,
  VARIANT_LABEL,
  type BreakResult,
  type RackScore,
  type Variant,
} from "./runout-scoring";
import { L, R, W } from "./table";
import { ballLook, TableGame, type BaseUi } from "./table-game";

export type Suit = "solids" | "stripes";
type Kind = Suit | "eight";

export interface RackResult extends RackScore {
  title: string;
  detail: string;
}

export interface RunOutUi extends BaseUi {
  variant: Variant;
  /** Finished racks in this match. */
  racks: RackScore[];
  phase: "break" | "run";
  suit: Suit | null;
  /** Balls pocketed so far this rack, break included. */
  solids: number;
  stripes: number;
  /** In `choose` mode: what the player is deciding. */
  ask: "eight" | "suit" | null;
  result: RackResult | null;
}

/** The head string: a quarter of the way down the table. The break is from behind it. */
export const HEAD_STRING = L / 4;
/** The foot spot, where the front ball of the rack sits. */
export const FOOT_SPOT: Point = { x: W / 2, y: (L * 3) / 4 };

/** How much harder the break can be hit than an ordinary shot. */
const BREAK_POWER = 1.4;

const HEAD_SPOT: Point = { x: W / 2, y: HEAD_STRING - 10 };

// Rack shapes, front row first. The 9-ball game is a diamond. The 11-ball Pro
// shape here is a guess (a ten-ball triangle with one ball behind) until the
// official layout is confirmed.
const ROWS: Record<Variant, number[]> = { rro9: [1, 2, 3, 2, 1], rro11: [1, 2, 3, 4, 1] };

/** Slot indexes, counting row by row from the front. */
function slotRoles(rows: number[]) {
  const starts: number[] = [];
  let n = 0;
  for (const c of rows) {
    starts.push(n);
    n += c;
  }
  // The widest row holds the two corners; the 8 goes in the middle of the three-ball row.
  const wide = rows.indexOf(Math.max(...rows));
  const three = rows.indexOf(3);
  return { top: 0, bottom: n - 1, cornerA: starts[wide], cornerB: starts[wide] + rows[wide] - 1, eight: starts[three] + 1, count: n };
}

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [list[i], list[k]] = [list[k], list[i]];
  }
  return list;
}

/**
 * Ball numbers for each rack slot, following the racking rule: the lowest
 * solid and lowest stripe at top and bottom (either way round), one solid and
 * one stripe in the corners, the 8 in the middle. Everything else is random.
 */
export function rackNumbers(variant: Variant): number[] {
  const suit = SUIT_SIZE[variant];
  const roles = slotRoles(ROWS[variant]);
  const solids = shuffle(Array.from({ length: suit - 1 }, (_, i) => i + 2));
  const stripes = shuffle(Array.from({ length: suit - 1 }, (_, i) => i + 10));
  const slots = new Array<number>(roles.count).fill(-1);
  const flip = Math.random() < 0.5;
  slots[roles.top] = flip ? 9 : 1;
  slots[roles.bottom] = flip ? 1 : 9;
  const swap = Math.random() < 0.5;
  slots[roles.cornerA] = swap ? stripes.pop()! : solids.pop()!;
  slots[roles.cornerB] = swap ? solids.pop()! : stripes.pop()!;
  slots[roles.eight] = 8;
  const rest = shuffle([...solids, ...stripes]);
  return slots.map((n) => (n === -1 ? rest.pop()! : n));
}

/** Where each rack slot sits, front ball on the foot spot. */
export function rackSpots(variant: Variant): Point[] {
  const d = 2 * R + 0.08;
  const h = d * 0.866;
  return ROWS[variant].flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => ({
      x: FOOT_SPOT.x + (i - (count - 1) / 2) * d,
      y: FOOT_SPOT.y + row * h,
    })),
  );
}

const kindOf = (n: number): Kind => (n === 8 ? "eight" : n < 8 ? "solids" : "stripes");

interface ShotTally {
  solids: number;
  stripes: number;
  eight: boolean;
  scratch: boolean;
}

const newTally = (): ShotTally => ({ solids: 0, stripes: 0, eight: false, scratch: false });

const storageKey = (v: Variant) => `pool-runout-${v}-v1`;

export class RunOutGame extends TableGame<RunOutUi> {
  ui: RunOutUi;

  private shot: ShotTally = newTally();
  private breakResult: BreakResult = "dry";
  private tookBallInHand = false;

  constructor(variant: Variant) {
    super();
    let racks: RackScore[] = [];
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(variant)) ?? "null");
      if (saved && Array.isArray(saved.racks) && saved.racks.length < RACKS_PER_MATCH) racks = saved.racks;
    } catch {
      // No storage, or a bad save: start fresh.
    }
    this.ui = {
      variant,
      racks,
      phase: "break",
      suit: null,
      solids: 0,
      stripes: 0,
      ask: null,
      result: null,
      mode: "place",
      hint: "",
      tip: { a: 0, b: 0 },
      overhead: false,
    };
    this.newRack();
  }

  get suitSize(): number {
    return SUIT_SIZE[this.ui.variant];
  }

  get total(): number {
    return this.ui.racks.reduce((sum, r) => sum + r.points, 0);
  }

  get matchDone(): boolean {
    return this.ui.racks.length >= RACKS_PER_MATCH;
  }

  private save(): void {
    try {
      localStorage.setItem(storageKey(this.ui.variant), JSON.stringify({ racks: this.ui.racks }));
    } catch {
      // Storage is optional.
    }
  }

  /* ---------- racks ---------- */

  /** Rack the balls and put the cue ball in hand behind the head string. */
  private newRack(): void {
    const numbers = rackNumbers(this.ui.variant);
    const balls = [makeBall(0, HEAD_SPOT.x, HEAD_SPOT.y)];
    const looks = [ballLook(0)];
    rackSpots(this.ui.variant).forEach((p, k) => {
      // A real rack is never perfect. A hair of looseness keeps every break different.
      const jx = (Math.random() - 0.5) * 0.04;
      const jy = (Math.random() - 0.5) * 0.04;
      balls.push(makeBall(k + 1, p.x + jx, p.y + jy));
      looks.push(ballLook(numbers[k]));
    });
    this.shot = newTally();
    this.breakResult = "dry";
    this.tookBallInHand = false;
    this.placeMaxY = HEAD_STRING;
    this.powerScale = BREAK_POWER;
    this.resetTable(balls, looks, Math.PI / 2);
    this.set({
      phase: "break",
      suit: null,
      solids: 0,
      stripes: 0,
      ask: null,
      result: null,
      mode: "place",
      tip: { a: 0, b: 0 },
      hint: "Drag the cue ball anywhere behind the head string, then break.",
    });
  }

  nextRack(): void {
    if (this.matchDone) return;
    this.newRack();
  }

  newMatch(): void {
    this.set({ racks: [] });
    this.save();
    this.newRack();
  }

  /* ---------- decisions ---------- */

  /** The 8 went down on the break: rack again and break again. */
  rebreak(): void {
    if (this.ui.ask === "eight") this.newRack();
  }

  /** The 8 went down on the break: put it back on the foot spot and play on. */
  spotEight(): void {
    if (this.ui.ask !== "eight") return;
    const eight = this.balls.find((b) => !b.cue && this.looks[b.id].number === 8);
    if (eight) {
      respot(eight, FOOT_SPOT, this.balls);
      this.sinks.delete(eight.id);
    }
    this.askSuit();
  }

  chooseSuit(suit: Suit): void {
    if (this.ui.ask !== "suit") return;
    const name = suit === "solids" ? "Solids" : "Stripes";
    if (this.breakResult === "scratch") {
      this.set({ suit, ask: null, phase: "run", mode: "place", hint: `${name}. Ball in hand: drag the cue ball where you want it.` });
    } else {
      this.set({ suit, ask: null, phase: "run", mode: "aim", hint: `${name}. Run them out, then the 8.` });
    }
  }

  /** Always allowed after the break, but a run-out is then worth 100 at most. */
  takeBallInHand(): void {
    if (this.ui.mode !== "aim" || this.ui.phase !== "run") return;
    this.tookBallInHand = true;
    this.set({ mode: "place", hint: "Ball in hand. A run-out is now worth 100. Drag the cue ball where you want it." });
  }

  private askSuit(): void {
    this.set({ mode: "choose", ask: "suit", hint: "Table is open. Pick solids or stripes." });
  }

  /* ---------- rules ---------- */

  protected struck(): void {
    this.shot = newTally();
    this.set({ mode: "rolling", hint: this.ui.phase === "break" ? "Break." : "Rolling." });
  }

  protected pocketed(ball: Ball): void {
    if (ball.cue) {
      this.shot.scratch = true;
      return;
    }
    const kind = kindOf(this.looks[ball.id].number);
    if (kind === "eight") this.shot.eight = true;
    else this.shot[kind]++;
  }

  protected settle(): void {
    const shot = this.shot;
    const solids = this.ui.solids + shot.solids;
    const stripes = this.ui.stripes + shot.stripes;
    const tip = { a: 0, b: 0 };

    if (this.ui.phase === "break") {
      // The break never ends the turn. The table is open whatever went down.
      this.placeMaxY = L;
      this.powerScale = 1;
      const made = shot.solids + shot.stripes > 0 || shot.eight;
      this.breakResult = shot.scratch ? "scratch" : made ? "made" : "dry";
      if (shot.scratch) dropCue(this.cue, HEAD_SPOT, this.balls, []);
      this.set({ solids, stripes, tip });
      if (shot.eight) {
        this.set({ mode: "choose", ask: "eight", hint: "The 8 went down on the break. Break again, or spot it and play on?" });
      } else {
        this.askSuit();
      }
      if (shot.scratch) {
        this.set({ hint: `Scratch on the break. Ball in hand, but this rack is worth 60 at most. ${this.ui.hint}` });
      }
      return;
    }

    const suit = this.ui.suit!;
    const ownBefore = this.ui[suit];
    const ownNow = suit === "solids" ? solids : stripes;
    const size = this.suitSize;
    this.set({ solids, stripes, tip });

    if (shot.eight) {
      // The 8 must go last, on its own shot, with no scratch.
      const legal = ownBefore >= size && !shot.scratch;
      this.finishRack(legal, legal ? "" : ownBefore >= size ? "Scratched on the 8." : "The 8 went down early.");
    } else if (shot.scratch) {
      stopBall(this.cue);
      this.finishRack(false, "Scratch.");
    } else if (ownNow > ownBefore) {
      const left = size - ownNow;
      this.set({ mode: "aim", hint: left > 0 ? `${ownNow} down, ${left} to go, then the 8.` : "Suit cleared. Now the 8." });
    } else {
      this.finishRack(false, "Missed.");
    }
  }

  private finishRack(eightLegal: boolean, why: string): void {
    const score = scoreRack({
      game: this.ui.variant,
      breakResult: this.breakResult,
      tookBallInHand: this.tookBallInHand,
      solids: this.ui.solids,
      stripes: this.ui.stripes,
      eightLegal,
    });
    const ranOut = eightLegal && Math.max(this.ui.solids, this.ui.stripes) >= this.suitSize;
    const best = Math.max(this.ui.solids, this.ui.stripes);
    const racks = [...this.ui.racks, score];
    const title = ranOut ? OUTCOME_LABEL[score.outcome] : why.replace(/\.$/, "");
    const detail = ranOut
      ? `${score.points} points.`
      : `${why} ${best} ${best === 1 ? "ball" : "balls"} down in your best suit: ${score.points} points.`;
    this.set({
      racks,
      mode: "done",
      result: { ...score, title, detail },
      hint:
        racks.length >= RACKS_PER_MATCH
          ? `Match over: ${racks.reduce((s, r) => s + r.points, 0)} points.`
          : `Rack ${racks.length} of ${RACKS_PER_MATCH}: ${score.points} points.`,
    });
    this.save();
  }
}

export { VARIANT_LABEL };
