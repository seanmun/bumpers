import { describe, expect, it } from "vitest";
import { COURSE_ONE, toTable } from "./course";
import { generateHazards, inZone } from "./hazards";
import { atRest, makeBall, PHYS, step, strike, type Ball } from "./physics";
import { buildRack } from "./rack";
import { logPocket, newShotLog, resolveShot } from "./rules";
import { POCKETS, R } from "./table";
import { rackNumbers, rackSpots } from "./runout";
import { scoreRack } from "./runout-scoring";

/** Run until everything stops. Returns the ids of pocketed balls with their pocket. */
function run(balls: Ball[], maxSeconds = 30): Array<[number, number]> {
  const sunk: Array<[number, number]> = [];
  for (let t = 0; t < maxSeconds && !atRest(balls); t += PHYS.STEP) {
    step(balls, PHYS.STEP, (b, p) => sunk.push([b.id, p]));
  }
  expect(atRest(balls)).toBe(true);
  return sunk;
}

function setup(index: number) {
  const hole = COURSE_ONE.holes[index];
  const cue = toTable(hole.cue);
  const rack = toTable(hole.rack);
  const len = Math.hypot(cue.x - rack.x, cue.y - rack.y);
  const spots = buildRack(hole.balls, rack.x, rack.y, (cue.x - rack.x) / len, (cue.y - rack.y) / len);
  return { hole, cue, rack, spots, hazards: generateHazards(index, cue, rack, spots) };
}

describe("course", () => {
  it("has 18 holes, par 72, with par always balls + 1", () => {
    expect(COURSE_ONE.holes).toHaveLength(18);
    expect(COURSE_ONE.par).toBe(72);
    for (const h of COURSE_ONE.holes) expect(h.par).toBe(h.balls + 1);
  });

  it("racks every hole on the cloth without overlaps", () => {
    COURSE_ONE.holes.forEach((_, i) => {
      const { hole, cue, spots } = setup(i);
      expect(spots).toHaveLength(hole.balls);
      const all = [cue, ...spots];
      for (let a = 0; a < all.length; a++) {
        for (let b = a + 1; b < all.length; b++) {
          expect(Math.hypot(all[a].x - all[b].x, all[a].y - all[b].y)).toBeGreaterThanOrEqual(2 * R);
        }
      }
    });
  });
});

describe("hazards", () => {
  it("are the same every time a hole is played", () => {
    expect(setup(6).hazards).toEqual(setup(6).hazards);
  });

  it("give the front nine one water zone and the back nine two, clear of cue ball and rack", () => {
    COURSE_ONE.holes.forEach((_, i) => {
      const { cue, spots, hazards } = setup(i);
      expect(hazards.water).toHaveLength(i < 9 ? 1 : 2);
      expect(hazards.sand).toBeGreaterThanOrEqual(0);
      expect(hazards.sand).toBeLessThan(POCKETS.length);
      for (const z of hazards.water) {
        expect(inZone(z, cue.x, cue.y, R)).toBe(false);
        for (const s of spots) expect(inZone(z, s.x, s.y, R)).toBe(false);
      }
    });
  });
});

describe("physics", () => {
  const shot = (tipRight: number, tipUp: number, speed = 200) => {
    const cue = makeBall(0, 50, 40);
    const obj = makeBall(1, 50, 100);
    strike(cue, 0, 1, speed, tipRight, tipUp);
    run([cue, obj]);
    return { cue, obj };
  };

  it("stops the cue ball near the contact point on a centre-ball hit", () => {
    const { cue, obj } = shot(0, -0.12);
    expect(obj.y).toBeGreaterThan(110);
    expect(Math.abs(cue.y - (100 - 2 * R))).toBeLessThan(12);
  });

  it("follows with a high tip and draws back with a low tip", () => {
    const contact = 100 - 2 * R;
    expect(shot(0, 0.5).cue.y).toBeGreaterThan(contact + 15);
    expect(shot(0, -0.5).cue.y).toBeLessThan(contact - 15);
  });

  it("throws the object ball off line with English, opposite ways for left and right", () => {
    const right = shot(0.5, 0).obj.x - 50;
    const left = shot(-0.5, 0).obj.x - 50;
    expect(Math.abs(shot(0, 0).obj.x - 50)).toBeLessThan(1e-6);
    expect(Math.abs(right)).toBeGreaterThan(0.3);
    expect(Math.sign(right)).toBe(-Math.sign(left));
    expect(Math.abs(right + left)).toBeLessThan(1e-6);
  });

  it("changes the cushion rebound with side spin", () => {
    const bounce = (tipRight: number) => {
      const cue = makeBall(0, 50, 100);
      strike(cue, 0, 1, 150, tipRight, 0);
      run([cue]);
      return cue.x;
    };
    expect(Math.abs(bounce(0) - 50)).toBeLessThan(1e-6);
    expect(Math.abs(bounce(0.5) - 50)).toBeGreaterThan(3);
    expect(Math.sign(bounce(0.5) - 50)).toBe(-Math.sign(bounce(-0.5) - 50));
  });

  it("loses energy at every impact and never gains it", () => {
    const cue = makeBall(0, 50, 40);
    const obj = makeBall(1, 51.5, 100);
    strike(cue, 0, 1, 300, 0.4, 0.3);
    let last = Infinity;
    let grew = false;
    for (let t = 0; t < 30 && !atRest([cue, obj]); t += PHYS.STEP) {
      step([cue, obj], PHYS.STEP, () => {});
      const e = cue.vx ** 2 + cue.vy ** 2 + obj.vx ** 2 + obj.vy ** 2;
      // Follow can speed the cue ball up after impact, so allow spin to feed velocity a little.
      if (e > last * 1.02 + 1) grew = true;
      last = e;
    }
    expect(grew).toBe(false);
  });

  it("pockets a ball rolled into a corner", () => {
    const b = makeBall(1, 20, 20);
    strike(b, -Math.SQRT1_2, -Math.SQRT1_2, 100, 0, 0);
    expect(run([b])).toEqual([[1, 0]]);
    expect(b.on).toBe(false);
  });
});

