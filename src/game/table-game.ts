// What every game on the table shares: balls, the cue ball, aiming, the
// camera, and the loop that runs the physics until the balls stop. Each game
// (Golf, Rocket Run-Out) extends this with its own rack and rulebook.
//
// Two kinds of state live here. Fast-changing values (ball positions, aim
// angle, pull-back, camera) are plain mutable fields read every frame by the
// 3D scene. Everything the React interface shows is in `ui`, an immutable
// snapshot replaced on change, for useSyncExternalStore.
import type { WaterZone } from "./hazards";
import { atRest, makeBall, PHYS, powerToSpeed, step, strike, type Ball } from "./physics";
import { cueSpotFree } from "./rules";
import { L, POCKETS, R, W } from "./table";

/** `choose` means the game is waiting on a decision shown as buttons. */
export type Mode = "aim" | "rolling" | "place" | "choose" | "done";

export interface BaseUi {
  mode: Mode;
  hint: string;
  /** Tip offset on the cue ball face, as fractions of the radius. */
  tip: { a: number; b: number };
  overhead: boolean;
}

/** How a ball is painted. Indexed by ball id; number 0 is the cue ball. */
export interface BallLook {
  number: number;
  color: string;
  stripe: boolean;
}

/** A ball sliding down into a pocket. View-only. */
export interface Sink {
  x: number;
  y: number;
  px: number;
  py: number;
  t: number;
}

const CUE_COLOR = "#f6f3ea";
/** Standard colours for balls 1 to 8. Balls 9 to 15 are the same colours as stripes. */
const NUMBER_COLORS = ["#f0bf2c", "#2c68c9", "#d5402d", "#6a3d9c", "#e8792b", "#2a8a57", "#8a2f2f", "#16181a"];

export function ballLook(number: number): BallLook {
  if (number === 0) return { number, color: CUE_COLOR, stripe: false };
  return { number, color: NUMBER_COLORS[(number - 1) % 8], stripe: number > 8 };
}

/** Tip can reach half the ball radius from centre. */
const TIP_LIMIT = 0.5;

export abstract class TableGame<U extends BaseUi = BaseUi> {
  balls: Ball[] = [];
  cue: Ball = makeBall(0, 0, 0);
  looks: BallLook[] = [ballLook(0)];
  sinks = new Map<number, Sink>();
  /** Shot line, radians in table coordinates. The camera looks along it. */
  theta = 0;
  /** Power bar pull-back, 0 to 1. */
  pull = 0;
  cam = { phi: 0.42, dist: 95 };
  /** Bumped whenever a rack is set up, so the scene knows to reset. */
  layout = 0;

  abstract ui: U;

  /** Ball in hand: the cue ball may not be placed past this y. L means anywhere. */
  protected placeMaxY = L;
  /** Multiplies cue ball speed. A break shot is hit harder than anything else. */
  protected powerScale = 1;
  protected aimHint = "Drag to walk around and aim. Pull the power bar down to shoot.";

  private listeners = new Set<() => void>();
  private acc = 0;
  private savedCam: { phi: number; dist: number } | null = null;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getUi = (): U => this.ui;

  protected set(patch: Partial<U>): void {
    this.ui = { ...this.ui, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  /** Water the cue ball may not be placed in. Only Golf has any. */
  protected placeWater(): readonly WaterZone[] {
    return [];
  }

  /** Called by the physics for each ball that drops. */
  protected abstract pocketed(ball: Ball, pocket: number): void;
  /** Called right after the cue ball is struck. Must leave `mode` as "rolling". */
  protected abstract struck(): void;
  /** Called once every ball has stopped. Applies the rules and picks the next mode. */
  protected abstract settle(): void;

  /** Put a fresh set of balls on the table. */
  protected resetTable(balls: Ball[], looks: BallLook[], theta: number): void {
    this.balls = balls;
    this.cue = balls[0];
    this.looks = looks;
    this.theta = theta;
    this.sinks.clear();
    this.acc = 0;
    this.pull = 0;
    this.layout++;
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
    this.set({ tip: { a, b } } as Partial<U>);
  }

  shoot(power: number): void {
    if (this.ui.mode !== "aim") return;
    const { a, b } = this.ui.tip;
    strike(this.cue, Math.cos(this.theta), Math.sin(this.theta), powerToSpeed(power) * this.powerScale, a, b);
    this.acc = 0;
    this.pull = 0;
    this.struck();
  }

  /** Ball in hand: try to move the cue ball to (x, y). Illegal spots are ignored. */
  moveCue(x: number, y: number): void {
    if (this.ui.mode !== "place") return;
    const nx = Math.max(R + 0.6, Math.min(W - R - 0.6, x));
    const ny = Math.max(R + 0.6, Math.min(Math.min(L - R - 0.6, this.placeMaxY), y));
    if (cueSpotFree(nx, ny, this.cue, this.balls, this.placeWater())) {
      this.cue.x = nx;
      this.cue.y = ny;
    }
  }

  confirmPlacement(): void {
    if (this.ui.mode === "place") this.set({ mode: "aim", hint: this.aimHint } as Partial<U>);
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
    this.set({ overhead } as Partial<U>);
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
    if (!atRest(this.balls)) return;
    this.acc = 0;
    this.settle();
    // A respotted or dropped ball is back on the cloth: cut its sinking animation short.
    for (const b of this.balls) if (b.on) this.sinks.delete(b.id);
  }

  private onPocket = (ball: Ball, pocket: number): void => {
    const p = POCKETS[pocket];
    this.sinks.set(ball.id, { x: ball.x, y: ball.y, px: p.artX, py: p.artY, t: 0 });
    this.pocketed(ball, pocket);
  };
}
