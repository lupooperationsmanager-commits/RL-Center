# RL center implementation progress

Updated 1 December 2026, America/Chicago. Status values: `not_started`, `in_progress`, `blocked`, `tested`, `done`.

The original RL Career Hub install was not modified. None of the `cursor/*-778b` branches are merged into `main`.

The first Electron shots stay in `docs/screenshots/milestone-1/`. The squad upgrade shots are in `docs/screenshots/squad-upgrade/`. Both sets were captured from the Electron window on Linux. They are not a Windows install test, and Steam, Epic, BakkesMod, RLBot, and LAN are NOT VERIFIED.

| Step | Status | Note |
| --- | --- | --- |
| Reference study | done | 17 Hub screenshots and `reference/original_rl_career_hub/DESIGN_NOTES.md`. |
| 01 Product identity | in_progress | Window title, `productName`, and user-data folder are `RL center`. App id `com.rlcenter.app` is set on Windows. Side-by-side install against the Hub was not run. |
| 02 Repository workflow | in_progress | Workspaces, lockfile, README, and tests exist. Issue templates are not added. |
| 03 Old-app study | done | Menu, create, desktop, and squad shots were compared with the Hub references below. |
| 04 Supplied artwork | tested | Logo, wallpaper, seven 512×512 icons, and both league marks are the supplied files and are shown with `object-fit: contain`. 125% Windows scaling was not checked. |
| 05 Design system | in_progress | Shared dark/blue panels, cards, and buttons are in `apps/desktop/src/styles.css`. |
| 06 Electron foundation | tested | Context isolation on, node integration off, typed preload. `npm test` and `npm run typecheck` passed. Electron launched on Linux. |
| 07 Windows installer | in_progress | `installer/rl-center.nsi` and `scripts/windows/build-app.ps1` are ready for a Windows machine. Neither has been compiled or run. The script is unsigned and installs under `%LOCALAPPDATA%\RL center`. |
| 08 Setup diagnostics | in_progress | Setup now prints the connection probes. On this Linux session every probe stays not checked or missing, and Play Match stays off. Steam or Epic can be saved. Nothing is marked connected. |
| 09 Welcome | tested | `01-welcome.png` shows the supplied logo and PRESS ANYTHING TO START. The Hub set has no welcome shot (`reference_missing`). |
| 10 Main menu | tested | `02-main-menu.png` matches `reference/original_rl_career_hub/screenshots/01-main-menu.jpg`: three cards, Setup, Exit. Accent is blue. Arrow-key focus is covered by a unit test. |
| 11 Database | in_progress | Schema version 9 adds a car-preset decal column. `result_source` can be `simulated`, `mock_bridge`, or `rocket_league`. A `rocket_league` row is written only when the caller reports a Windows live handshake. Older saves are altered in place. |
| 12 Roster import | in_progress | `data/seed/rosters.json` from the workbook: 20, 14, 24, and 16 rows. 2027 CRL players are empty. |
| 13–15 Identities, logos, browser | not_started | Careers copy the roster they were created with. Placeholder team badges are not shipped. |
| 16 New career | in_progress | Role path, team choice, rating, and save are implemented. Capture created a Road to Champion save for Gentle Mates. The team and form screens were not separately shot. |
| 17 Join | in_progress | List, open, and delete talk to SQLite. Not screenshot-tested. |
| 18 Sign-in | in_progress | Username is the created character. No passcode. Capture opened the desktop directly, so this screen is not in the shot set. |
| 19–20 Permissions | in_progress | CEO cannot be selected. Road to Champion can place only the created player in the lineup and can file a played-match session. A GM and a head coach cannot file a played match. A head coach cannot spend club cash. Road to Champion cannot upload another player's photo or move club cash. |
| 21 Desktop | tested | `docs/screenshots/squad-upgrade/04-career-desktop.png` uses the office wallpaper, 96px icons, 16px labels, and widgets filled from the save. |
| 22 Home | in_progress | Home shows the saved next match and opens a match center. Play Match stays disabled until Windows reports the launcher, a running game, BakkesMod, the installed DLL, a loaded plugin socket, a listening bridge, and plugin authentication. The match session is created by Play Match and is not required before the plugin can authenticate. Simulate Match still writes `result_source = simulated`. The mock bridge writes `result_source = mock_bridge`. `22-match-center.png` and `23-mock-result.png` show the listening bridge with Play Match off. |
| 23 Squad | tested | `05-squad.png`, `06-player-profile.png`, and `10-contract.png` show the 3v3 board, zen's profile, and an active contract. Offer, counter, release, and renew are saved. Imported ratings are RL center estimates. |
| 24–30 News through scouting | in_progress | A signing posts the bonus and the first salary on the contract start date. Later months stay scheduled, a transfer fee is a club expense, and settling again does not pay twice. Each non-staff player has a private playing-time thread. Promising zen the next start still raises morale from 70 to 78 and the management relationship from 60 to 66. That reply is not published as news. `19-news.png` stays on the empty feed. Contract, transfer, training, and objective promises settle once. Rivalries, retirements, and a full social timeline are not built yet. |
| 31–35 Bank and payroll | in_progress | The earlier bank shot credited zen's $50,000 salary and $5,000 signing bonus to the account named after the person controlling the career. That was a real recipient bug. Each person now has an account linked by person id. `08-bank.png` shows zen personal bank at $55,000.00 and Atow. and Vatira at $0.00. Lupo's unlinked account is not shown. A wage posted to the controller is moved onto the contracted person when the save is opened, without a second copy. A coach and a second player are covered by tests. Transfer installments stay a club expense. Day 1 through day 36 still pays once. A wage-budget approval does not create cash. A CEO cash injection does. Prize money is a separate credit. |
| 36–39 Competitions | in_progress | A career creates a simulated regional table and up to eight group fixtures from the saved snapshot. After those matches, the save adds semifinals when four or more teams are ranked, otherwise a final. The format is labeled a customizable career simulation. One simulated win gave Gentle Mates 3 points in `09-standings.png`. Official results are not overwritten. 2027 CRL schools still have no invented players. Real RLCS and CRL bracket documents are not imported. |
| 40 Season rollover | in_progress | When the final is saved, one trophy is written and a $100,000.00 RL center season prize is deposited once if the user's club wins. A championship bonus is paid only then, to the contracted person. `11-champion.png` shows Gentle Mates, season 2, and team cash $2,540,500.00 after the $100,000.00 prize and the $2,500.00 bonus. Rollover archives the table, resets the live table, and keeps contracts, cash, and the saved roster. A second rollover is refused while the new season is in progress. |
| 41–45 Rocket League connection | in_progress | Electron listens on `127.0.0.1:27401`. The plugin authenticates with `rlcenter_connection.json` before any match. Play Match writes a separate `rlcenter_session.json`. A `rocket_league` row requires a witnessed hello, armed match, match-start, and match-result on Windows. A DLL file in a folder cannot authorize that row. Windows CI run 46817331574 compiled the updated plugin and uploaded a 35,740 byte `rlcenter_career` artifact. The Electron job on that run failed because three database tests passed the work but exceeded Vitest's 5 second default on the Windows runner. The suite limit is now 20 seconds. No live Rocket League match has been played. |
| 46–50 LAN and release | not_started | LAN stays `not_verified`. A shared public IP is not treated as a connection. No two-machine test has been run. |

