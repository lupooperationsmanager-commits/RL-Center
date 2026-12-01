# GitHub + Cursor setup, from an empty repo

## 1 — Make the repository

Open GitHub, create a **private** repository called `rl-center`, and do not reuse the old Hub repository if that would risk changing the installed legacy product. The private default is recommended while team artwork, video permission and plugin compatibility are under review. Download `RL_center_CURSOR_READY_FROM_SCRATCH_2026_2027.zip` and extract its CONTENTS to the root of your new repo (so you can see `README.md` at the root, **not** inside another nested folder).

## 2 — Open in Cursor

Open the folder in Cursor and let it index the documentation, logo files and CSVs. The `.cursor/rules/rl-center.mdc` rules plus `AGENTS.md` instruct Cursor to read the 50 steps and use the current uploaded art. Paste the full content of `PASTE_INTO_CURSOR.md` into Cursor Agent. Let Cursor propose stage 1 and run it locally. Review screenshots and differences from the old RL Career Hub UI when you add those screenshots to `reference/old_app_screenshots/`.

## 3 — Put into version control

PowerShell commands from the repo root (after Git installation):

```powershell
git init
git branch -M main
git add .
git commit -m "docs: RL center from-scratch build spec, dated rosters, owner artwork"
git remote add origin https://github.com/YOUR-ACCOUNT/rl-center.git
git push -u origin main
```

Replace `YOUR-ACCOUNT` with your own GitHub username or organization. If you already cloned the empty GitHub repo, do not run `git init` or add a duplicate remote. Create new branches for each completed implementation phase and request review rather than committing unfinished native plugin experiments straight to main.

## 4 — Cursor's first actual code phase

Stage 1 should establish the secure Electron + React + TypeScript workspace, an actual Windows-launchable development app, owner-provided branded splash screen, three-option main menu, and the seven-icon desktop route with the office wallpaper. It should compile, typecheck, have minimum UI navigation tests, and produce real screenshots. A successful visual prototype is **stage 1 only**, not completion of careers, banks or Rocket League connectivity.

## 5 — Load datasets and replace badges when appropriate

Follow `docs/ROSTER_SOURCE_AND_LOGO_STATUS.md` for canonical CSV import, status labels and known future events. Roster workbook tabs are editor views; CSVs are canonical. To add real team logos, copy correctly approved image files into `assets/teams/official/`, update `data/TEAM_LOGOS_MANIFEST.csv` per team, and review the rights/public distribution notice. Never call the provided fallback badges official logos.

## 6 — Validate and commit after each phase

Run `python scripts/validate_handoff.py` before changing seed data, and `tsc -p starter_code/tsconfig.json` to check the contract snippets. Once Cursor builds real app packages, add and run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build`, plus Windows-specific installer and bridge tests. Update `IMPLEMENTATION_PROGRESS.md` with a link to tests, screenshots and blockers for each of the 50 steps.

## 7 — Asset rights and secrets

Do not upload GitHub authentication tokens, user passwords, local config secrets, game replay dumps or userData folders. Third-party logos and media may require appropriate permission before a public app release. Code signing, BakkesMod DLL compatibility and LAN firewall permissions require testing on actual Windows machines.
