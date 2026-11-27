// Pool-specific physics. No rendering and no rules in here: the engine moves
// balls and reports which pocket a ball fell into. What that means (cleared,
// sand, scratch) is decided in rules.ts.
//
// Each ball carries three things:
//   v  = velocity across the cloth
//   s  = velocity of the ball's bottom point due to rolling spin. s = -v is
//        natural roll; anything else means the ball is sliding, and cloth
//        friction acts against v + s. That is what produces draw and follow.
//   wz = side spin (English). Positive is counter-clockwise seen from above.
import { L, POCKETS, R, W } from "./table";

export interface Ball {
  /** 0 is the cue ball, 1..n are object balls. */
  id: number;
  cue: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  sx: number;
  sy: number;
  wz: number;
  /** False once the ball has dropped into a pocket. */
  on: boolean;
}

export const PHYS = {
  /** Fixed timestep, seconds. */
  STEP: 1 / 480,
  /** Sliding friction deceleration on the cloth. */
  SLIDE: 154,
  /** Rolling resistance: constant part and speed-proportional part. */
  ROLL_A: 10,
  ROLL_K: 0.35,
  /** Side spin decay against the cloth. */
  SPIN_DEC: 22,
  /** Restitution: cushion, and ball to ball. */
  E_RAIL: 0.75,
  E_BALL: 0.95,
  /** Friction: ball on cushion, and ball on ball (throw). */
  MU_CUSHION: 0.14,
  MU_BALL: 0.06,
  /** Cue ball speed at full power, and at the lightest tap. */
  V_MAX: 520,
  V_MIN: 25,
} as const;

// A solid sphere has I = 2/5 m R^2, so an impulse j at the surface changes the
// surface speed from spin by 2.5 j, and friction that changes v by j closes a
// sliding gap of 3.5 j (one ball on a fixed surface) or 7 j (two balls).
const SPIN_GAIN = 2.5;

export function makeBall(id: number, x: number, y: number): Ball {
  return { id, cue: id === 0, x, y, vx: 0, vy: 0, sx: 0, sy: 0, wz: 0, on: true };
}

export function stopBall(b: Ball): void {
  b.vx = b.vy = b.sx = b.sy = b.wz = 0;
}

export function isMoving(b: Ball): boolean {
  return b.vx !== 0 || b.vy !== 0 || b.sx !== 0 || b.sy !== 0 || b.wz !== 0;
}

export function atRest(balls: readonly Ball[]): boolean {
  return balls.every((b) => !b.on || !isMoving(b));
}

/** Power bar position (0 to 1) to cue ball speed. */
export function powerToSpeed(power: number): number {
  const p = Math.max(0, Math.min(1, power));
  return PHYS.V_MIN + (PHYS.V_MAX - PHYS.V_MIN) * Math.pow(p, 1.5);
}

/**
 * Strike the cue ball along the unit vector (ux, uy).
 * tipRight and tipUp are the tip offset as fractions of the ball radius:
 * up is follow, down is draw, left and right are English.
 */
export function strike(cue: Ball, ux: number, uy: number, speed: number, tipRight: number, tipUp: number): void {
  cue.vx = ux * speed;
  cue.vy = uy * speed;
  cue.sx = -SPIN_GAIN * tipUp * speed * ux;
  cue.sy = -SPIN_GAIN * tipUp * speed * uy;
  cue.wz = (SPIN_GAIN * tipRight * speed) / R;
}

/** Bounce off a cushion whose inward normal is (nx, ny). Side spin changes the rebound angle. */
function cushion(a: Ball, nx: number, ny: number): void {
  let vn = a.vx * nx + a.vy * ny;
  if (vn >= 0) return;
  const tx = -ny;
  const ty = nx;
  let vt = a.vx * tx + a.vy * ty;
  const slip = vt + a.wz * R;
  let j = Math.min(PHYS.MU_CUSHION * (1 + PHYS.E_RAIL) * -vn, Math.abs(slip) / 3.5);
  if (slip > 0) j = -j;
  vt += j;
  a.wz += (SPIN_GAIN * j) / R;
  vn = -PHYS.E_RAIL * vn;
  a.vx = vn * nx + vt * tx;
  a.vy = vn * ny + vt * ty;
  // Rolling spin into the cushion is mostly lost; along it, it carries on.
  const sn = -0.4 * (a.sx * nx + a.sy * ny);
  const st = a.sx * tx + a.sy * ty;
  a.sx = sn * nx + st * tx;
  a.sy = sn * ny + st * ty;
}

