// One round of Pool Golf: the current hole, the hazards and the score.
import { COURSE_ONE, toTable, type Course, type Hole, type Point } from "./course";
import { generateHazards, type Hazards, type WaterZone } from "./hazards";
import { makeBall, type Ball } from "./physics";
import { buildRack } from "./rack";
import { logPocket, newShotLog, resolveShot, type ShotLog, type ShotResult } from "./rules";
import { resultName } from "./scoring";
import { ballLook, TableGame, type BaseUi } from "./table-game";

export interface HoleResult {
  name: string;
  under: boolean;
  detail: string;
}

export interface Ui extends BaseUi {
  hole: number;
  strokes: number;
  scores: (number | null)[];
  result: HoleResult | null;
}

const STORAGE_KEY = "pool-golf-v1";
const AIM_HINT = "Drag to walk around and aim. Pull the power bar down to shoot.";
/** The prototype hole. */
const FIRST_HOLE = 2;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export class GolfGame extends TableGame<Ui> {
  readonly course: Course = COURSE_ONE;
  hazards: Hazards = { water: [], sand: 0 };
  ui: Ui;

  private log: ShotLog = newShotLog();
  private cueHome: Point = { x: 0, y: 0 };
  private rackHomes = new Map<number, Point>();
  private penalties = 0;

  constructor() {
    super();
    this.aimHint = AIM_HINT;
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

  protected placeWater(): readonly WaterZone[] {
    return this.hazards.water;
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

    const balls = [makeBall(0, cue.x, cue.y)];
    this.cueHome = cue;
    this.rackHomes.clear();
    spots.forEach((p, k) => {
      balls.push(makeBall(k + 1, p.x, p.y));
      this.rackHomes.set(k + 1, p);
    });
    this.hazards = generateHazards(i, cue, rack, spots);
    this.log = newShotLog();
    this.penalties = 0;
    this.resetTable(balls, balls.map((b) => ballLook(b.id)), Math.atan2(-dy, -dx));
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

  /* ---------- rules ---------- */

  protected struck(): void {
    this.log = newShotLog();
    const strokes = this.ui.strokes + 1;
    this.set({ mode: "rolling", strokes, hint: strokes === 1 ? "Break." : "Rolling." });
  }

  protected pocketed(ball: Ball, pocket: number): void {
    logPocket(this.log, ball, pocket, this.hazards.sand);
  }

  protected settle(): void {
    const res = resolveShot(this.balls, this.cue, this.log, this.hazards, this.cueHome, this.rackHomes);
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
