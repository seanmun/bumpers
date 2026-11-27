// One round of Pool Golf: owns the balls, the current hole and the score, and
// ties the physics engine to the rulebook.
//
// Two kinds of state live here. Fast-changing values (ball positions, aim
// angle, pull-back, camera) are plain mutable fields read every frame by the
// 3D scene. Everything the React interface shows is in `ui`, an immutable
// snapshot replaced on change, for useSyncExternalStore.
import { COURSE_ONE, toTable, type Course, type Hole, type Point } from "./course";
import { generateHazards, type Hazards } from "./hazards";
import { atRest, makeBall, PHYS, powerToSpeed, step, strike, type Ball } from "./physics";
import { buildRack } from "./rack";
import { cueSpotFree, logPocket, newShotLog, resolveShot, type ShotLog, type ShotResult } from "./rules";
import { resultName } from "./scoring";
import { L, POCKETS, R, W } from "./table";

export type Mode = "aim" | "rolling" | "place" | "done";

export interface HoleResult {
  name: string;
  under: boolean;
  detail: string;
}

export interface Ui {
  hole: number;
  mode: Mode;
  strokes: number;
  scores: (number | null)[];
  hint: string;
  /** Tip offset on the cue ball face, as fractions of the radius. */
  tip: { a: number; b: number };
  overhead: boolean;
  result: HoleResult | null;
}

/** A ball sliding down into a pocket. View-only. */
export interface Sink {
  x: number;
  y: number;
  px: number;
  py: number;
  t: number;
}