/** Ball-to-ball impact, including throw: friction at the contact point transfers spin. */
function collide(a: Ball, b: Ball): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= 4 * R * R || d2 === 0) return;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const overlap = (2 * R - d) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;

  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (vn <= 0) return;

  // How fast the two surfaces rub past each other at the contact point,
  // measured before the impact: sideways along the cloth (cut angle and
  // English) and vertically (follow and draw).
  const tx = -ny;
  const ty = nx;
  const slipT = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty - R * (a.wz + b.wz);
  const slipZ = (a.sx + b.sx) * nx + (a.sy + b.sy) * ny;

  const imp = ((1 + PHYS.E_BALL) / 2) * vn;
  a.vx -= imp * nx;
  a.vy -= imp * ny;
  b.vx += imp * nx;
  b.vy += imp * ny;

  const slip = Math.hypot(slipT, slipZ);
  if (slip < 1e-9) return;
  const j = Math.min(PHYS.MU_BALL * imp, slip / 7);
  const jt = (-j * slipT) / slip;
  const jz = (-j * slipZ) / slip;
  // Sideways part: throws the object ball off the line of centres and
  // trades side spin between the two balls.
  a.vx += jt * tx;
  a.vy += jt * ty;
  b.vx -= jt * tx;
  b.vy -= jt * ty;
  a.wz -= (SPIN_GAIN * jt) / R;
  b.wz -= (SPIN_GAIN * jt) / R;
  // Vertical part: a rolling cue ball leaves a little opposite roll on the object ball.
  a.sx += SPIN_GAIN * jz * nx;
  a.sy += SPIN_GAIN * jz * ny;
  b.sx += SPIN_GAIN * jz * nx;
  b.sy += SPIN_GAIN * jz * ny;
}

/**
 * Advance every ball by dt. onPocket fires once for each ball that drops,
 * with the index of the pocket in POCKETS.
 */
export function step(balls: Ball[], dt: number, onPocket: (ball: Ball, pocket: number) => void): void {
  for (const a of balls) {
    if (!a.on || !isMoving(a)) continue;
    const ux = a.vx + a.sx;
    const uy = a.vy + a.sy;
    const um = Math.hypot(ux, uy);
    const speed = Math.hypot(a.vx, a.vy);
    if (um > 0.6) {
      // Sliding: friction acts against the contact point until the ball rolls.
      const dv = PHYS.SLIDE * dt;
      if (um <= 3.5 * dv) {
        a.vx -= ux / 3.5;
        a.vy -= uy / 3.5;
        a.sx = -a.vx;
        a.sy = -a.vy;
      } else {
        a.vx -= (dv * ux) / um;
        a.vy -= (dv * uy) / um;
        a.sx -= (SPIN_GAIN * dv * ux) / um;
        a.sy -= (SPIN_GAIN * dv * uy) / um;
      }
    } else if (speed > 0) {
      // Rolling: gentle resistance until the ball stops.
      const next = speed - (PHYS.ROLL_A + PHYS.ROLL_K * speed) * dt;
      if (next < 1.2) {
        a.vx = 0;
        a.vy = 0;
      } else {
        a.vx *= next / speed;
        a.vy *= next / speed;
      }
      a.sx = -a.vx;
      a.sy = -a.vy;
    } else {
      a.sx = 0;
      a.sy = 0;
    }
    if (a.wz !== 0) {
      const still = a.vx === 0 && a.vy === 0 && a.sx === 0 && a.sy === 0;
      const dec = (PHYS.SPIN_DEC * (still ? 10 : 1) * dt) / R;
      a.wz = Math.abs(a.wz) <= dec ? 0 : a.wz - Math.sign(a.wz) * dec;
    }
    a.x += a.vx * dt;
    a.y += a.vy * dt;
  }

  for (let i = 0; i < balls.length; i++) {
    if (!balls[i].on) continue;
    for (let k = i + 1; k < balls.length; k++) {
      if (balls[k].on) collide(balls[i], balls[k]);
    }
  }

  for (const a of balls) {
    if (!a.on || (a.vx === 0 && a.vy === 0)) continue;
    let sunk = false;
    for (let p = 0; p < POCKETS.length; p++) {
      const pk = POCKETS[p];
      if (Math.hypot(a.x - pk.x, a.y - pk.y) < pk.r) {
        a.on = false;
        stopBall(a);
        onPocket(a, p);
        sunk = true;
        break;
      }
    }
    if (sunk) continue;
    if (a.x < R) {
      a.x = R;
      cushion(a, 1, 0);
    } else if (a.x > W - R) {
      a.x = W - R;
      cushion(a, -1, 0);
    }
    if (a.y < R) {
      a.y = R;
      cushion(a, 0, 1);
    } else if (a.y > L - R) {
      a.y = L - R;
      cushion(a, 0, -1);
    }
  }
}
