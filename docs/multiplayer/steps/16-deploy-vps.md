# Step 16 — Deploy to a cheap VPS

## Goal
A repeatable deployment to a single small VPS: Node process (systemd), Caddy for HTTPS/WSS and automatic certificates, a one-command deploy script, and docs.

## Context
See `00-shared-context.md` sections 2 (VPS choice) and 4 (architecture: Node on `127.0.0.1:8787`, Caddy in front). The GitHub Pages deploy (`npm run deploy`) keeps working for the static single-player build; it has no server, so the lobby shows "offline" there.

## Read first
- `package.json` scripts, `vite.config.ts` (`base` depends on `GITHUB_PAGES`; for the VPS build `base` must be `/`).
- `server/index.mjs` (env `HOST`, `PORT`).

## Tasks

1. Create `deploy/` folder:
   - `deploy/gravity-defied.service` — systemd unit:
     ```ini
     [Unit]
     Description=Gravity Defied multiplayer server
     After=network-online.target
     Wants=network-online.target

     [Service]
     Type=simple
     User=gravity
     WorkingDirectory=/opt/gravity-defied
     Environment=NODE_ENV=production
     Environment=HOST=127.0.0.1
     Environment=PORT=8787
     ExecStart=/usr/bin/node /opt/gravity-defied/server/index.mjs
     Restart=always
     RestartSec=2
     NoNewPrivileges=true
     ProtectSystem=strict
     ProtectHome=true
     PrivateTmp=true

     [Install]
     WantedBy=multi-user.target
     ```
   - `deploy/Caddyfile` — with placeholders:
     ```
     your-domain.example {
       encode gzip
       reverse_proxy 127.0.0.1:8787
     }
     ```
     Caddy proxies WebSockets automatically; no extra config needed.
   - `deploy/deploy.sh` — run from the developer machine. Requirements: `SSH_HOST` env var (e.g. `deploy@1.2.3.4`). Steps:
     1. `npm ci && npm run build` locally.
     2. `rsync -az --delete dist/ server/ package.json package-lock.json "$SSH_HOST:/opt/gravity-defied/"` (put `dist/` and `server/` under the app dir; exclude `node_modules`).
     3. On the server over SSH: `cd /opt/gravity-defied && npm ci --omit=dev && sudo systemctl restart gravity-defied`.
     4. Print `curl -fsS https://$DOMAIN/healthz` result if `DOMAIN` is set.
     Make the script `set -euo pipefail`. Make it executable.

2. `server/index.mjs`: confirm it serves `dist/` relative to the project root (not the current working directory), so it works from `/opt/gravity-defied`. Use `new URL('../dist/', import.meta.url)` or path relative to the module file. Fix if needed.

3. `package.json`: add a script `"build:server-static": "vite build"` only if needed. Do not change `deploy` (GitHub Pages) behavior.

4. Docs: create `deploy/README.md` (≤ 80 lines) with these exact steps for a fresh VPS (Ubuntu 24.04 LTS recommended, 1 vCPU / 1 GB RAM):
   1. Create the VPS; add your SSH key. Point a DNS `A` record for your domain to its IP.
   2. Firewall: allow only 22, 80, 443 (`ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable`).
   3. Install Node 24 (NodeSource or `nvm`), install Caddy (official apt repo).
   4. Create user `gravity` (no login shell), create `/opt/gravity-defied` owned by `gravity`.
   5. Copy `deploy/gravity-defied.service` to `/etc/systemd/system/`, `systemctl daemon-reload && systemctl enable --now gravity-defied`.
   6. Copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile` with your domain, `systemctl reload caddy`.
   7. From the dev machine: `SSH_HOST=deploy@IP DOMAIN=your-domain.example ./deploy/deploy.sh`.
   8. Check: `https://your-domain.example/healthz` → `ok`. Open the game, create room, check WSS in devtools.
   Also include: how to view logs (`journalctl -u gravity-defied -f`), and a cost note (a 1 vCPU / 1 GB VPS is about 4–6 USD per month; the relay uses very little CPU and about 2 KB/s per active race).
   Include a "Limits" section: ~2 players per room, the server does not validate race results (trusted relay), and expected capacity: several hundred concurrent players on the smallest VPS (verify in step 17).

5. README: add a short "Multiplayer" section to `README.md` (≤ 15 lines): what it is, that it needs `npm run server` locally, and link to `deploy/README.md`. Keep the existing sections unchanged.

6. Make sure `.gitignore` does not exclude `deploy/`.

## Acceptance criteria
- `bash -n deploy/deploy.sh` passes (syntax check).
- Locally: `npm run build && HOST=127.0.0.1 PORT=8787 node server/index.mjs` serves the game from `dist/` when started from a different working directory (e.g. `cd /tmp && node /path/to/server/index.mjs`) — serving works and `/healthz` returns `ok`.
- The deploy docs are complete enough that a person who never did this can follow them.
- No secrets committed (no domain IPs or SSH keys; use placeholders).

## Verify
```bash
bash -n deploy/deploy.sh && npm run build && npm run lint && npm run test:server
cd /tmp && node /Users/diez/Documents/github/gravity-defied-improved-web/server/index.mjs & sleep 1 && curl -s http://127.0.0.1:8787/healthz; kill %1
```

## Commit
`git add deploy server package.json README.md docs/multiplayer/PROGRESS.md && git commit -m "feat(deploy): add VPS deployment with systemd, Caddy and deploy script"`
