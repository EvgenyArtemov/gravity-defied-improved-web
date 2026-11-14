# Step 15 — Disconnects and edge cases

## Goal
Handle the real-world failures: the opponent's tab closes, Wi-Fi drops, the host leaves, the server restarts, a room expires. The game must never hang and the UI must always say what is happening.

## Context
See `00-shared-context.md` section 5 (grace 20 s, room state machine, `closed` message, `resume`). Server logic is in `server/rooms.mjs` (step 04), the client reconnect in `MultiplayerClient` (step 06).

## Read first
- `server/rooms.mjs`: `disconnect`, `resume`, `freeSeat`, `tick`.
- `src/multiplayer/MultiplayerClient.ts`: reconnect logic.
- `src/multiplayer/RaceSession.ts`, `LobbyOverlay.ts`.

## Cases to implement and verify

| # | Scenario | Expected behavior |
|---|---|---|
| A | Guest closes tab in lobby | Host sees "Friend disconnected, waiting…" (peer `waiting`). After 20 s, host sees "Friend left", room is `waiting`, host can invite again. |
| B | Guest's Wi-Fi drops for 5 s during race, comes back | Guest client auto-resumes (`resume` with token). Race continues. Opponent's ghost freezes briefly then resumes. No duplicate seat. |
| C | Guest closes tab during race, never returns | After 20 s: host gets `peer left`, state goes to `waiting` (or `results` if host had finished — then host sees results with guest `null`). Host can continue alone. |
| D | Host closes tab | Guest sees "Host left. Room closed." after grace. Guest returns to create/join view. Room is deleted (`closed host_left`). |
| E | Host reconnects within grace | Room kept; guest sees "Host reconnecting…" then back to normal. |
| F | Server restarts while players are in a room | Clients reconnect and `resume`. If the server lost the room (restart = memory is empty), `resume` returns `room_not_found` → client clears token; UI says "Room was lost (server restarted). Create a new room." Race state is not restored. |
| G | Room idle for 2 h | Server closes it; clients get `closed reason=expired` and show a notice. |
| H | Guest tries to join a full room | `room_full` error shown. |
| I | Player leaves on purpose (Leave room) | `leave` sent; the other side gets `peer left`. |

## Tasks

1. Server (`server/rooms.mjs`): verify every row of the table is implemented. Fix gaps. Add unit tests in `server/rooms.test.mjs` for rows A, C, D, G (the ones not already tested).
2. Client `MultiplayerClient`: handle `closed` (clear saved token, emit to UI), `error room_not_found` on `resume` (clear token).
3. `RaceSession` / `LobbyOverlay`: map `peer` states to messages:
   - `joined` → "Friend connected".
   - `waiting` → "Friend connection lost, waiting up to 20 s…".
   - `left` → "Friend left the room".
   And the host/guest "Host reconnecting" equivalent for role `guest`.
4. Ghost freeze: when no snap arrived for > 500 ms, the ghost is hidden (not frozen in place forever). Implement in `ghostRender`/`app.ts`: if `ghostBuffer.latestGt` is older than `micro.gameTimeMs - 500` (or use wall-clock of last received snap), skip drawing.
5. Local race on disconnect: the local player keeps racing normally. Their snaps are dropped by the server if the peer is gone (no harm).
6. Server restart test (F): stop the server, restart it, check the client message.

## Acceptance criteria
- `npm run test:server` passes with the new tests.
- Each row A–I behaves as in the table. Record the pass/fail result of each row in the commit message body. Do not edit this step file.
- No uncaught exceptions in the browser console in any scenario.
- Server log shows no crash (no unhandled promise rejections, no `ws` errors without handlers).

## Verify
```bash
npm run test:server && npm run build && npm run lint
```
Plus the manual rows A–I.

## Commit
`git add server src/multiplayer docs/multiplayer/PROGRESS.md && git commit -m "fix(mp): handle disconnects, reconnect grace, server restarts"`
