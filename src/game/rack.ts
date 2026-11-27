import type { Point } from "./course";
import { L, R, W } from "./table";

/**
 * Object ball positions for a rack centred on (cx, cy), pointed along the unit
 * vector (ux, uy), which should aim at the cue ball.
 * Two balls make a pair, three a triangle, four a diamond.
 */
export function buildRack(n: number, cx: number, cy: number, ux: number, uy: number): Point[] {
  const d = 2 * R + 0.08;
  const h = d * 0.866;
  const px = -uy;
  const py = ux;
  const out: Point[] = [];
  if (n === 2) {
    out.push({ x: cx + (px * d) / 2, y: cy + (py * d) / 2 });
    out.push({ x: cx - (px * d) / 2, y: cy - (py * d) / 2 });
  } else if (n === 3) {
    out.push({ x: cx + (ux * h * 2) / 3, y: cy + (uy * h * 2) / 3 });
    out.push({ x: cx - (ux * h) / 3 + (px * d) / 2, y: cy - (uy * h) / 3 + (py * d) / 2 });
    out.push({ x: cx - (ux * h) / 3 - (px * d) / 2, y: cy - (uy * h) / 3 - (py * d) / 2 });
  } else {
    out.push({ x: cx + ux * h, y: cy + uy * h });
    out.push({ x: cx + (px * d) / 2, y: cy + (py * d) / 2 });
    out.push({ x: cx - (px * d) / 2, y: cy - (py * d) / 2 });
    out.push({ x: cx - ux * h, y: cy - uy * h });
  }
  // Slide the whole rack back onto the cloth if it pokes into a cushion.
  const m = R + 1.2;
  let sx = 0;
  let sy = 0;
  for (const p of out) {
    sx = Math.max(sx, m - p.x);
    sy = Math.max(sy, m - p.y);
  }
  for (const p of out) {
    if (p.x + sx > W - m) sx = Math.min(sx, W - m - p.x);
    if (p.y + sy > L - m) sy = Math.min(sy, L - m - p.y);
  }
  return out.map((p) => ({ x: p.x + sx, y: p.y + sy }));
}
