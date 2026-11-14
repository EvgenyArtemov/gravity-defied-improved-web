# Step 08 — Join by link and offline fallback

## Goal
Opening `https://host/?room=CODE` joins the room automatically (after the user taps a button, because browsers need a gesture for things like fullscreen; WebSocket does not need one, but auto-open of the panel is friendlier). Also: when the server is unreachable, the game still runs normally.

## Context
See `00-shared-context.md` section 5 (`join`, `resume`). Step 07 created `LobbyOverlay` and `MultiplayerClient`.

## Read first
- `src/multiplayer/LobbyOverlay.ts`, `src/multiplayer/MultiplayerClient.ts`.
- `src/app.ts` near where `LobbyOverlay` is created.

## Tasks

1. In `src/multiplayer/linkParams.ts`, export `readRoomFromUrl(href: string): string | null`:
   - Parse with `new URL(href)`. Read `room` query param. Uppercase it. Return it only if it matches `/^[A-HJ-NP-Z2-9]{6}$/` (the protocol alphabet). Otherwise `null`.
   - Also export `clearRoomFromUrl()` that calls `history.replaceState(null, '', location.pathname)` only when the param is present (so refresh does not re-join a stale link after a deliberate leave).

2. In `LobbyOverlay`:
   - Add `openWithRoom(code: string): void`. It opens the panel, connects the client, sets the code into the join input, and sends `join` once the socket is `open` (use `client.on('status')`; if already open send immediately).
   - Add `LobbyOverlay.onRoomJoinedOrFailed` behavior: on `joined` clear the URL param with `clearRoomFromUrl()`. On `error room_not_found` / `room_full` show the message clearly ("This room no longer exists" / "Room is full").

3. In `src/app.ts`, after creating the overlay:
   ```ts
   const linkRoom = readRoomFromUrl(window.location.href)
   if (linkRoom !== null) lobby.openWithRoom(linkRoom)
   ```
   Do not auto-open the game menu or start the race; the panel is the only change.

4. Resume after refresh: `MultiplayerClient` keeps the token in `sessionStorage`. On page load, if `sessionStorage` has `gd-mp`, the client should try to `resume` automatically (call `connect()` at startup in that case, not for the normal flow). Implement in `MultiplayerClient`: a static `loadSavedRoom()` and in `app.ts` do `if (savedRoomExists) lobby.openWithRoom(...)`-style reconnect, OR simpler: `lobby.resumeIfSaved()` which calls `client.connect()` and the client sends `resume` on open. Choose the simpler one, and document the choice in a comment in `LobbyOverlay.ts`.

5. Offline fallback:
   - `MultiplayerClient` status `unavailable` (after 2 failed connects) → the entry button label changes to "Multiplayer (offline)" and the panel says "Multiplayer server is not reachable. Single player works as usual."
   - Opening the page with no server at all must not throw in the console beyond one `WebSocket` connection error line. No unhandled promise rejections.

6. On GitHub Pages (static build without server) the same behavior applies: the button shows "offline". Do not add a build flag.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- With server running: open `http://localhost:3000/?room=<CODE>` (code created in another window) → the panel opens, status "Joining…", then "Friend joined" (or "Waiting for a friend" if the host is alone). The URL no longer contains `?room=` after joining.
- Invalid code `?room=zzz` → nothing happens, no error.
- Expired/unknown code `?room=AAAAAA` → panel shows "This room no longer exists".
- Refresh during a room → after reload, the client reconnects and resumes the same room (status returns to the room view).
- With server stopped: the game plays normally, button shows "offline".

## Verify
```bash
npm run build && npm run lint
```
Then manual steps above.

## Commit
`git add src/multiplayer src/app.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): join rooms from link, resume on refresh, offline fallback"`
