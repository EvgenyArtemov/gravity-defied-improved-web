# Multiplayer — Shared Context (read this in EVERY step)

This file is the only long-lived memory between steps. Each step is run in a fresh session, so every fact a step needs is either here or in the step file.

## 1. What we are building

A "room" multiplayer mode for the Gravity Defied web port:

1. A player (the **host**) creates a room and gets a link, e.g. `https://example.com/?room=K7HQ2M`.
2. The host sends the link to a friend (the **guest**). The guest opens it and joins.
3. Both players start the same track at the same moment (synchronized countdown).
4. Each player sees their own bike (normal) and the other player's bike as a semi-transparent **ghost** in real time.
5. Both finish times are shown at the end. The host can start a rematch.
6. A room stays open for a guest while the host is connected. Max 2 players per room.

## 2. Decisions (already made — do not re-decide)

| Topic | Decision | Why |
|---|---|---|
| Sync model | **Ghost relay**: every client runs its own physics locally. Clients send bike pose snapshots; the server only forwards them. | Cheap: no deterministic lockstep needed, low bandwidth, server does no physics. |
| Transport | WebSocket (`ws` npm package) on the same Node process that serves the static `dist/` build | One process, one port, one cheap VPS. |
| Server | Node.js (LTS 24, see `.nvmrc`), plain ESM `.mjs` files in `server/` | Matches the project; no extra build step for the server. |
| Hosting | One VPS (~4–6 USD/month, 1 vCPU / 1 GB RAM is plenty). Caddy in front for HTTPS/WSS. | Cheap, simple. |
| Client UI | DOM overlay (plain HTML/CSS) — NOT the in-game LCD menu system | Much less code, and the LCD menu system is complex. |
| Authority | Server is a **trusted relay**. Results are self-reported. | Fine for a friends game. Cheating is an accepted risk; can be revisited later. |
| Room closure | Room closes when the **host** leaves for good (after the reconnect grace period). Guest leaving frees the slot. | Simple rule. Confirm with user if they want host migration. |
| Single player | Must keep working with no server running. | The GitHub Pages build stays static-only. |

Rejected alternative: **lockstep input relay** (send only key presses, both sides simulate). It needs bit-exact deterministic physics across browsers and very tight timing. Too fragile for this codebase.

## 3. Repo facts (verified from the code)

- Stack: TypeScript + Vite 7, no runtime dependencies yet (`package.json` `dependencies: {}`). Scripts: `npm run dev`, `npm run build` (`tsc -b && vite build`), `npm run lint`, `npm run preview`.
- Entry: `index.html` → `src/main.ts` → `startGravityDefiedApp(root)` in `src/app.ts`.
- `src/app.ts` runs the main loop with `requestAnimationFrame(loop)`:
  - Physics runs in fixed steps of **30 ms** (`outerStep`, inside `while (state.outerAccumulatorMs >= 30)`).
  - `micro.numPhysicsLoops` is 2 (physics ticks per outer step).
  - `goalLoopStep` runs the physics after finishing a track until the "Finished" screen opens (`openFinishedMenu()`).
  - `restart(var1)` resets the race: `gamePhysics.resetSmth(true)`, timers, input.
  - The finish result is read from `micro.gameTimeMs / 10` (hundredths of a second) in `openFinishedMenu()`.
  - `outerStep` returns a status code from `gamePhysics.updatePhysics()`: `0` running, `1`/`2` finished (goal), `3` crashed, `4` reset/start, `5` rider down/finish-restart. Read `outerStep` in `src/app.ts` to confirm before using.
