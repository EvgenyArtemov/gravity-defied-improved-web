# Step 03 — Protocol contract (server validator + client types)

## Goal
Define every message from `00-shared-context.md` section 5 in two places: a server validator (`server/protocol.mjs`) and client TypeScript types (`src/multiplayer/protocol.ts`). No networking yet.

## Context
See `00-shared-context.md` section 5 (messages, limits, room codes, tokens). Message names and fields must match that section exactly.

## Read first
- `00-shared-context.md` section 5.
- `src/cpp.ts` (small helper style reference).

## Tasks

### A. Server: `server/protocol.mjs`
Export:
- `MAX_FRAME_BYTES = 4096`
- `MAX_MESSAGES_PER_SECOND = 40`
- `ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'`
- `ROOM_CODE_LENGTH = 6`
- `NAME_MAX = 16`
- `isValidRoomCode(s)` → boolean: string, length 6, all chars in alphabet.
- `validateClientMessage(obj)` → returns `{ ok: true, msg }` or `{ ok: false, code: 'bad_message', message }`.
  - `obj` must be a non-null object with string `t`.
  - Per type, check required fields and types exactly as in the table:
    - `create`: optional `name` (string, ≤16 chars).
    - `join`: `room` valid room code.
    - `resume`: `room` valid code, `token` string of 32 hex chars.
    - `ping`: `c` finite number.
    - `setTrack`: `league` integer 0–9, `level` integer 0–99.
    - `start`, `rematch`, `leave`: no fields required.
    - `snap`: `gt` finite number ≥ 0; `crashed` 0 or 1; `p` array of exactly 18 finite numbers, each an integer with absolute value ≤ 2^31.
    - `finish`: `ms` integer 0–10^8.
    - Any other `t` → `{ ok:false, code:'bad_message', message:'unknown type' }`.
  - Strip unknown extra fields: return a new object with only the known fields.
- `parseFrame(raw)` → takes the raw WebSocket data (Buffer or string). If its byte length > `MAX_FRAME_BYTES` → `{ok:false, code:'bad_message', message:'frame too large'}`. Otherwise `JSON.parse` in try/catch, then `validateClientMessage`.

Export a function `serverMessage(type, fields)` that returns `JSON.stringify({ t: type, ...fields })`. This is the only place where server JSON is built.

### B. Client: `src/multiplayer/protocol.ts`
- Export `type RoomCode = string`, `type Role = 'host' | 'guest'`, `type RoomState = 'waiting' | 'lobby' | 'countdown' | 'racing' | 'results'` (note: `waiting` is server-side 1-player state; `lobby` = 2 players. Keep both; they match the server table).
- Export discriminated unions:
  - `ClientMessage` (union of all client → server messages, fields exactly as the table).
  - `ServerMessage` (union of all server → client messages).
- Export the constants `ROOM_CODE_LENGTH = 6`, `ROOM_CODE_ALPHABET`, `MAX_FRAME_BYTES = 4096` (duplicated on purpose, keep in sync with server).
- Export `encode(msg: ClientMessage): string` = `JSON.stringify(msg)`.
- Export `decode(raw: string): ServerMessage | null`: `JSON.parse` in try/catch, check that `t` is a string; return `null` for invalid. (No full validation on the client; the server is trusted.)

Keep the TypeScript strict: no `any`.

### C. Tests: `server/protocol.test.mjs`
Use `node:test` and `node:assert/strict`. Cover at least:
- valid `create` with and without `name`;
- `join` with a bad code (`'abc'`, `'ABCDE0'` containing `0`) → rejected;
- `snap` with 17 numbers → rejected; with 18 valid → accepted;
- `snap` with a float `1.5` in `p` → rejected;
- unknown `t` → rejected;
- frame larger than 4096 bytes → rejected before parse;
- extra fields are stripped (`{t:'start', evil:1}` → `{t:'start'}`).

## Acceptance criteria
- `npm run test:server` passes (from step 02 script).
- `npm run build` and `npm run lint` pass. The TS file `src/multiplayer/protocol.ts` compiles under `tsconfig.app.json` (the `src` include). If `tsc -b` complains that `src/multiplayer` is not in scope, check `tsconfig.app.json` `include`; it should already cover `src`.
- No file outside `server/`, `src/multiplayer/`, and `docs/multiplayer/PROGRESS.md` changed.

## Verify
```bash
npm run test:server && npm run build && npm run lint
```

## Commit
`git add server/protocol.mjs server/protocol.test.mjs src/multiplayer/protocol.ts docs/multiplayer/PROGRESS.md && git commit -m "feat(mp): add wire protocol validation and client types"`