const STORAGE_KEY = "pool-golf-v1";
const AIM_HINT = "Drag to walk around and aim. Pull the power bar down to shoot.";
/** Tip can reach half the ball radius from centre. */
const TIP_LIMIT = 0.5;
/** The prototype hole. */
const FIRST_HOLE = 2;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export class Game {
  readonly course: Course = COURSE_ONE;

  balls: Ball[] = [];
  cue: Ball = makeBall(0, 0, 0);
  hazards: Hazards = { water: [], sand: 0 };
  sinks = new Map<number, Sink>();
  /** Shot line, radians in table coordinates. The camera looks along it. */
  theta = 0;
  /** Power bar pull-back, 0 to 1. */
  pull = 0;
  cam = { phi: 0.42, dist: 95 };
  /** Bumped whenever a hole is set up, so the scene knows to repaint. */
  layout = 0;

  ui: Ui;

  private listeners = new Set<() => void>();
  private log: ShotLog = newShotLog();
  private cueHome: Point = { x: 0, y: 0 };
  private rackHomes = new Map<number, Point>();
  private penalties = 0;
  private acc = 0;
  private savedCam: { phi: number; dist: number } | null = null;

  constructor() {
    let hole = FIRST_HOLE;
    let scores: (number | null)[] = this.course.holes.map(() => null);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved && Array.isArray(saved.scores) && saved.scores.length === scores.length) {
        scores = saved.scores.map((v: unknown) => (typeof v === "number" ? v : null));
        if (typeof saved.hole === "number") hole = Math.max(0, Math.min(scores.length - 1, saved.hole | 0));
      }
    } catch {
      // No storage, or a bad save: start fresh.
    }
    this.ui = { hole, mode: "aim", strokes: 0, scores, hint: "", tip: { a: 0, b: 0 }, overhead: false, result: null };
    this.loadHole(hole);
  }

  get hole(): Hole {
    return this.course.holes[this.ui.hole];
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getUi = (): Ui => this.ui;

  private set(patch: Partial<Ui>): void {
    this.ui = { ...this.ui, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ hole: this.ui.hole, scores: this.ui.scores }));
    } catch {
      // Storage is optional.
    }
  }

  /* ---------- holes ---------- */

  loadHole(index: number): void {
    const count = this.course.holes.length;
    const i = ((index % count) + count) % count;
    const hole = this.course.holes[i];
    const cue = toTable(hole.cue);
    const rack = toTable(hole.rack);
    const dx = cue.x - rack.x;
    const dy = cue.y - rack.y;
    const len = Math.hypot(dx, dy) || 1;
    const spots = buildRack(hole.balls, rack.x, rack.y, dx / len, dy / len);

    this.cue = makeBall(0, cue.x, cue.y);
    this.cueHome = cue;
    this.balls = [this.cue];
    this.rackHomes.clear();
    spots.forEach((p, k) => {
      this.balls.push(makeBall(k + 1, p.x, p.y));
      this.rackHomes.set(k + 1, p);
    });
    this.hazards = generateHazards(i, cue, rack, spots);
    this.sinks.clear();
    this.log = newShotLog();
    this.penalties = 0;
    this.acc = 0;
    this.pull = 0;
    this.theta = Math.atan2(-dy, -dx);
    this.layout++;
    this.set({
      hole: i,
      mode: "aim",
      strokes: 0,
      tip: { a: 0, b: 0 },
      result: null,
      hint: `${AIM_HINT} Blue is water, tan pocket is sand.`,
    });
    this.save();
  }

  /* ---------- shot controls ---------- */

  turnAim(radians: number): void {
    this.theta += radians;
  }

  setTip(a: number, b: number): void {
    const m = Math.hypot(a, b);
    if (m > TIP_LIMIT) {
      a *= TIP_LIMIT / m;
      b *= TIP_LIMIT / m;
    }
    this.set({ tip: { a, b } });
  }

  shoot(power: number): void {
    if (this.ui.mode !== "aim") return;
    const { a, b } = this.ui.tip;
    strike(this.cue, Math.cos(this.theta), Math.sin(this.theta), powerToSpeed(power), a, b);
    this.log = newShotLog();
    this.acc = 0;
    this.pull = 0;
    const strokes = this.ui.strokes + 1;
    this.set({ mode: "rolling", strokes, hint: strokes === 1 ? "Break." : "Rolling." });
  }

  /** Ball in hand: try to move the cue ball to (x, y). Illegal spots are ignored. */
  moveCue(x: number, y: number): void {
    if (this.ui.mode !== "place") return;
    const nx = Math.max(R + 0.6, Math.min(W - R - 0.6, x));
    const ny = Math.max(R + 0.6, Math.min(L - R - 0.6, y));
    if (cueSpotFree(nx, ny, this.cue, this.balls, this.hazards.water)) {
      this.cue.x = nx;
      this.cue.y = ny;
    }
  }

  confirmPlacement(): void {
    if (this.ui.mode === "place") this.set({ mode: "aim", hint: AIM_HINT });
  }

  toggleOverhead(): void {
    const overhead = !this.ui.overhead;
    if (overhead) {
      this.savedCam = { ...this.cam };
      this.cam.phi = 1.45;
      this.cam.dist = 300;
    } else if (this.savedCam) {
      this.cam = this.savedCam;
      this.savedCam = null;
    }
    this.set({ overhead });
  }

  /* ---------- simulation ---------- */

  /** Advance the game by dt seconds of real time. Call once per frame. */
  tick(dt: number): void {
    if (this.ui.mode !== "rolling") return;
    this.acc += dt;
    while (this.acc >= PHYS.STEP) {
      step(this.balls, PHYS.STEP, this.onPocket);
      this.acc -= PHYS.STEP;
    }
    if (atRest(this.balls)) this.settle();
  }

  private onPocket = (ball: Ball, pocket: number): void => {
    const p = POCKETS[pocket];
    this.sinks.set(ball.id, { x: ball.x, y: ball.y, px: p.artX, py: p.artY, t: 0 });
    logPocket(this.log, ball, pocket, this.hazards.sand);
  };

  private settle(): void {
    const res = resolveShot(this.balls, this.cue, this.log, this.hazards, this.cueHome, this.rackHomes);
    // A respotted or dropped ball is back on the cloth: cut its sinking animation short.
    for (const b of this.balls) if (b.on) this.sinks.delete(b.id);
    this.acc = 0;
    this.penalties += res.penalty;
    const strokes = this.ui.strokes + res.penalty;
    const tip = { a: 0, b: 0 };
    if (res.cleared) {
      this.finish(strokes);
      return;
    }
    const summary = describeShot(res);
    if (res.ballInHand) {
      this.set({ mode: "place", strokes, tip, hint: `${summary}Drag the cue ball where you want it.` });
    } else {
      this.set({ mode: "aim", strokes, tip, hint: summary || AIM_HINT });
    }
  }

  private finish(strokes: number): void {
    const par = this.hole.par;
    const scores = this.ui.scores.slice();
    scores[this.ui.hole] = strokes;
    const pen = this.penalties ? `, including ${plural(this.penalties, "penalty stroke")}` : "";
    this.set({
      mode: "done",
      strokes,
      scores,
      tip: { a: 0, b: 0 },
      hint: `Hole ${this.hole.number} cleared.`,
      result: {
        name: resultName(strokes, par),
        under: strokes < par,
        detail: `${plural(strokes, "stroke")} on a par ${par}${pen}.`,
      },
    });
    this.save();
  }
}

function describeShot(res: ShotResult): string {
  const down = res.potted ? `${res.potted} down, ${res.left} to go. ` : "";
  if (!res.penalty) return down;
  const why: string[] = [];
  if (res.sand) why.push("Sand trap. Ball goes back to its spot.");
  if (res.scratch) why.push("Scratch.");
  if (res.water) why.push("Water.");
  const cost = res.penalty === 1 ? "One stroke penalty." : `${res.penalty} penalty strokes.`;
  return `${down}${why.join(" ")} ${cost} `;
}