- Input: `gameCanvas.keyPressed(keyCode)` / `keyReleased(keyCode)` (used by keyboard, touch and gamepad). `resetInputState()` clears keys.
- Bike state:
  - `GamePhysics.motoComponents` is the **render state**, an array of 6 `TimerOrMotoPartOrMenuElem` (`src/TimerOrMotoPartOrMenuElem.ts`). Each has `xF16`, `yF16`, `angleF16` (fixed-point integers, F16 = value × 65536; `src/MathF16.ts`).
  - Indexes used by rendering: `[0]` body/rider, `[1]` front wheel, `[2]` rear wheel, `[3]` fork.
  - `gamePhysics.syncRenderStateFromSimulation()` copies simulation → render state. Call it after physics steps (already done in `app.ts`).
  - `gamePhysics.isCrashed` (boolean), `gamePhysics.isTrackFinished` (boolean).
- Bike drawing: `GamePhysics` has render methods around lines 1120–1230 (`renderMotoAsLines`, `renderWheelTires`, `renderMotoFork`, and the main render method that calls `renderTrialsBike` when sprites are used). `GameCanvas` (`src/GameCanvas.ts`) has `setColor`, `drawWheelArc`, `paint(g)` and related drawing helpers.
- Track selection: `menuManager.getCurrentLevel()` and `menuManager.getCurrentTrack()` (`src/MenuManager.ts` ~line 442). Track names come from `levelLoader.getName(league, level)` (`src/LevelLoader.ts`). `league` = `GamePhysics.curentMotoLeague` (set via `setMotoLeague`).
- Settings/records are stored in `localStorage` via `src/rms/RecordStore.ts`. Do not break them.
- Touch UI: `src/TouchControls.ts`, created in `app.ts` with `new TouchControls(root, {...})`. It draws on-screen buttons. Keep new DOM UI away from its controls.
- **Untracked file in the working tree: `src/EnvironmentRenderer.ts`.** It is the user's own unfinished work. NEVER delete, overwrite, or `git add` it. Stage files by explicit path only.
- `HACKING.md` and `README.md` exist. Add multiplayer docs to `README.md` only in step 16.

## 4. Target architecture

```
Browser (Vite SPA, src/)                         VPS (one Node process, server/)
 ├─ app.ts  (game loop, unchanged logic)          ├─ server/index.mjs      HTTP (static dist/ + /healthz) + WS on /ws
 ├─ multiplayer/                                   ├─ server/protocol.mjs   message validation & limits
 │   ├─ protocol.ts     message types             ├─ server/rooms.mjs      room state machine (pure logic)
 │   ├─ MultiplayerClient.ts  WS + reconnect + clock sync
 │   ├─ LobbyOverlay.ts      DOM UI
 │   ├─ RaceSession.ts       race state machine (countdown/racing/results)
 │   ├─ GhostBuffer.ts       remote snapshot buffer + interpolation
 │   └─ ghostRender.ts       draw ghost bike
 └─ Caddy (HTTPS/WSS) ──reverse proxy──▶ 127.0.0.1:8787
```

Ports: Node listens on `HOST=127.0.0.1`, `PORT=8787` in production. In dev, Vite (port 3000) proxies `/ws` to `ws://localhost:8787`.

## 5. Wire protocol (JSON text frames)

Every message is an object with a string field `t` (type). Max frame size **4096 bytes** (except none). Max **40 messages/second per connection** (drop extras; close with code 1008 after 3 seconds of overflow).

### Client → Server

| `t` | Fields | When / rules |
|---|---|---|
| `create` | `name?: string` (≤ 16 chars) | Not in a room. Creates a room. |
| `join` | `room: string` (6 chars) | Not in a room. Fails if the room is missing, full, or closed. |
| `resume` | `room: string`, `token: string` | After a reconnect. Restores the same seat during grace. |
| `ping` | `c: number` (client ms) | Any time. Used for clock sync. |
| `setTrack` | `league: number`, `level: number` | Host only, state `lobby`. |
| `start` | — | Host only, state `lobby`, both players present. |
| `snap` | `gt: number` (game ms), `crashed: 0\|1`, `p: number[18]` | Only in state `racing`. Pose of 6 parts: `[x, y, angle] × 6` in F16 ints. |
| `finish` | `ms: number` (hundredths of a second) | Only in state `racing`. |
| `rematch` | — | Host only, state `results`. |
| `leave` | — | Any time. Leaves the room on purpose. |

