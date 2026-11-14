# Step 14 — Finish times, results overlay, rematch

## Goal
When a player crosses the finish line, their time is sent. When both are done (or the opponent is gone), both players see a results panel with both times and can start a rematch (host only).

## Context
See `00-shared-context.md` sections 5 (`finish`, `peerFinish`, `results`, `rematch`) and 2 (self-reported results). The finish detection already exists in the game: `outerStep` returns `1`/`2` when the goal is reached, and `openFinishedMenu()` reads `micro.gameTimeMs / 10`.

## Read first
- `src/app.ts`: `startGoalLoop`, `goalLoopStep`, `openFinishedMenu`. Note `micro.gameTimeMs / 10` is hundredths of a second.
- `src/MenuManager.ts`: `setFinishTime` and the "finished" menu (`showMenuScreen(2)`). Do not break the single-player finish menu. In multiplayer, the game's finish menu may still open; the results overlay will sit on top, or you may suppress the finish menu. Choose the simplest: keep the game's finish menu, and show the results overlay as a DOM panel when the user closes it / on the next frame. Document the choice.

## Tasks

1. In `RaceSession` (step 13):
   - Add `reportFinish(ms: number)` called from `app.ts` at the moment the goal is reached (`startGoalLoop` or where `outerStep` gets `var5 === 1 || 2`). Use `Math.round(micro.gameTimeMs / 10)`.
   - Guard: only once per race. Only when `phase === 'racing'`.
   - Action: `client.send({t:'finish', ms})`. Set local `finishedMs = ms`, `onRaceActive(false)` is NOT called yet (keep the ghost visible until results), but snapshot sending stops: call `snapshotSender.setActive(false)`. Implement by a callback `onLocalFinished()`.
   - Also handle the case where the player crashes and restarts: no finish, nothing to do.
2. `RaceSession.handle`:
   - `peerFinish {ms}` → `opponentFinishedMs = ms`, update UI text "Opponent finished: X".
   - `results {host, guest}` → `phase='results'`, `results = {host, guest}`, show results panel.
   - `state {results}` → `phase='results'`.
3. Results UI (`LobbyOverlay` or new `ResultsPanel.ts` in `src/multiplayer/`):
   - Format times as `m:ss.cc` from hundredths (`ms` is hundredths).
   - Show: "You: 1:23.45", "Friend: 1:25.10 / did not finish", "Winner: You / Friend / Tie". Winner is the lower time; `null` loses to any time.
   - Determine "You" vs "Friend" using `client.roomInfo.role` (host or guest) → map `results.host`/`results.guest`.
   - Host sees a "Rematch" button → `client.send({t:'rematch'})`. Guest sees "Waiting for host…".
   - "Leave room" button also present.
4. Rematch: on `state {state:'lobby'}` after results, the panel closes and both players return to the lobby (track stays the same).
5. Results when the opponent leaves during a race: the server ends the race only when both finished or the peer is gone. If the peer is gone and the local player finished, the server sends `results` with `null` for the missing player (already in step 04 design; verify). Show "Friend left".
6. Make sure the game's normal finish menu does not block the results panel from appearing. If the game's finish menu is open, the user must close it to see the results; alternatively, show the results panel above it. Pick one and write it in a comment.

## Acceptance criteria
- `npm run build`, `npm run lint`, `npm run test:server` pass.
- Both players finish: each sees the same two times and the same winner. Time display is correct to hundredths.
- Only the first `finish` is accepted per race (send twice → second ignored, verified by server logs or by check of results).
- One player finishes, the other crashes and gives up / leaves: the finished player sees "Friend did not finish" after the grace period, and nothing hangs.
- Host clicks Rematch → both return to lobby with the same track, and "Start race" works again.
- Single-player finish menu still works as before (no multiplayer UI shown without a room).

## Verify
```bash
npm run build && npm run lint && npm run test:server && npm run test:client
```
Plus the manual checks above.

## Commit
`git add src/multiplayer src/app.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): finish times, results panel and rematch"`
