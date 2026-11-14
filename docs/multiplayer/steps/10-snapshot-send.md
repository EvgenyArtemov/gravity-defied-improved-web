# Step 10 — Capture and send bike snapshots

## Goal
While a race is active, the local bike's pose is sent to the server about 15 times per second as a `snap` message. Nothing is drawn for the opponent yet.

## Context
See `00-shared-context.md` sections 3 (bike state, physics step 30 ms, `motoComponents` indexes) and 5 (`snap` format: `gt`, `crashed`, `p` = 18 ints). The server relays snaps only in `racing` state.

## Read first
- `src/app.ts`: the `outerStep(nowMs)` function (where `gamePhysics.updatePhysics()` runs and `syncRenderStateFromSimulation()` is called), and `micro.gameTimeMs`.
- `src/GamePhysics.ts`: field `motoComponents` (6 `TimerOrMotoPartOrMenuElem`, with `xF16`, `yF16`, `angleF16`), `isCrashed`, `syncRenderStateFromSimulation()`.
- `src/TimerOrMotoPartOrMenuElem.ts`: confirm the field names.

## Design

Snapshot = for each of the 6 `motoComponents`: `[xF16, yF16, angleF16]` → 18 integers. Confirm that all three are integers in practice; if any is fractional, use `Math.round`. Values are F16 (×65536), so world coordinates up to ±2^31 fit. (If the track is so large that it exceeds this, report it.)

## Tasks

1. Create `src/multiplayer/snapshot.ts`:
   - `export function captureSnapshot(physics: GamePhysics, gameTimeMs: number): { gt: number; crashed: 0 | 1; p: number[] }` — reads `physics.motoComponents` (6 items) and `physics.isCrashed`. Builds `p` in order `[c0.x, c0.y, c0.angle, c1.x, …]`, each `Math.round`ed. `gt` = `Math.max(0, Math.round(gameTimeMs))`.
   - `export type SnapshotDecl = …` only if needed by later steps.

2. Create `src/multiplayer/SnapshotSender.ts`:
   - `class SnapshotSender { constructor(client: MultiplayerClient, intervalMs = 66) ; start(); stop(); onPhysicsStep(physics, gameTimeMs, nowMs) }`.
   - `onPhysicsStep` is called from the game loop after each physics step group. It only sends if `active` and `nowMs - lastSentMs >= intervalMs`. It calls `captureSnapshot` and `client.send({t:'snap', ...snap})`.
   - `start()` sets `active = true`, `stop()` sets false.
   - Do not allocate new arrays on every call beyond the `p` array (keep it simple; GC is fine at 15 Hz).

3. Hook into `src/app.ts`:
   - Create `const snapshotSender = new SnapshotSender(mpClient)`.
   - In `outerStep`, after the `for (let i = micro.numPhysicsLoops ...)` loop and the call to `gamePhysics.syncRenderStateFromSimulation()`, call `snapshotSender.onPhysicsStep(gamePhysics, micro.gameTimeMs, nowMs)`.
   - Also call it from `goalLoopStep` after `gamePhysics.syncRenderStateFromSimulation()` (so the final pose is sent). Only when `isTrackFinished` is not needed here; keep it simple.
   - Do NOT call it from `menuStep` (in-game menus).
   - For now `start()`/`stop()` are controlled by a temporary `window.__mpSend = true` flag. Step 13 replaces it with the real race state. Put this temporary flag in a clearly-commented line and remove it in step 13. Do not commit it as a permanent feature — mark it: `// TEMP(step 13): replaced by race session`.

4. Make sure the snap is sent even when the bike is at rest (don't skip identical poses) — the opponent's interpolation needs a steady timeline.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- With the TEMP flag set and two browser windows in the same room, in the **server** logs or via a temporary `console.log` in the client's `message` handler, the other window receives `snap` messages at about 15 per second while the bike is driving. (Confirm `gt` increases monotonically.)
- No snaps are sent while in the game menu (`Micro.isInGameMenu === true`).
- Snap `p` array length is 18 in every message.
- The game still runs at normal speed (no performance regression: compare the FPS in devtools before and after, roughly equal).

## Verify
```bash
npm run build && npm run lint
```
Manual check described above.

## Commit
`git add src/multiplayer src/app.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): capture and send bike snapshots at 15 Hz (temp flag)"`
