# Step 04 — Room manager (pure logic)

## Goal
Implement the room state machine as a plain JavaScript class with **no sockets in it**. It receives events ("player A joined", "host sent start") and returns a list of "effects" (messages to send, timers to schedule). This makes it testable without network.

## Context
See `00-shared-context.md` section 5 (room state machine, grace, expiry, codes, tokens).

## Read first
- `server/protocol.mjs` (from step 03): `isValidRoomCode`, `ROOM_CODE_ALPHABET`.

## Design

File: `server/rooms.mjs`.

Use dependency injection so tests are deterministic:
```js
export class RoomManager {
  constructor({ now = () => Date.now(), random = crypto.randomInt, graceMs = 20000, idleMs = 2*60*60*1000, countdownMs = 3000 } = {})
}
```
Use `crypto.randomInt` and `crypto.randomBytes` as defaults.

Internal data:
- `rooms: Map<code, Room>`
- `seatByConnection: Map<connId, { code, role }>` (connection id is an opaque string the caller provides)
- `Room = { code, state, league, level, seats: { host: Seat|null, guest: Seat|null }, results: { host: null|ms, guest: null|ms }, lastActivityMs, startAt }`
- `Seat = { connId, token, name, connected: boolean, graceUntilMs: number|null, finished: boolean }`

Effects are plain objects the caller will translate to sends:
- `{ type: 'send', connId, msg }` — `msg` is a server message object (`{t: ..., ...}`), not a string.
- `{ type: 'sendToPeer', connId, msg }` — send to the other seat in the same room.
- `{ type: 'sendRoom', code, msg }` — send to both seats.
- `{ type: 'close', connId }` — the caller should close this socket.

## Public methods (all return an array of effects)

- `connect(connId)` → `[]`. Registers nothing yet (kept for clarity; may return `[]`).
- `create(connId, {name})`:
  - If `connId` already has a seat → `[error bad_state]`.
  - Generate a unique code. Make a room: `state: 'waiting'`, `league: 0`, `level: 0`.
  - Host seat with a new token (32 hex chars).
  - Effects: `send created {room, token, role:'host'}`.
- `join(connId, {room, name})`:
  - Unknown room → `error room_not_found`.
  - Seat already used by `connId` → `error bad_state`.
  - Host seat is missing (room is being closed) or guest seat is filled and connected or in grace → `error room_full`.
  - Otherwise guest seat gets a new token. `state` becomes `'lobby'`.
  - Effects: `send joined {room, token, role:'guest', host:{name}}`, `sendToPeer peer {state:'joined', name}`, `sendRoom state {state:'lobby', league, level}`.
- `resume(connId, {room, token})`:
  - Find seat where `seat.token === token` and room code matches. Not found → `error room_not_found`.
  - Seat must be `connected: false` (in grace). If it is connected to another connection, that is an error (`bad_state`). (Note: the old connection may still be recorded; handle by taking the seat over and removing the old `seatByConnection` entry.)
  - Set `connection` to `connId`, `connected: true`, `graceUntilMs: null`. Update `seatByConnection`.
  - Effects: `send resumed {room, role, state}`, `sendToPeer {state:'joined'}`.
- `ping(connId, {c})` → `send pong {c, s: now()}`. Works with or without a seat.
- `setTrack(connId, {league, level})`: must be host, room `state` in `waiting|lobby`, else error (`not_host` / `bad_state`). Store values. Effects: `sendRoom state {...}`.
- `start(connId)`: must be host; state must be `lobby` (both seats connected). Else error (`bad_state`). Set `state:'countdown'`, `startAt = now() + countdownMs`, clear `finished` flags and `results`. Effects: `sendRoom state {state:'countdown', league, level, startAt}`. Also schedule the transition to racing: the caller calls `tick(nowMs)` regularly; see below.
- `tick(nowMs)` → effects. Called by the caller about once per second and on each event:
  - If a room is in `countdown` and `nowMs >= startAt` → state `racing`, effects `sendRoom state {state:'racing', league, level}`.
  - If a seat is in grace and `nowMs >= graceUntilMs` → free the seat (see `freeSeat`).
  - If a room has no seats filled (both null) → delete it.
  - If `nowMs - lastActivityMs > idleMs` → effects `sendRoom closed {reason:'expired'}` and delete. Also close the seat sockets: `close` effects for connected seats.
  - Return the effects.