## Squad upgrade, 1 December 2026

Migration version 2. `data/seed/missing_portraits.csv` lists 176 imported names with no permitted local portrait. No headshots were downloaded. Opening cash is still one balanced journal entry.

Click path checked in the Electron capture: welcome, main menu, create, Gentle Mates 2027 Road to Champion save for Lupo, desktop widgets, squad, zen's profile, home, then a general-manager save that signs zen, advances one day, pays the due contract items, simulates a match, and shows the bank, standings, and contract tab. The same save then plays out the simulated bracket, crowns Gentle Mates, deposits the prize, and opens season 2. The Career Editor then saves Northline and Kite, starts that club's career, plays the simulated season, and opens Kite's profile.

The same capture then opens a Gentle Mates general-manager save, searches the free-agent list, signs Sable, and shows the lineup and the bank.

`npm test` passed 28 tests. `npm run typecheck` passed. Windows game integrations remain NOT VERIFIED.

## Screenshot comparison

- Welcome: new screen. Hub reference missing.
- Main menu versus `01-main-menu.jpg`: same three-card row and lower-left Setup/Exit. Titles and the selected outline use RL center blue instead of the Hub red. The card art is the supplied logo and league marks.
- Create versus `02-new-career-manager-or-player.jpg`: two large cards and ESC Back. Management career then asks for General Manager, Head Coach, or GM + Player. There is no CEO card.
- Desktop versus `12-career-home.png`: the Hub top bar is the seven-icon computer. The wallpaper is the supplied office image, not the purple stadium.
- Squad versus `13-squad-lineup.png`: lineup plus squad list. The pitch is a simple field, not the Hub's illustrated pitch. The names are the saved 2027 roster.

## Playable match phase, 1 December 2026

Schema version 8. Private team chats no longer create public news. A promise can be made to any saved player. Playing time is checked against the next user match and applied once. Training, contract, transfer, and objective promises use the same once-only settlement.

The mock bridge accepts one validated 3–1 script, writes player goals, assists, saves, and shots from that script, adds three table points, and refuses a second result. Cancelling leaves the fixture scheduled. A general manager cannot file it. Reopening the same database file keeps the score and Lupo's goal. The source is `mock_bridge`. No code path writes a Rocket League result.