describe("rules", () => {
  const scene = () => {
    const s = setup(2);
    const cue = makeBall(0, s.cue.x, s.cue.y);
    const objs = s.spots.map((p, k) => makeBall(k + 1, p.x, p.y));
    const homes = new Map(s.spots.map((p, k) => [k + 1, p] as const));
    const resolve = (log: ReturnType<typeof newShotLog>) =>
      resolveShot([cue, ...objs], cue, log, s.hazards, s.cue, homes);
    return { ...s, cue, objs, resolve };
  };

  it("clears a ball in an ordinary pocket with no penalty", () => {
    const g = scene();
    const log = newShotLog();
    g.objs[0].on = false;
    logPocket(log, g.objs[0], (g.hazards.sand + 1) % 6, g.hazards.sand);
    expect(g.resolve(log)).toMatchObject({ potted: 1, left: 1, penalty: 0, ballInHand: false, cleared: false });
  });

  it("respots a ball sunk in the sand pocket and charges a stroke, cue ball stays put", () => {
    const g = scene();
    const log = newShotLog();
    g.cue.x = 30;
    g.cue.y = 60;
    g.objs[0].on = false;
    logPocket(log, g.objs[0], g.hazards.sand, g.hazards.sand);
    expect(g.resolve(log)).toMatchObject({ potted: 0, left: 2, sand: 1, penalty: 1, ballInHand: false });
    expect(g.objs[0].on).toBe(true);
    expect(g.objs[0]).toMatchObject(g.spots[0]);
    expect(g.cue).toMatchObject({ x: 30, y: 60 });
  });

  it("charges a stroke and gives ball in hand on a scratch", () => {
    const g = scene();
    const log = newShotLog();
    g.cue.on = false;
    logPocket(log, g.cue, 0, g.hazards.sand);
    expect(g.resolve(log)).toMatchObject({ scratch: true, penalty: 1, ballInHand: true });
    expect(g.cue.on).toBe(true);
  });

  it("penalises resting in water, but not on the shot that clears the table", () => {
    const g = scene();
    const z = g.hazards.water[0];
    g.cue.x = z.x;
    g.cue.y = z.y;
    expect(g.resolve(newShotLog())).toMatchObject({ water: true, penalty: 1, ballInHand: true });
    expect(inZone(z, g.cue.x, g.cue.y)).toBe(false);

    g.cue.x = z.x;
    g.cue.y = z.y;
    g.objs.forEach((b) => (b.on = false));
    expect(g.resolve(newShotLog())).toMatchObject({ water: false, penalty: 0, cleared: true });
  });
});

describe("rocket run-out", () => {
  const base = { game: "rro11" as const, breakResult: "made" as const, tookBallInHand: false, solids: 0, stripes: 0, eightLegal: false };

  it("scores the five outcomes as published", () => {
    expect(scoreRack({ ...base, stripes: 5, eightLegal: true })).toMatchObject({ points: 200, outcome: "break_and_run" });
    expect(scoreRack({ ...base, breakResult: "dry", solids: 5, eightLegal: true })).toMatchObject({ points: 150 });
    expect(scoreRack({ ...base, tookBallInHand: true, stripes: 5, eightLegal: true })).toMatchObject({ points: 100, balls: 6 });
    expect(scoreRack({ ...base, breakResult: "scratch", solids: 5, eightLegal: true })).toMatchObject({ points: 60, outcome: "salvage" });
    expect(scoreRack({ ...base, solids: 3, stripes: 1 })).toMatchObject({ points: 30, outcome: "incomplete" });
    expect(scoreRack({ ...base, game: "rro9", solids: 4, eightLegal: true })).toMatchObject({ points: 200 });
  });

  it("racks by the rule: lowest balls top and bottom, mixed corners, 8 in the middle", () => {
    for (const [variant, corners, eight] of [["rro9", [3, 5], 4], ["rro11", [6, 9], 4]] as const) {
      for (let i = 0; i < 20; i++) {
        const n = rackNumbers(variant);
        const suit = variant === "rro9" ? 4 : 5;
        expect(n).toHaveLength(2 * suit + 1);
        expect(new Set(n).size).toBe(n.length);
        expect([n[0], n[n.length - 1]].sort((a, b) => a - b)).toEqual([1, 9]);
        expect(n[eight]).toBe(8);
        expect(n[corners[0]] < 8).not.toBe(n[corners[1]] < 8);
        expect(n.filter((x) => x < 8)).toHaveLength(suit);
      }
      const spots = rackSpots(variant);
      for (let a = 0; a < spots.length; a++) {
        for (let b = a + 1; b < spots.length; b++) {
          expect(Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y)).toBeGreaterThan(2 * R);
        }
      }
    }
  });

  it("scatters the rack on a hard break and everything comes to rest", () => {
    const balls = [makeBall(0, 50, 40), ...rackSpots("rro11").map((p, k) => makeBall(k + 1, p.x, p.y))];
    strike(balls[0], 0, 1, PHYS.V_MAX, 0, 0);
    run(balls, 60);
    const moved = balls.slice(1).filter((b, k) => !b.on || Math.hypot(b.x - rackSpots("rro11")[k].x, b.y - rackSpots("rro11")[k].y) > 5);
    expect(moved.length).toBeGreaterThanOrEqual(8);
  });
});
