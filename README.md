# RL center

Windows career-management application for Rocket League. It is a new codebase. It does not modify an installed RL Career Hub.

## Run

```bash
npm install
npm test
npm run dev
```

`npm start` builds the Electron window and opens it. Career saves go to the Electron user-data folder named `RL center` (`%APPDATA%/RL center` on Windows).

## Data

`data/seed/rosters.json` is exported from `RL_CENTER_ROSTERS_2026_2027.xlsx`. The four snapshots stay separate. 2027 CRL players are unconfirmed. Team badge paths in the workbook are placeholders and are not official logos.

## Not proven here

Steam, Epic, BakkesMod, RLBot, replays, LAN, and the Windows installer have not been tested on Windows with Rocket League. The setup screen says so.
