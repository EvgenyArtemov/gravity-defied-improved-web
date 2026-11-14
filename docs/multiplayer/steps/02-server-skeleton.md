# Step 02 — Server skeleton

## Goal
A single Node process that serves the built game (`dist/`), answers `/healthz`, and accepts WebSocket connections on `/ws` (echo only for now). Vite dev server proxies `/ws` to it.

## Context
See `00-shared-context.md` sections 4 (architecture) and 5 (wire protocol, not used yet).

## Read first
- `package.json`, `vite.config.ts`, `tsconfig.node.json` (to see how node-side config is typed).

## Tasks
1. Add the only new runtime dependency:
   ```bash
   npm install ws
   ```
   Also add `@types/ws` as a dev dependency: `npm install -D @types/ws`. (Server files are `.mjs` JS, so the types are optional but useful for editors. If they cause tsc errors, remove them.)

2. Create `server/index.mjs` with this behavior:
   - Reads `PORT` (default `8787`) and `HOST` (default `127.0.0.1`) from `process.env`.
   - Creates an `http.createServer` handler:
     - `GET /healthz` → `200` with body `ok` (`text/plain`).
     - Other `GET` requests → serve files from `dist/` (resolve with `path.join`, reject any path that escapes `dist/` with `403`). Use `/index.html` for `/`. Set `Content-Type` from a small extension map (`.html`, `.js`, `.css`, `.png`, `.svg`, `.mrg`, `.json`, `.ico`; default `application/octet-stream`). Return `404` if the file is missing. Use `fs.createReadStream` for files.
     - If `dist/` does not exist, respond `503` with `Build the client first: npm run build`.
   - Creates `new WebSocketServer({ server, path: '/ws' })`. For now, on `connection` each message is echoed back with `ws.send(data)`. (Will be replaced in step 05.)
   - Logs one line on start: `listening on http://HOST:PORT`.
   - Handles `SIGINT`/`SIGTERM`: close the server and exit.

3. Create `server/README.md` (short, ≤ 30 lines): how to run locally (`npm run build && npm run server`), env vars, and the `/healthz` endpoint.

4. Add to `package.json` `scripts`:
   - `"server": "node server/index.mjs"`
   - `"test:server": "node --test server/"`
   Do not change existing scripts.

5. Edit `vite.config.ts` to proxy the WebSocket in dev. Inside `server: { ... }` add:
   ```ts
   proxy: {
     '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
   },
   ```
   Keep the existing `port`, `fs` and `base` settings.

## Acceptance criteria
- `npm run build` still passes; `npm run lint` shows no new errors from `server/` (lint config may need `server/**` ignored or allowed — if lint complains about `.mjs` files, make `eslint.config.js` accept them by adding them to the files list, minimal change).
- `npm run server` starts and prints `listening on http://127.0.0.1:8787`.
- `curl -s http://127.0.0.1:8787/healthz` prints `ok`.
- `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8787/` prints `200` (after build).
- `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8787/../package.json` does NOT return 200 with package contents (path traversal blocked; expect `403` or `404`).
- A WebSocket echo works. Quick check with node (Node 24 has no built-in WS client, so use the `ws` package):
  ```bash
  node -e "const WebSocket=require('ws');const w=new WebSocket('ws://127.0.0.1:8787/ws');w.on('open',()=>w.send('hi'));w.on('message',m=>{console.log(String(m));process.exit(0)})"
  ```
  Prints `hi`.

## Verify
```bash
npm run build && npm run lint
(npm run server &) && sleep 1 && curl -s http://127.0.0.1:8787/healthz && pkill -f "server/index.mjs"
```

## Commit
`git add package.json package-lock.json server vite.config.ts eslint.config.js docs/multiplayer/PROGRESS.md && git commit -m "feat(server): add Node static + websocket skeleton"` (ticking PROGRESS.md in the same commit is fine).
