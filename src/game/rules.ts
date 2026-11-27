// The rulebook: what a finished shot costs and where balls go afterwards.
// Nothing here depends on the physics engine, so the projector version can
// feed it real ball positions from a camera.
import type { Point } from "./course";
import { inWater, inZone, type Hazards, type WaterZone } from "./hazards";
import { stopBall, type Ball } from "./physics";
import { L, POCKETS, R, W } from "./table";

/** What happened while the balls were rolling. */
export interface ShotLog {
  scratch: boolean;
  /** Object balls sunk in an ordinary pocket. */
  potted: number;
  /** Object balls sunk in the sand pocket. They come back. */
  sanded: Ball[];
}

export interface ShotResult {
  potted: number;
  /** Object balls still on the table. */
  left: number;
  sand: number;
  scratch: boolean;
  water: boolean;
  /** Total penalty strokes for this shot. */
  penalty: number;
  /** Player places the cue ball before the next shot. */
  ballInHand: boolean;
  cleared: boolean;
}

export function newShotLog(): ShotLog {
  return { scratch: false, potted: 0, sanded: [] };
}

/** Record a ball dropping into pocket number `pocket`. */
export function logPocket(log: ShotLog, ball: Ball, pocket: number, sandPocket: number): void {
  if (ball.cue) log.scratch = true;
  else if (pocket === sandPocket) log.sanded.push(ball);
  else log.potted++;
}

function onCloth(x: number, y: number): boolean {
  if (x < R + 0.5 || x > W - R - 0.5 || y < R + 0.5 || y > L - R - 0.5) return false;
  return POCKETS.every((p) => Math.hypot(x - p.x, y - p.y) >= p.r + 0.4);
}

function clearOf(balls: readonly Ball[], self: Ball, x: number, y: number, gap: number): boolean {
  return balls.every((o) => o === self || !o.on || Math.hypot(o.x - x, o.y - y) >= 2 * R + gap);
}

/** Can the cue ball be placed at (x, y)? Not touching a ball, not in water, not in a pocket mouth. */
export function cueSpotFree(x: number, y: number, cue: Ball, balls: readonly Ball[], water: readonly WaterZone[]): boolean {
  if (!onCloth(x, y)) return false;
  if (water.some((z) => inZone(z, x, y, 0.4))) return false;
  return clearOf(balls, cue, x, y, 0.2);
}

/** Search outward from `from` in rings for the nearest spot that passes `free`. */
function nearestSpot(from: Point, ringStep: number, rings: number, free: (x: number, y: number) => boolean): Point | null {
  for (let ring = 0; ring < rings; ring++) {
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI) / 6;
      const x = from.x + Math.cos(ang) * ring * ringStep;
      const y = from.y + Math.sin(ang) * ring * ringStep;
      if (free(x, y)) return { x, y };
      if (ring === 0) break;
    }
  }
  return null;
}

/** Put the cue ball back on the table for ball in hand, as near its start spot as is legal. */
export function dropCue(cue: Ball, home: Point, balls: readonly Ball[], water: readonly WaterZone[]): void {
  stopBall(cue);
  const spot = nearestSpot(home, 3, 40, (x, y) => cueSpotFree(x, y, cue, balls, water));
  if (spot) {
    cue.x = spot.x;
    cue.y = spot.y;
  }
  cue.on = true;
}

/** Return a sand-trapped ball to where it was racked, or the nearest open spot. */
export function respot(ball: Ball, home: Point, balls: readonly Ball[]): void {
  stopBall(ball);
  const spot = nearestSpot(home, 2, 60, (x, y) => onCloth(x, y) && clearOf(balls, ball, x, y, 0.05));
  if (spot) {
    ball.x = spot.x;
    ball.y = spot.y;
  }
  ball.on = true;
}

/**
 * Apply the rules once every ball has stopped. Moves respotted balls and,
 * for ball in hand, the cue ball.
 *
 * - Sand pocket: one penalty stroke per ball, ball goes back to its rack spot.
 * - Scratch: one penalty stroke and ball in hand.
 * - Water: one penalty stroke and ball in hand if the cue ball rests in water.
 *   Rolling through is harmless, and there is no water penalty on the shot
 *   that clears the table.
 */
export function resolveShot(
  balls: readonly Ball[],
  cue: Ball,
  log: ShotLog,
  hazards: Hazards,
  cueHome: Point,
  rackHomes: ReadonlyMap<number, Point>,
): ShotResult {
  for (const b of log.sanded) respot(b, rackHomes.get(b.id) ?? cueHome, balls);
  const left = balls.filter((b) => !b.cue && b.on).length;
  const cleared = left === 0;
  const water = !log.scratch && !cleared && inWater(hazards.water, cue.x, cue.y);
  const ballInHand = !cleared && (log.scratch || water);
  if (ballInHand) dropCue(cue, cueHome, balls, hazards.water);
  return {
    potted: log.potted,
    left,
    sand: log.sanded.length,
    scratch: log.scratch,
    water,
    penalty: log.sanded.length + (log.scratch ? 1 : 0) + (water ? 1 : 0),
    ballInHand,
    cleared,
  };
}
