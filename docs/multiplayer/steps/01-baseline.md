# Step 01 — Branch and baseline

## Goal
Start from a clean, verified baseline on a dedicated branch.

## Context
See `00-shared-context.md`. Note the untracked file `src/EnvironmentRenderer.ts`: it belongs to the user. Do not touch, delete, or stage it.

## Tasks
1. Check the working tree: `git status --short`. Expected: only `?? src/EnvironmentRenderer.ts` (and possibly `docs/multiplayer/`, created by the planner). If other modified files exist, STOP and report them.
2. Create and switch to a branch: `git checkout -b feat/multiplayer`.
3. Confirm Node version: `node -v` must be 24.x (see `.nvmrc`). If not, use `nvm use` or report.
4. Install deps: `npm ci`.
5. Run the baseline checks:
   - `npm run build`
   - `npm run lint`
   If lint fails on existing code, do NOT fix unrelated code. Record the existing error count in the commit body and continue. If build fails, STOP and report.
6. Commit the planning docs only:
   - `git add docs/multiplayer`
   - `git commit -m "docs: add multiplayer implementation plan"`

## Acceptance criteria
- Branch `feat/multiplayer` exists and is checked out.
- `npm run build` succeeds.
- `docs/multiplayer/` is committed; `src/EnvironmentRenderer.ts` is still untracked and unchanged.

## Verify
```bash
git branch --show-current
git status --short
npm run build
```
Expected: branch `feat/multiplayer`; status shows only `?? src/EnvironmentRenderer.ts`; build exits 0.

## Commit
Already done in task 6. Then tick step 01 in `PROGRESS.md` and commit it: `git add docs/multiplayer/PROGRESS.md && git commit -m "docs: tick step 01"`.