### Server → Client

| `t` | Fields | Meaning |
|---|---|---|
| `created` | `room`, `token`, `role: 'host'` | You own the room. |
| `joined` | `room`, `token`, `role: 'guest'`, `host: {name}` | You are in. |
| `resumed` | `room`, `role`, `state` | Seat restored. |
| `peer` | `state: 'joined' \| 'left' \| 'waiting'`, `name?` | Opponent status. `waiting` = grace period started. |
| `state` | `state: 'lobby' \| 'countdown' \| 'racing' \| 'results'`, `league?`, `level?`, `startAt?` | Room state broadcast. `startAt` is server ms (see clock sync). |
| `pong` | `c`, `s` (server ms) | Reply to ping. |
| `snap` | same fields as client `snap` | Relayed to the opponent only. |
| `peerFinish` | `ms` | Opponent finished. |
| `results` | `host: ms\|null`, `guest: ms\|null` | Both finish times when known. |
| `closed` | `reason` | Room is gone (host left, expired). Client returns to the lobby screen. |
| `error` | `code`, `message` | e.g. `room_not_found`, `room_full`, `bad_message`, `not_host`, `bad_state`, `rate_limited`. |

### Room state machine (server)

```
            join                  start (host)           countdown ends
 [waiting] ───────▶ [lobby] ────────────────▶ [countdown] ───────────▶ [racing]
 (1 player)          (2 players)                                         │ both finished
                       ▲                                                  ▼ (or host leaves)
                       └──────────── rematch (host) ──────────────── [results]
```

- `waiting` is 1 player, `lobby` is 2 players. Both are "open" (a guest may join while the room is `waiting`).
- Only the host may `setTrack`, `start`, `rematch`.
- Grace: when a player's socket closes, their seat is kept for **20 s**. If they `resume` in time, nothing else changes. Otherwise the seat is freed (host → room closes; guest → state back to `waiting`).
- Empty room (no seats filled, including grace) is deleted immediately. Also delete any room idle for **2 hours**.
- Room code: 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O/1/I/L). Generated with `crypto.randomInt`. Retry if it already exists.
- Token: 16 random bytes as hex (`crypto.randomBytes`). Stored in `sessionStorage` on the client.

### Clock sync

- Client sends `ping` with `c = Date.now()` every 2 s (first 5 quickly, then every 10 s).
- On `pong`: `rtt = now - c`, `offset = s - (c + rtt / 2)`. Keep the sample with the lowest RTT of the last 8. Use `serverNow() = Date.now() + offset`.
- `startAt` is a server time. A client starts when `serverNow() >= startAt`.

## 6. Coding rules for every step

- TypeScript in `src/` must pass `npm run build` and `npm run lint`. Keep the strict TS style of the existing code.
- Server code is plain ESM JavaScript (`server/*.mjs`), Node built-ins plus `ws` only. Tests use `node:test` and `node:assert` (run with `node --test server/`).
- Comments: sparse. Only where behavior is not obvious.
- Do not change single-player behavior unless the step says so. Multiplayer code must be inert until the user opens the lobby.
- Do not refactor unrelated code. Keep diffs small.
- Commit at the end of each step with the message given in that step. Stage files by explicit path. Never stage `src/EnvironmentRenderer.ts`.
- Update `docs/multiplayer/PROGRESS.md` (tick the step box) as the last action of each step.

## 7. Glossary

- **Host**: player who created the room. **Guest**: the other player.
- **Snapshot / snap**: the bike pose sent ~15 times per second.
- **Ghost**: the opponent's bike, drawn semi-transparent, no collisions.
- **F16**: fixed-point number, value × 65536 (`MathF16.ts`).
- **Grace**: the 20 s window in which a dropped player may reconnect.
