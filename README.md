# Golf Cart Racing

A 3D golf cart racer for the browser: 32 courses in eight cups, ten carts (electric and gas), power-ups, jumps, and golfers who really should have looked up.

Static site in `public/`, no build step. three.js r170 is vendored. High scores live in Cloudflare D1 behind one Pages Function.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer | ← → or A D | Slide on the strip |
| Gas | Space, ↑ or W | Gas |
| Brake | Shift, ↓ or S | Brake |
| Use boost | E | Round button |
| Tip the nose in the air | ↑ ↓ | |
| Pause | Esc or P | Top right |

A gamepad works too. Finish in the top three to open the next course; finish a cup to win its cart.

## Where things are

- `public/js/courses.js`: the eight cups, 32 course outlines and nine scenery themes
- `public/js/carts.js`: cart stats and power-ups
- `public/js/track.js`, `sim.js`, `golfers.js`: terrain, physics, rivals and ragdolls, with no rendering, so Node can race them
- `public/js/land.js`, `scenery.js`, `cartmodel.js`, `people.js`: everything you see
- `public/js/main.js`: screens, input, camera, HUD
- `functions/api/scores.js`: the score table. It works out each score itself from place, time, air and golfers
- `schema.sql`: the database

## Checks

`npm test` builds all 32 courses, races each three times with an autopilot, and tests the score service (Node 22 or later). After changing a course, run `node tools/make-course-lengths.mjs` first: the server uses course lengths for par.

Add `?debug` to the address to unlock everything on that visit, or `?course=12` to start at a course you have opened.

## Putting it on Cloudflare Pages

1. Create a D1 database named `golfcartracing-scores` and run `schema.sql` on it.
2. Create a Pages project connected to this repository: production branch `main`, framework preset None, build command empty, output directory `public`.
3. In the project's settings, bind the database as `DB`, then redeploy.

Without the binding the game still plays; the score table just says it is not reachable.
