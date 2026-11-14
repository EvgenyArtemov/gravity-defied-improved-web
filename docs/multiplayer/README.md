# Multiplayer implementation plan

Goal: host creates a room, shares a link, a second player joins, both race the same track in sync and see each other as ghosts.

## How to use this plan (with a cheap model, one step at a time)

1. Open `PROGRESS.md` and find the first unchecked step.
2. Start a **new session** (clear context). Give it this prompt:

   > Read `docs/multiplayer/00-shared-context.md` and `docs/multiplayer/steps/NN-name.md`. Do only that step. Follow its acceptance criteria and commit as instructed. Then tick the box in `docs/multiplayer/PROGRESS.md`.

3. When the step's acceptance criteria all pass, end the session. Do not start the next step in the same session.
4. Never skip a step. Each step assumes the previous ones are done and committed.

Rules for the executing model:
- Read the shared context file and the step file fully before editing.
- Do only what the step says. If something is ambiguous, follow the "Decisions" in `00-shared-context.md`. If still blocked, stop and report.
- Run the verify commands listed in the step. Do not mark a step done if they fail.

## Steps

| # | File | Summary |
|---|---|---|
| 01 | `steps/01-baseline.md` | Branch, baseline build/lint, project scripts |
| 02 | `steps/02-server-skeleton.md` | Node server: static `dist/`, `/healthz`, WebSocket endpoint, dev proxy |
| 03 | `steps/03-protocol.md` | Message contract: server validator and client types |
| 04 | `steps/04-room-manager.md` | Room state machine as pure logic, with unit tests |
| 05 | `steps/05-server-ws-handling.md` | Wire the room manager to WebSockets: limits, rate limit, heartbeat |
| 06 | `steps/06-client-network.md` | Browser WebSocket client: reconnect, token, clock sync |
| 07 | `steps/07-lobby-ui.md` | DOM lobby overlay: create room, copy link, status |
| 08 | `steps/08-join-by-link.md` | `?room=` links, wiring into `app.ts`, offline fallback |
| 09 | `steps/09-track-sync.md` | Host picks track, guest is forced onto the same track |
| 10 | `steps/10-snapshot-send.md` | Capture local bike pose and send it while racing |
| 11 | `steps/11-ghost-buffer.md` | Remote snapshot buffer and interpolation (pure logic + tests) |
| 12 | `steps/12-ghost-render.md` | Draw the opponent's bike on the canvas |
| 13 | `steps/13-race-sync.md` | Race state machine, synchronized countdown start |
| 14 | `steps/14-results.md` | Finish times, results overlay, rematch |
| 15 | `steps/15-disconnects.md` | Opponent leaves, reconnect grace, room closed |
| 16 | `steps/16-deploy-vps.md` | Production on a cheap VPS: Caddy, systemd, deploy script, docs |
| 17 | `steps/17-qa.md` | Two-player manual QA and latency test |

Track progress in `PROGRESS.md`.
