// Course data. Positions are in blueprint units as drawn: x is 0 to 100 left
// to right, y is 0 to 100 from the top rail to the bottom rail.
import { L, W } from "./table";

export interface Point {
  x: number;
  y: number;
}

export interface Hole {
  number: number;
  /** Always balls + 1. Derived, so the two cannot drift apart. */
  par: number;
  balls: number;
  cue: Point;
  rack: Point;
  note: string;
}

export interface Course {
  name: string;
  holes: Hole[];
  par: number;
}

type HoleRow = [balls: number, cueX: number, cueY: number, rackX: number, rackY: number, note: string];

function course(name: string, rows: HoleRow[]): Course {
  const holes = rows.map(([balls, cx, cy, rx, ry, note], i) => ({
    number: i + 1,
    par: balls + 1,
    balls,
    cue: { x: cx, y: cy },
    rack: { x: rx, y: ry },
    note,
  }));
  return { name, holes, par: holes.reduce((sum, h) => sum + h.par, 0) };
}

/** Blueprint position to table units. */
export function toTable(p: Point): Point {
  return { x: (p.x / 100) * W, y: (p.y / 100) * L };
}

// From Sean's hand-drawn blueprints. Positions are approximate.
export const COURSE_ONE: Course = course("Course One", [
  [3, 50, 65, 45, 22, "Long, rack at far end"],
  [3, 40, 25, 62, 75, "Rack in lower right"],
  [2, 50, 12, 55, 88, "Full table length"],
  [3, 15, 82, 75, 20, "Corner to corner"],
  [3, 25, 83, 35, 55, "Rack near center"],
  [4, 70, 80, 30, 25, "Diamond rack, long"],
  [3, 35, 20, 30, 85, "Down the left side"],
  [2, 30, 50, 78, 50, "Short, rack by side pocket"],
  [4, 55, 15, 55, 90, "Diamond rack, full length"],
  [3, 55, 80, 70, 25, "Rack upper right"],
  [3, 55, 25, 25, 85, "Rack near lower left"],
  [2, 75, 85, 50, 12, "Pair at the top"],
  [4, 75, 10, 45, 75, "Diamond rack"],
  [3, 10, 50, 60, 50, "Across the middle"],
  [2, 55, 55, 10, 25, "Pair near top left rail"],
  [3, 70, 20, 25, 55, "Rack near left side pocket"],
  [4, 45, 25, 50, 70, "Diamond rack"],
  [3, 50, 55, 45, 25, "Short, mid-table"],
]);
