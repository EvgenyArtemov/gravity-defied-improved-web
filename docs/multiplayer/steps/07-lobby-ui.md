# Step 07 — Lobby overlay (DOM UI)

## Goal
A DOM overlay with a "Multiplayer" button. It lets the user create a room (shows the shareable link and a Copy button), shows the room status, and can leave. Joining by pasted code is included; joining by link is step 08.

## Context
See `00-shared-context.md` sections 2 (DOM overlay, not LCD menu), 5 (protocol), and 3 (`TouchControls` must not be disturbed).

## Read first
- `src/TouchControls.ts` — how it creates DOM inside `root` and its CSS approach. Mirror its style (class names, z-index approach). Check the button positions it uses so the new button does not overlap them.
- `src/index.css` — existing styles and the `.app-root` / `.game-canvas` classes.
- `src/multiplayer/MultiplayerClient.ts` and `protocol.ts` (step 06).

## Tasks

1. Create `src/multiplayer/LobbyOverlay.ts`:
   ```ts
   export class LobbyOverlay {
     constructor(root: HTMLElement, client: MultiplayerClient)
     open(): void
     close(): void
     toggleButton(): HTMLButtonElement   // the entry button element to append
   }
   ```
   - Creates a `<button class="mp-entry">Multiplayer</button>`, appended to `root`. Clicking opens the panel.
   - Creates a `<div class="mp-panel" hidden>` with:
     - Title "Multiplayer".
     - Status line `<p class="mp-status">` (e.g. "Not connected", "Connecting…", "Waiting for a friend…", "Friend joined", "Connection unavailable").
     - If no room: buttons "Create room" and an input (`maxlength=6`, uppercase, placeholder "Room code") with "Join" button.
     - If in a room: read-only input with the full link `location.origin + location.pathname + '?room=' + code`, a "Copy link" button (`navigator.clipboard.writeText`, fall back to selecting the input text), the room code in large text, and "Leave room" button.
     - "Close" button.
   - Subscribes to `client.on('status')` and `client.on('message')`:
     - `created` / `joined` / `resumed` → re-render panel.
     - `peer` → update status text. `peer.state === 'joined'` → "Friend joined. Pick a track (host) or wait for host." `left`/`waiting` → "Friend disconnected, waiting…".
     - `error` → show `message` in status.
     - `closed` → "Room closed" and show the create/join view.
   - Calls `client.connect()` lazily the first time the panel opens.
   - "Create room" → `client.connect()` if needed, then `client.send({t:'create'})`. Optional name: skip (no name input).
   - "Join" → `client.send({t:'join', room: code})`.
   - "Leave room" → `client.leave()`, re-render.

2. Create `src/multiplayer/lobby.css` (import from `LobbyOverlay.ts` with `import './lobby.css'`) or append to `src/index.css`. Prefer the separate file. Style requirements:
   - Entry button fixed to top-left with small font, semi-transparent dark background, does not block the canvas taps elsewhere.
   - Panel: centered card, max-width 360px, dark background `rgba(0,0,0,0.85)`, white text, `z-index` above the canvas but below any browser UI. `position: fixed; inset: 0`.
   - Mobile-friendly font sizes (≥16px inputs to avoid iOS zoom).
   - Do not use the global `button` selector.

3. Wire it in `src/app.ts` (small change only):
   - Import `MultiplayerClient` and `LobbyOverlay`.
   - Create `const mpClient = new MultiplayerClient()` and `const lobby = new LobbyOverlay(root, mpClient)`. Do not call `connect()` at startup.
   - `root.append(lobby.toggleButton())` is done inside the constructor — so just construct it.
   - Ensure the overlay's clicks do not reach the game's touch/keyboard handlers: call `event.stopPropagation()` on the overlay's root element `pointerdown`, `touchstart`, and `keydown`. Note: keyboard handlers are likely attached to `window` or `document`; check `GameCanvas`/`TouchControls` and stop propagation of `keydown`/`keyup` while the panel is open. The game must not receive arrow keys while the panel is open. Implement by stopping `keydown`/`keyup` on the panel element (not on window).

4. Keep the single-player path unchanged: the button is the only new visible element.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- `npm run dev` (with `npm run server` running): the "Multiplayer" button appears top-left. Click → panel opens. "Create room" → shows a 6-char code and a link. "Copy link" copies it.
- Opening a second browser window and pasting the code into "Join" → both windows show "Friend joined".
- While the panel is open, pressing arrow keys does not move the bike (check by watching the bike or the console — do not rely only on the code).
- With the server stopped, the panel shows "Connection unavailable" or "Reconnecting…" and the game still plays normally.
- Touch controls still visible and working (the new button does not cover them on a phone-sized viewport in devtools device mode).

## Verify
```bash
npm run build && npm run lint
```
Manual: see the acceptance list above.

## Commit
`git add src/multiplayer src/app.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): add lobby overlay with create/join/copy link"`