Car presets save only for a created player or a career-editor player. An imported player such as zen stays `unknown`. `force_team_decal` cannot be stored as 1.

`npm test` passed 32 tests. `npm run typecheck` passed. The Electron capture on Linux produced `22-match-center.png` and `23-mock-result.png`.

### Not verified on this machine

Steam, Epic, Rocket League launch, BakkesMod, `rlcenter_career.dll`, replays, RLBot, LAN, and the NSIS installer are NOT VERIFIED. This session is Linux. Play Match stays disabled. The 3–1 score in `23-mock-result.png` is a mock bridge result, not a match played in Rocket League.

### Windows check, when a Windows machine is available

1. Install Rocket League through Steam or Epic and install BakkesMod.
2. Build `rlcenter_career.dll` with the BakkesMod SDK that ships with BakkesMod, or from https://github.com/bakkesmodorg/BakkesModSDK. Place it in `%APPDATA%\bakkesmod\bakkesmod\plugins\` and load it with `plugin load rlcenter_career`.
3. The plugin must speak protocol version 1 on `127.0.0.1:27401`, starting with an authenticated `hello`. Electron opens that port when the app starts. Play Match stays off until the DLL is installed and the plugin authenticates.
4. Open RL center, load a Road to Champion career, open the next match, and confirm Play Match becomes available only after the executable, process, BakkesMod, DLL, bridge, and authentication checks all pass.
5. Play an eligible match, then confirm the saved score, standings, and player statistics match the game and that `result_source` is not `mock_bridge` or `simulated`.
6. Reopen the career and confirm the same score is still there.
7. Compile `installer/rl-center.nsi` and confirm the install folder is `%LOCALAPPDATA%\RL center` and that RL Career Hub is untouched.

## Windows plugin phase, 1 December 2026

`npm test` passed 35 tests. `npm run typecheck` passed.

The C++ plugin in `native/rlcenter_career` uses the public BakkesMod plugin class, `HookEventWithCaller`, `UnhookEvent`, `PriWrapper` match stats, and `TeamWrapper::GetScore`. `cmake` on this Linux host exited 1 with the project's own refusal: the DLL is a Windows plugin and the SDK is not vendored. `g++` compiled the session-file reader, which reported that no session was armed, and compiled the non-Windows bridge stub. `g++` then stopped on `RLCenterCareer.cpp` because `bakkesmod/plugin/bakkesmodplugin.h` does not exist here. This machine produced no DLL.

GitHub Actions run [46805779852](https://github.com/lupooperationsmanager-commits/RL-Center/actions/runs/46805779852) on `windows-latest` finished at 9:54 PM CT on December 1, 2026. MSVC 19.52 compiled `RLCenterCareer.cpp`, `BridgeClient.cpp`, and `SessionFile.cpp`, and linked `D:\a\RL-Center\RL-Center\native\rlcenter_career\build\Release\rlcenter_career.dll`. The `rlcenter_career` artifact is 31,752 bytes. The same run's app job passed `npm test` and the Electron build. The artifact has not been copied into BakkesMod, and Rocket League was not launched.

The Electron main process starts the loopback bridge on port 27401 and writes the connection file only on Windows. Plugin hello can succeed while the match session is still unarmed. Play Match then creates a different match token. The server test covers a bad token, a match event before arming, a different fixture id, a disconnect, and a cancel. `acceptPluginEvent` refuses a witnessed result on this Linux process, so the fixture stays scheduled. A missing witness, a mismatched lineup, a head coach, and a general manager write nothing. A cancel leaves the score empty. Finding `rlcenter_career.dll` is not an authorization path. `24-setup.png` shows the diagnostic rows. No Rocket League process was contacted. The live match remains unverified.

RLBot v5 is the chosen target and is still described as pre-release at https://wiki.rlbot.org/v5/framework/v5/. Career difficulty maps to the documented Psyonix skills Beginner, Rookie, Pro, and Allstar. The match plan is not launched, and it does not force a decal.

Play Match stays disabled. The plugin install plan copies nothing. `docs/WINDOWS_INTEGRATION.md` is the Windows check list. Steam, Epic, Rocket League, BakkesMod, the DLL, RLBot, replays, LAN, and the installer remain NOT VERIFIED.

## 2026-12-17 | Windows playtest

Added the Underdog run preset, starting slot, game history by series, reversible feed muting, fixture selection by club, offline practice and a supervised RLBot v5 request path. Schema 10 adds tour flags, archived fixtures and per-game scores without recalculating old results. Reworked plugin session IDs and round handling. Windows builds now stage Electron, data and the optional DLL, open a fresh profile, and target both portable and NSIS packages. See docs/PLAYTEST.md.

The local suite passed 42 tests including ten season rollovers. Windows evidence belongs to the matching Actions run. Steam, Epic, BakkesMod loading, controller behavior, 3v3 play, real score capture, installation and removal still require a live PC check. This branch is for testing.
