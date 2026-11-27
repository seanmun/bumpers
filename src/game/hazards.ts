// Hazards are rules painted on the felt, not physics changes, so the digital
// game and the projector version can share one rulebook.
import type { Point } from "./course";
import { L, POCKETS, R, W } from "./table";

/** A water zone: an ellipse on the cloth, in table units. */
export interface WaterZone {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
}

export interface Hazards {
  water: WaterZone[];
  /** Index into POCKETS of the sand pocket. */
  sand: number;
}

/** Small seeded random number generator (mulberry32). */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Is (x, y) inside the zone grown by pad on every side? */
export function inZone(z: WaterZone, x: number, y: number, pad = 0): boolean {
  const c = Math.cos(z.rot);
  const s = Math.sin(z.rot);
  const dx = x - z.x;
  const dy = y - z.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const a = z.rx + pad;
  const b = z.ry + pad;
  return (lx * lx) / (a * a) + (ly * ly) / (b * b) < 1;
}

export function inWater(water: readonly WaterZone[], x: number, y: number): boolean {
  return water.some((z) => inZone(z, x, y));
}

/**
 * Hazards for one hole. Seeded by hole number, so a hole keeps the same
 * layout every time it is played. Holes 1 to 9 get one water zone, holes 10
 * to 18 get two. Every hole gets one sand pocket.
 *
 * Guardrails: water never sits near the cue ball start, never touches a
 * racked ball, keeps clear of every pocket mouth, and zones do not overlap.
 *
 * cue, rackCenter and rack are in table units.
 */
export function generateHazards(holeIndex: number, cue: Point, rackCenter: Point, rack: readonly Point[]): Hazards {
  const rand = rng(9173 * (holeIndex + 1));
  const sand = Math.floor(rand() * POCKETS.length);
  const water: WaterZone[] = [];
  const want = holeIndex >= 9 ? 2 : 1;
  for (let tries = 0; tries < 500 && water.length < want; tries++) {
    const z: WaterZone = { rx: 8 + rand() * 5, ry: 6 + rand() * 4, rot: rand() * Math.PI, x: 0, y: 0 };
    if (tries < 300 && water.length === 0) {
      // First zone: beside the line from cue ball to rack.
      const t = 0.3 + rand() * 0.55;
      const off = (rand() < 0.5 ? -1 : 1) * (9 + rand() * 18);
      const dx = rackCenter.x - cue.x;
      const dy = rackCenter.y - cue.y;
      const len = Math.hypot(dx, dy) || 1;
      z.x = cue.x + dx * t - (dy / len) * off;
      z.y = cue.y + dy * t + (dx / len) * off;
    } else if (tries < 300) {
      // Second zone: somewhere around the rack.
      const ang = rand() * Math.PI * 2;
      const dist = 16 + rand() * 34;
      z.x = rackCenter.x + Math.cos(ang) * dist;
      z.y = rackCenter.y + Math.sin(ang) * dist;
    } else {
      z.x = 14 + rand() * 72;
      z.y = 16 + rand() * 168;
    }
    const big = Math.max(z.rx, z.ry);
    if (z.x < big + 3 || z.x > W - big - 3 || z.y < big + 3 || z.y > L - big - 3) continue;
    if (inZone(z, cue.x, cue.y, R + 6)) continue;
    if (rack.some((b) => inZone(z, b.x, b.y, R + 1.5))) continue;
    if (POCKETS.some((p) => Math.hypot(z.x - p.x, z.y - p.y) < big + 10)) continue;
    if (water.some((o) => Math.hypot(z.x - o.x, z.y - o.y) < big + Math.max(o.rx, o.ry) + 4)) continue;
    water.push(z);
  }
  return { water, sand };
}