- `snap(connId, msg)`: find the room and the peer. Only if state is `racing`. Effects: `sendToPeer snap {...msg}`. Otherwise return `[]` silently (drop). Snaps should not update `lastActivityMs` (snaps happen constantly; use `lastActivityMs` only for other messages).
- `finish(connId, {ms})`: state must be `racing`, else error `bad_state`. Record `results[role] = ms`, `finished = true`. Effects: `sendToPeer peerFinish {ms}`. If both have finished (`results.host !== null && results.guest !== null`), or the peer is not connected, set `state:'results'`, effects `sendRoom results {host, guest}` and `sendRoom state {state:'results'}`.
  Note: when only one player has finished and the other is in grace, keep racing; the grace timeout will end it (see `freeSeat`).
- `rematch(connId)`: must be host, state `results`. Set state `lobby`, clear results and `finished`. Effects `sendRoom state {state:'lobby', league, level}`.
- `leave(connId)` → `freeSeat(connId, 'left')`.
- `disconnect(connId)`: if seat exists: mark `connected:false`, `graceUntilMs = now() + graceMs`. Effects `sendToPeer peer {state:'waiting'}`. Remove from `seatByConnection`. Return `[]`.
  - If the room is `racing` or `countdown` and the disconnected player had not finished, keep state (grace will handle it).

- `freeSeat(connId, reason)` (internal, also used by tick when grace expires):
  - Identify seat and room. Clear the seat.
  - If the freed seat is the **host** → room is closed: effects `sendRoom closed {reason:'host_left'}` (only to the connected peer), `close` for the peer's socket, delete room.
  - If the freed seat is the **guest** → room state becomes `waiting` (if host still there), effects `sendToPeer peer {state:'left'}` and `sendRoom state {state:'waiting', ...}`... (send the `state` message to the host only, using `send`), and if the room was `countdown`/`racing`/`results`, reset to `lobby`-like waiting state: `state:'waiting'`, clear results.
  - Remove `seatByConnection` entry.

Helpers: `roomForConn(connId)` returns `{room, role}` or null; `peerSeat(room, role)`.

## Tests: `server/rooms.test.mjs`
Use an injected fake clock `let t = 0; now = () => t` and a deterministic `random`. Cover:
1. create → host gets a 6-char code and 32-hex token.
2. join unknown code → `room_not_found`.
3. join with guest → state `lobby`; host receives `peer joined`.
4. third player join → `room_full`.
5. setTrack by guest → `not_host`.
6. start by host in `lobby` → countdown; `tick` at `startAt` → racing.
7. `snap` during racing is forwarded to the peer; during lobby is dropped.
8. both `finish` → `results` with both times.
9. host disconnect; `tick` after grace → room deleted, guest gets `closed host_left`.
10. guest disconnect; `resume` within grace with the token → seat restored (`resumed`).
11. guest disconnect; no resume → after grace, room back to `waiting` and host gets `state waiting`.
12. idle room after `idleMs` → closed.
13. empty room is deleted.

## Acceptance criteria
- `npm run test:server` passes with all cases above.
- No `ws` or `http` imports in `server/rooms.mjs`.
- Effects are plain objects, no side effects beyond the manager's own maps.

## Verify
```bash
npm run test:server
```

## Commit
`git add server/rooms.mjs server/rooms.test.mjs docs/multiplayer/PROGRESS.md && git commit -m "feat(server): add room state machine with tests"`
