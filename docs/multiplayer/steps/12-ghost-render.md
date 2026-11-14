# Step 12 — Draw the opponent's ghost bike

## Goal
Draw the opponent's bike on the same canvas as the local bike, semi-transparent, with no physics or collisions. It uses the pose from `GhostBuffer.sampleAt(...)` (step 11).

## Context
See `00-shared-context.md` section 3 (bike drawing in `GamePhysics`, `GameCanvas` drawing helpers). The local bike is drawn by the physics object's render method, which reads `this.motoComponents` (render state) and `this.isCrashed`.

## Read first
- `src/GamePhysics.ts`: the render method(s) around lines 1120–1230, especially `renderMotoAsLines` and the main method that calls `renderTrialsBike` when `isRenderMotoWithSprites`. Read them fully.
- `src/GameCanvas.ts`: `setColor`, `drawLine`, `drawWheelArc`, `paint`, any alpha/`globalAlpha` support (search `globalAlpha`, `setAlpha`, `ctx.`). If no alpha helper exists, add one minimal method in `GameCanvas` using the 2D context `globalAlpha` (save/restore around the ghost draw).
- `src/GamePhysics.ts` `renderWheelSpokes`, `renderWheelTires`, `renderMotoFork`, `renderSmth`. Note which ones use `this.motoComponents` directly. Your ghost draw must use the **remote pose** instead, so pass the arrays into the helpers rather than reading `this.motoComponents`.

## Design

Simplest robust approach: a new file `src/multiplayer/ghostRender.ts` with `export function renderGhostBike(canvas: GameCanvas, pose: Pose)`. It draws:
- two wheels (circles or the existing wheel arc helper) at parts `[1]` (front) and `[2]` (rear), radius from the same constant the physics uses (`GamePhysics.const175_1_half[0]`, via a public accessor or constant copied with a comment);
- the frame line between rear and front wheels, and the rider body/arm line from `[0]` (mirror `renderMotoAsLines` but with pose coordinates).
Use a neutral colour (e.g. a light blue or grey) and `globalAlpha = 0.45`.

If `isRenderMotoWithSprites` (sprite mode) is on, the ghost still uses the simple line/circle style. That is intentional; document it in a comment.

Coordinates: pose values are F16; convert to world units with `/ 16384` the same way the code does for `renderTrialsBike` (check the existing call sites: `rear.xF16 / 16384`). Use the same conversions as `renderMotoAsLines` for consistency.

## Tasks

1. Add `src/multiplayer/ghostRender.ts` with `renderGhostBike(canvas, pose)` as described. Keep it under ~80 lines.
2. Hook it up in `src/app.ts` (or in `GameCanvas.paint` if that is where the local bike is painted — choose the place where the local bike is drawn, so the ghost appears on top of the track but under menus):
   - Keep a reference `ghostBuffer` (a `GhostBuffer` instance) and a `ghostEnabled` boolean.
   - Subscribe `mpClient.on('message', msg => { if (msg.t === 'snap') ghostBuffer.push(msg.gt, msg.crashed === 1, msg.p) })`.
   - When drawing: if `ghostEnabled` and `ghostBuffer.sampleAt(micro.gameTimeMs - 100)` is not null → call `renderGhostBike`.
   - `ghostEnabled` is set via TEMP flag for now (set true when the room has 2 players and state is `racing`). Step 13 replaces it.
3. Clear the buffer when a race starts (call `ghostBuffer.clear()` from the temp code path).
4. Skip the ghost entirely while `Micro.isInGameMenu` is true.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- Two windows in the same room, both driving: each window shows the other bike as a semi-transparent line-drawn bike that moves smoothly (no visible teleporting at 15 Hz).
- Ghost stops at the last known pose when the other side stops sending (no crash, no NaN). Check that no `NaN` appears in canvas coordinates (no visible artifacts).
- Local bike rendering is unchanged (compare screenshots from before/after).
- Single-player (no room): no ghost, no performance regression.

## Verify
```bash
npm run build && npm run lint
```
Manual check described above.

## Commit
`git add src/multiplayer src/app.ts src/GameCanvas.ts src/GamePhysics.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): render opponent ghost bike"`
(Only add files you changed. Do NOT add `src/EnvironmentRenderer.ts`.)
