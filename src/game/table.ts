// Table units: the playing surface is 100 wide by 200 long, a nine-foot table
// at 2 units per inch. x runs across the short side, y down the long side.
export const W = 100;
export const L = 200;
/** Ball radius: 2.25 in diameter at 2 units per inch. */
export const R = 2.25;
/** Width of cushion plus wooden rail around the cloth. */
export const RAIL = 8;

export interface Pocket {
  /** Capture circle used by the physics. */
  x: number;
  y: number;
  r: number;
  /** Where the hole is drawn, and where a sinking ball slides to. */
  artX: number;
  artY: number;
  artR: number;
}

function pocket(x: number, y: number, r: number, artX: number, artY: number, artR: number): Pocket {
  return { x, y, r, artX, artY, artR };
}

/** Four corners, then the two side pockets. Hazards refer to pockets by index. */
export const POCKETS: readonly Pocket[] = [
  pocket(0, 0, 5.6, -0.6, -0.6, 4.7),
  pocket(W, 0, 5.6, W + 0.6, -0.6, 4.7),
  pocket(0, L, 5.6, -0.6, L + 0.6, 4.7),
  pocket(W, L, 5.6, W + 0.6, L + 0.6, 4.7),
  pocket(-1.5, L / 2, 5.2, -2.3, L / 2, 4.3),
  pocket(W + 1.5, L / 2, 5.2, W + 2.3, L / 2, 4.3),
];
