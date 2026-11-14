# Step 13 — Race state machine and synchronized start

## Goal
Replace the TEMP flags from steps 10 and 12 with a real `RaceSession` that follows the room state (`lobby` → `countdown` → `racing`), starts both players at the same moment using the server clock, and resets the game to the room's track.

## Context
See `00-shared-context.md` sections 5 (`start`, `state` with `startAt`, clock sync) and 3 (`restart`, `micro.gameTimeMs`, `outerStep`). Steps 06 (clock), 09 (`applyTrack`), 10 (`SnapshotSender`), 11 (`GhostBuffer`), 12 (ghost render) must already exist.

## Read first
- `src/app.ts`: `restart(var1)`, `outerStep`, `loop`, the `state` object, `micro.gameTimeMs`, `gameCanvas.scheduleGameTimerTask`.
- `src/MenuManager.ts`: how the game normally starts a race when a track is chosen (to know whether `restart(true)` or `restart(false)` is right).

## Design

`RaceSession` (file `src/multiplayer/RaceSession.ts`) owns:
- `roomState` mirrored from the server `state` messages.
- `startAt` (server ms).
- `phase`: `'idle' | 'countdown' | 'racing' | 'results'`.
- It is driven by `client.on('message')` and by a per-frame `tick(nowMs)` from `app.ts`.

Its outputs (given as callbacks in the constructor, so this file does not import the game):
- `onStartRace(): void` → app.ts resets the physics (restart) so the local bike is at the start.
- `onRaceActive(active: boolean): void` → turns snapshot sending and ghost drawing on/off.
- `onCountdown(text: string | null): void` → shows "3, 2, 1, GO" with `gameCanvas.scheduleGameTimerTask` or the lobby overlay.

### Synchronized start algorithm
1. Server sends `state {state:'countdown', startAt}`. `startAt = serverNow + 3000` at the server.
2. Client: `phase = 'countdown'`. Every frame, `remaining = startAt - client.serverNow()`.
   - If `remaining > 0`: show the number `ceil(remaining/1000)`.
   - When `remaining <= 0`: call `onStartRace()` **exactly once** (guard with a flag), set `phase = 'racing'`, `onRaceActive(true)`.
3. Server sends `state {state:'racing'}` at the same time; the client ignores it if already racing.
4. The local game time starts from 0 at `onStartRace()`. The ghost sample time (`gt`) is the opponent's game time from their own start. Both start at 0 at the same wall-clock moment, so they line up (±latency, handled by the 100 ms buffer in step 11).

## Tasks

1. Create `src/multiplayer/RaceSession.ts` with the class described above.
   - Constructor: `(client: MultiplayerClient, callbacks: { onStartRace, onRaceActive, onCountdown, onTrackChanged?: (league, level) => void })`.
   - `handle(msg: ServerMessage)`: for `state`:
     - `countdown` → `phase='countdown'`, store `startAt`, `startFired=false`, call `onTrackChanged` with the room track, call `onRaceActive(false)`.
     - `racing` → if not already racing and `startAt` passed → same as the start moment (fallback).
     - `lobby` / `waiting` → `phase='idle'`, `onRaceActive(false)`, `onCountdown(null)`.
     - `results` → `phase='results'`, `onRaceActive(false)`.
   - `tick()`: called each animation frame from `app.ts`. Implements the countdown logic above.
2. Start button: in `LobbyOverlay`, the host sees a "Start race" button when the room state is `lobby`. Click → `client.send({t:'start'})`. Guest sees "Waiting for host to start". Button disabled unless both players are present.
3. Hook up in `src/app.ts`:
   - Create `raceSession = new RaceSession(mpClient, {...})`.
   - Call `raceSession.tick()` at the start of `loop(now)`.
   - `onStartRace`: call the same restart logic used for a new race (`restart(false)` or `restart(true)` — pick the one that matches how the game normally begins a race; document the choice). Also `ghostBuffer.clear()` and `micro.gameTimeMs = 0`.
   - `onRaceActive(active)`: `snapshotSender.setActive(active)`; `ghostEnabled = active`.
   - `onCountdown(text)`: show via `gameCanvas.scheduleGameTimerTask(text, 1000)` or a DOM overlay element. Prefer the DOM overlay (`LobbyOverlay.setCountdownText`) to avoid touching the game's timer code.
4. Remove the TEMP flags from steps 10 and 12 (`window.__mpSend` and the temp ghost flag). Grep for `TEMP(step 13)` and remove every occurrence.
5. Track application: before `onStartRace`, call `applyTrack(league, level)` from step 09 with the room's values (guest must end up on the host's track).
6. Stop snapshots when the player's own race ends (`finish`, step 14) or when the room returns to lobby.

## Acceptance criteria
- `npm run build`, `npm run lint`, and tests still pass. `grep -rn "TEMP(step 13)" src` returns nothing.
- Host clicks "Start race": both windows show a countdown 3→2→1 and start at the same time. Measure: compare the moment each bike starts moving in two windows recorded with screen recording (or the console log of `startAt` vs local start time). The difference should be under ~100 ms on localhost; note the measured value.
- Each player controls only their own bike; the other bike appears as a ghost from the first frame of racing.
- Guest is on the same track as the host after start.
- Single player is unchanged (no room → `RaceSession` idle, no countdown, normal game loop).

## Verify
```bash
npm run build && npm run lint && npm run test:client
```
Plus the manual two-window test above.

## Commit
`git add src/multiplayer src/app.ts src/GameCanvas.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): synchronized countdown and race state machine"`
