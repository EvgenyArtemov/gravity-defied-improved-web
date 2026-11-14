# Step 09 — Track selection sync

## Goal
The host chooses the track (league + level) from the game's own menu, and the guest is put on the same track. The room state carries `league` and `level` (see `setTrack` and `state` messages).

## Context
See `00-shared-context.md` sections 3 (menu/track facts) and 5 (`setTrack`, `state`). The game's track selection lives in `MenuManager` (`getCurrentLevel()`, `getCurrentTrack()`, `settingStringLevel`, `settingsStringTrack`). The server already stores `league` and `level` per room (step 04).

## Read first
- `src/MenuManager.ts`: look at `getCurrentLevel`, `getCurrentTrack`, the fields `settingStringLevel` and `settingsStringTrack` and how they are created/updated (search for `settingStringLevel`, `settingsStringTrack`, `setCurrentOption`, `getCurrentOptionPos`). Also find where the game starts the chosen track (`menuManager.consumeRestartRequested()` and `levelLoader`/`gamePhysics` use in `app.ts`).
- `src/LevelLoader.ts`: `getName(league, level)`, `load…` functions for a given league/level. Check how a track is loaded (search `loadLevel`, `setLevel`, `selectTrack`).
- `src/GamePhysics.ts`: `setMotoLeague`, `curentMotoLeague`.

Before coding, write a 5-line summary in your head of "how does the game switch to track (league L, level V)". If you cannot find one function that does this, look for the code path used when the user presses OK on a track in the menu, and mirror it. Do not invent a new loading path.

## Tasks

1. Add to `src/app.ts` (or a new `src/multiplayer/trackSync.ts` that receives the needed callbacks — preferred, to keep `app.ts` small) a function `applyTrack(league: number, level: number)` that:
   - Sets the menu's current league/level to the given values using the same mechanism the menu uses.
   - Does NOT start the race. (Race start is step 13.)
   - Is a no-op if the values are already selected.

2. Host side:
   - In `LobbyOverlay` (or a new small piece of UI), when the local player is the host and the room is in `lobby`/`waiting`, show a "Track: <name>" label and a "Use current track" button. Clicking it sends `{t:'setTrack', league, level}` with the values from `menuManager.getCurrentLevel()`/`getCurrentTrack()` at that moment, plus the name from `levelLoader.getName(...)`.
   - Also: whenever the host changes the track in the game menu while the panel is open, the label should update (simple approach: refresh the label when the panel opens; a live refresh is optional).
   - Pass `menuManager`/`levelLoader` into the overlay via a small interface, e.g. `getCurrentTrack(): { league, level, name }`. Create this interface in `src/multiplayer/trackSync.ts` so the overlay does not import game classes directly.

3. Guest side:
   - When a `state` message arrives with `league` and `level`, call `applyTrack(league, level)`.
   - Show the track name in the lobby panel ("Track: …").
   - While the room is in `lobby`, the guest cannot change the track: the in-game track selection menu should be effectively locked. Simplest acceptable implementation: while `roomInfo` exists and role is `guest`, the Multiplayer panel shows the track and the game's track menu may still be used locally, BUT the room's track wins at start (step 13 calls `applyTrack` again before starting). Document this in a code comment at the start call site. (Locking the game menu is out of scope for this step.)

4. Persistence: none. Track sync is state in the server room only.

## Acceptance criteria
- `npm run build` and `npm run lint` pass.
- Host picks track "league 2, level 5" (or any available) in the game menu, opens the Multiplayer panel, clicks "Use current track". The guest's panel shows the same track name within 1 second.
- Guest gets `applyTrack` called: verified by temporarily logging the values (remove the log before commit) and by checking that the guest's menu track selection now matches the host's track.
- Host changing track again and sending again updates the guest.
- Server receives `setTrack` only from the host (guest attempt → `error not_host`; check by temporarily hacking the guest client in devtools, not committed).

## Verify
```bash
npm run build && npm run lint
```
Manual: as described above.

## Commit
`git add src/multiplayer src/app.ts src/MenuManager.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): sync track selection from host to guest"`
(Only add `src/MenuManager.ts` if you had to change it. Prefer not to.)
