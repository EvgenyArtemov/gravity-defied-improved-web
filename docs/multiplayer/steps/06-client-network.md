# Step 06 — Browser network client

## Goal
A `MultiplayerClient` class in the browser that: opens the WebSocket, sends typed messages, emits typed events, reconnects with the saved token, and keeps a server clock offset. No UI yet.

## Context
See `00-shared-context.md` sections 5 (protocol, clock sync) and 6 (rules). Types come from `src/multiplayer/protocol.ts` (step 03).

## Read first
- `src/multiplayer/protocol.ts`
- `src/rms/RecordStore.ts` (to see how `window.localStorage` is used; use `sessionStorage` here, not localStorage)

## Tasks

Create `src/multiplayer/MultiplayerClient.ts`:

```ts
export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed' | 'unavailable'

export class MultiplayerClient {
  constructor(options?: { url?: string })   // default url: computed from location (see below)
  status: ConnectionStatus
  on<K extends keyof Events>(event: K, handler: Events[K]): () => void   // returns unsubscribe
  connect(): void
  send(msg: ClientMessage): void            // ignored (with console.warn) if not open
  serverNow(): number                       // Date.now() + clockOffsetMs
  get roomInfo(): { room: string; role: Role; token: string } | null
  leave(): void                             // sends leave, clears saved token, closes socket
}
```

Events (type `Events`):
- `status` (status: ConnectionStatus)
- `message` (msg: ServerMessage) — every decoded message, raw.
- `error` (code: string, message: string)

Behavior:
1. **URL**: `const proto = location.protocol === 'https:' ? 'wss' : 'ws'; url = `${proto}://${location.host}/ws``. Allow override via options.
2. **Connect**: `new WebSocket(url)`. Status `connecting`, then `open` on `onopen`.
3. **Ping/clock sync**:
   - After open, send 5 pings 300 ms apart, then one every 10 s.
   - Keep the last 8 samples `{rtt, offset}`. On each `pong` (`msg.c`, `msg.s`): `now = Date.now()`, `rtt = now - c`, `offset = s - (c + rtt/2)`. Store the sample. `clockOffsetMs` = offset of the sample with the smallest rtt.
   - Export nothing else. Tests come later if needed.
4. **Token persistence**: when the server sends `created`, `joined`, or `resumed` (for `resumed` the token stays the same), save `sessionStorage.setItem('gd-mp', JSON.stringify({room, token, role}))`. On `closed` or `leave()`, remove the key. The `roomInfo` getter reads from memory (not from storage).
5. **Reconnect**: on `close` (not caused by `leave()` or by server `closed`):
   - If `roomInfo` exists (saved token) → status `reconnecting`, retry with backoff `[500, 1000, 2000, 4000, 8000]` ms, then every 8 s, until 60 s total. On each successful open, send `resume {room, token}`.
   - If no room → status `closed`, retry with the same backoff only if the user asked to connect (keep it simple: no auto retry without a room).
   - If the server answers `error room_not_found` to a `resume` → clear saved token, emit `error`, status `open`.
6. **Unavailable**: if the first connect attempt fails (socket `error` before `open`) 2 times in a row → status `unavailable`, stop retrying. The UI will show "Multiplayer unavailable".
7. **Decoding**: `decode(event.data)` from protocol.ts. If `null` → ignore. If `msg.t === 'pong'`, update clock and do not emit to `message` (still emit is harmless; keep it simple: emit everything).
8. Emit `error` for any server `error` message as well.
9. Handle `closed` message from server: clear saved token, emit `message`, the UI will handle it.

Also create `src/multiplayer/index.ts` re-exporting the client, types and protocol (optional; skip if not useful).

Do NOT import `app.ts` or any game module here. This file must be pure networking.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- A temporary test page is NOT committed. Test by a temporary code path: in `src/main.ts` (DO NOT commit this) or with the browser console after `npm run dev` + `npm run server`:
  - Open `http://localhost:3000/`, in devtools run (temporarily expose `window.mp = new MultiplayerClient()` via a temporary edit, then revert it before committing):
    - `mp.connect()` → status `open`; `mp.send({t:'create'})` → message `created` in the event listener.
  - Stop the server → status `reconnecting`, restart the server → status returns to `open` after reconnect (token-based `resume` only if a room is held).
- After the test, `git diff` shows only the new `src/multiplayer/` files and `PROGRESS.md`. Any temporary edit to `src/main.ts` must be reverted.

## Verify
```bash
npm run build && npm run lint
git status --short
```

## Commit
`git add src/multiplayer/MultiplayerClient.ts src/multiplayer/index.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): add browser multiplayer client with reconnect and clock sync"`
