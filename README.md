# Bumpers

Pool games you can play in the browser. Pick a game on the home screen.

- **Golf** (`/golf`): clear the rack in as few shots as you can against a par, around water zones and a sand pocket. 18 holes.
- **Rocket Run-Out** (`/run-out`, 9 balls) and **Rocket Run-Out Pro** (`/run-out-pro`, 11 balls): break, pick solids or stripes, run them out and make the 8 last. A match is 5 racks, up to 200 points each. Format by Rodney "Rocket" Morris; rules at therocketpooltour.com/format.

## Run it

```
npm install
npm run dev        # http://localhost:3000
npm test           # physics, rules, course and hazard tests
npm run typecheck
npm run build      # what Vercel runs
```

## Where things are

- `src/game/` is the games with no React or three.js in it.
  - `physics.ts`: the custom engine. Slide-to-roll cloth friction, follow and draw, side spin off cushions, throw between balls. Tuning constants are in `PHYS` at the top.
  - `rules.ts`: the rulebook. Sand, scratch, water, ball in hand. It takes ball positions and a log of what was pocketed, so the projector version can reuse it.
  - `course.ts`: Course One as data. Par is derived from ball count, so they cannot drift apart.
  - `hazards.ts`: seeded hazard generator. Same hole, same layout, every time.
  - `rack.ts`: pair, triangle and diamond racks.
  - `table-game.ts`: what every game shares: balls, aiming, camera, and the loop that runs the physics.
  - `golf.ts`: one round of Golf.
  - `runout.ts`: one match of Rocket Run-Out. `runout-scoring.ts` is a copy of `scoreRack()` from the Rocket Pool Tour app; keep the two in step.
- `src/components/scene/` is the 3D table in React Three Fiber.
- `src/components/` holds the controls, scorecard and page layout.
- `reference/Pool Golf Mock-up.html` is the original single-page mock-up this was built from.

## Not built yet

Jump and masse shots, multiple golf courses, a course editor, multiplayer, the Capacitor wrapper, and the projector and camera version.
