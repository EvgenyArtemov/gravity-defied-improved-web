# Step 11 — Remote snapshot buffer and interpolation (pure logic)

## Goal
Turn the incoming stream of `snap` messages (about 15 Hz, with network jitter) into a smooth pose for the opponent at any render time. Pure TypeScript, no canvas. Fully unit-tested.

## Context
See `00-shared-context.md` section 5 (`snap` format). Each snap has `gt` (the opponent's game time in ms), `crashed` (0/1), `p` (18 integers: `[x, y, angle] × 6` in F16). Angles are F16 radians-like units from `MathF16`: check `src/MathF16.ts` for the full-turn constant (search for `atan2F16` and the value that represents 2π) so you can unwrap angles correctly.

## Design

The opponent's game clock and our game clock both start from 0 at the synchronized start (step 13), so `gt` is a usable timeline. We render the opponent at `renderGt = localGameTimeMs - DELAY_MS` where `DELAY_MS = 100`.

## Tasks

1. Create `src/multiplayer/GhostBuffer.ts`:
   ```ts
   export type Pose = { x: number[]; y: number[]; a: number[]; crashed: boolean }   // 6 entries each
   export class GhostBuffer {
     constructor(maxSamples = 64)
     push(gt: number, crashed: boolean, p: number[]): void   // ignores samples with gt <= last gt (out of order/duplicate)
     clear(): void
     sampleAt(renderGt: number): Pose | null   // null if no samples yet
     get latestGt(): number | null
   }
   ```
   - Store samples in a ring buffer (array with `shift()` when over `maxSamples` is acceptable).
   - `sampleAt(t)`:
     - If no samples → `null`.
     - If `t <= first.gt` → first pose.
     - If `t >= last.gt` → last pose (do NOT extrapolate in this step; keep it simple).
     - Otherwise find the pair `a.gt <= t <= b.gt`, linearly interpolate `x`, `y`, with `alpha = (t - a.gt) / (b.gt - a.gt)`.
     - For `a` (angle): unwrap the difference to `[-π, π]` equivalent in F16 units (use the full-turn constant from MathF16), then interpolate and keep it.
     - `crashed` = `a.crashed` (no interpolation of boolean).

2. Create `src/multiplayer/ghostClock.ts`? NOT needed. Keep the clock logic in `RaceSession` (step 13).

3. Tests: `src/multiplayer/GhostBuffer.test.ts`? The project has no test runner for the frontend. Use the **server test runner** instead: write `server/ghostBuffer.test.mjs` that imports from a plain JS copy? That duplicates code. Better: put the test as `src/multiplayer/GhostBuffer.test.ts` and run it with `node --experimental-strip-types --test src/multiplayer/GhostBuffer.test.ts` (Node 24 supports TypeScript stripping; imports must use explicit `.ts` extensions, which the codebase already does). Add script `"test:client": "node --experimental-strip-types --test src/multiplayer/*.test.ts"` — if the flag is not needed on Node 24, drop it.
   Cover:
   - empty → null;
   - one sample → that pose for any t;
   - two samples, t midpoint → average x/y;
   - out-of-order push ignored;
   - angle wrap: from `angle = 0.9*full` to `0.1*full` midpoint is near `0` (wrap), not `0.5*full`;
   - `t` before first and after last → clamped.

## Acceptance criteria
- `npm run test:client` passes (or `npm run test:server` if you put the file there; state which).
- `npm run build` and `npm run lint` pass.
- `GhostBuffer` has no imports from the game (`GamePhysics`, `GameCanvas`, etc.) — it imports only `MathF16` constants if needed.

## Verify
```bash
npm run test:client && npm run build && npm run lint
```

## Commit
`git add src/multiplayer/GhostBuffer.ts src/multiplayer/GhostBuffer.test.ts package.json docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): add ghost snapshot buffer with interpolation"`
