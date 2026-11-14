# Step 05 — Wire the room manager to WebSockets

## Goal
Replace the echo handler from step 02 with: validated messages → `RoomManager` → effects → real sends. Add heartbeat and rate limiting.

## Context
See `00-shared-context.md` sections 4, 5 (limits, grace). `server/protocol.mjs` (step 03) validates input; `server/rooms.mjs` (step 04) holds the logic.

## Read first
- `server/index.mjs` (from step 02), `server/protocol.mjs`, `server/rooms.mjs`.
- Public methods of `RoomManager`: `create`, `join`, `resume`, `ping`, `setTrack`, `start`, `tick`, `snap`, `finish`, `rematch`, `leave`, `disconnect`, `connect`.

## Tasks

1. Create `server/hub.mjs` that owns the bridge:
   - `export function createHub({ rooms = new RoomManager(), log = console.log } = {})` returns `{ attach(ws), tickNow() }`.
   - Each socket gets an id: `crypto.randomUUID()`. Store `connections: Map<id, ws>`.
   - `attach(ws)`:
     - Assign `ws.connId`, add to the map, call `rooms.connect(id)`.
     - Per-socket rate limiter: a counter per 1-second window. If count > `MAX_MESSAGES_PER_SECOND` (from protocol.mjs), send `error rate_limited`, and count the number of overflow events. If overflow continues for 3 seconds (3 consecutive windows with overflow), `ws.close(1008, 'rate limited')`.
     - `ws.on('message', (data, isBinary) => …)`: if `isBinary` → reply `bad_message`. Else `parseFrame(data)`. If invalid → reply `error` with its code/message. If valid → call the matching `RoomManager` method with `(connId, msg)` (for `create`, `join`, `resume`, `ping`, `setTrack`, `start`, `snap`, `finish`, `rematch`, `leave`). Process returned effects with `apply(effects)`.
     - `ws.on('close', ...)`: `apply(rooms.disconnect(connId))`, remove from map.
     - `ws.on('error', ...)`: just log.
     - Heartbeat: `ws.isAlive = true`, on `pong` set true. A `setInterval` every 20 s pings all sockets; any socket still `isAlive === false` is terminated.
   - `apply(effects)`:
     - `send` → `connections.get(connId)?.send(JSON.stringify(msg))` (check `readyState === 1`).
     - `sendToPeer` → same but the caller already passes the peer's connId inside the effect. (The effect has `connId` = the peer's id; use it directly.)
     - `sendRoom` → the room manager returns effects with `code`; the hub must resolve both seats. Add a `RoomManager` method `seatConnIds(code)` returning an array of connIds for connected seats, and expand `sendRoom` into multiple `send` calls here.
     - `close` → `connections.get(connId)?.close(1000, 'room closed')`.
   - A timer every 1000 ms calls `rooms.tick(Date.now())` and `apply(...)`.
   - Note: `snap` must not reach `apply` through the normal path if it fails validation; that is already handled by the rate limiter and validator.

2. Update `server/rooms.mjs`:
   - Add `seatConnIds(code)` as described above.
   - Ensure every effect type from step 04 is handled by the hub (`send`, `sendToPeer`, `sendRoom`, `close`).

3. Update `server/index.mjs`:
   - Replace the echo with `const hub = createHub()` and `wss.on('connection', (ws) => hub.attach(ws))`.
   - Keep `/healthz` and static serving unchanged.
   - Add `setInterval(() => hub.tickNow(), 1000).unref()`.

4. Tests: `server/hub.test.mjs`. Use a fake WebSocket object (an `EventEmitter` with `send`, `close`, `readyState = 1`, `ping`) and `hub.attach(fake)`. Test:
   - `create` returns a `created` message via `send`.
   - Two fake sockets: create + join → both receive correct messages.
   - Sending 41 messages in one second → 41st gets `rate_limited`.
   - Binary message → `bad_message`.
   - Frame > 4096 bytes → `bad_message`.

## Acceptance criteria
- `npm run test:server` passes (protocol, rooms, hub tests).
- Manual check with two clients (using the `ws` package from a node -e script or a small script in `server/` — do NOT commit ad-hoc scripts):
  1. Client A sends `{"t":"create"}` → gets `created` with a 6-char room.
  2. Client B sends `{"t":"join","room":"<code>"}` → gets `joined`; A gets `peer` `joined`.
  3. A sends `{"t":"snap", ...}` with 18 numbers while state is still `lobby` → B receives nothing.
- `npm run build && npm run lint` pass.

## Verify
```bash
npm run test:server && npm run build && npm run lint
```

## Commit
`git add server docs/multiplayer/PROGRESS.md && git commit -m "feat(server): wire room manager to websockets with limits and heartbeat"`
(Make sure no stray ad-hoc script is staged.)
