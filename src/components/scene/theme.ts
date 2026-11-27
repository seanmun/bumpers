// Colours shared by the 3D scene. Keep in step with the custom properties in globals.css.
export const COLORS = {
  hall: "#0e1714",
  felt: "#1f7a55",
  feltDeep: "#155c3e",
  rail: "#5b3a21",
  body: "#2a1a10",
  floor: "#0a120f",
  chalk: "#86bde0",
  card: "#f0e9d4",
  water: "#2f86c4",
  sand: "#d9bd7c",
  cueBall: "#f6f3ea",
  balls: ["#f0bf2c", "#2c68c9", "#d5402d", "#6a3d9c"],
} as const;

/** Table coordinates to world coordinates: the table is centred on the origin, y is up. */
export const wx = (x: number) => x - 50;
export const wz = (y: number) => y - 100;
