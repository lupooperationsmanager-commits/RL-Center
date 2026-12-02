# RL center development beta — first playable test

This is the test guide for the Windows development beta. You do not need Visual Studio, CMake, or a compiler.

The build is labeled **RL center development beta 0.2.0-beta.1**. It is unsigned. It does not install over, replace, or edit the original RL Career Hub.

A compiled installer is not a played Rocket League match. This repository was prepared on Linux. BakkesMod loading the DLL, the live handshake, and a genuine match result are still unverified until you run the steps below on your PC.

## Download

Open the GitHub Actions run for this commit on `windows-latest`. Download these artifacts from the same run:

| Artifact | What it is |
| --- | --- |
| `RL-center-beta-setup` | `RL-center-beta-setup.exe`, the unsigned NSIS installer |
| `rlcenter_career` | `rlcenter_career.dll`, compiled from that same commit |
| `windows-test-times` | Two passes of the database suite with each test's time |

The installer already contains the DLL from that run when the Windows job packaged it. You only need the separate DLL artifact if you want to confirm the file or repair from a download. Do not mix a DLL from an older run with this beta. Setup refuses a DLL that does not contain `RLCENTER_PROTOCOL_1`.

The exact run URL is filled in after that Windows job finishes. Until then, use the Actions tab for this branch and open the newest **Windows build** run.

## Install RL center

1. Download `RL-center-beta-setup.exe`.
2. Run it. Windows will warn that the publisher is unknown because the installer is unsigned. That warning is expected for this beta.
3. Leave the install folder as the one the installer suggests. It is a per-user folder, not an RL Career Hub folder.
4. Finish the installer. It adds a Start menu and desktop shortcut named **RL center (beta)**.
5. Open **RL center (beta)**. The window title says `RL center (development beta)`.

Uninstall removes the program files. It does not delete `%APPDATA%\RL center`, which is where the career database stays.

## What Setup should show before BakkesMod is loaded

These screenshots were captured from the Electron window on Linux, so the live rows say the game was not found. On your PC the same rows change when the files and processes are present. The two pills are the ones to watch:

- **Plugin not connected** changes to **Plugin Connected** after BakkesMod loads the plugin and the hello handshake succeeds. A match does not have to be selected first.
- **Match not ready** changes to **Match Ready** only after you click Play Match. That pill alone does not save a score.

![Setup with Plugin not connected and Match not ready](docs/screenshots/squad-upgrade/24-setup.png)

Scroll the Setup panel if the install buttons sit below the status rows. The status names are:

| Row | Ready on your PC |
| --- | --- |
| Windows | This process is Windows. |
| Launcher installation | You chose Steam or Epic, and that launcher file was found. |
| Rocket League executable | The game executable was found. |
| Rocket League process | `RocketLeague.exe` is running. |
| BakkesMod | `bakkesmod.exe` was found under `%APPDATA%\bakkesmod`. |
| Career DLL | `rlcenter_career.dll` is in the BakkesMod plugins folder. The file alone is not a result. |
| DLL loaded | The plugin socket is open after hello. |
| Local bridge | Electron is listening on `127.0.0.1:27401`. |
| Plugin authenticated | The hello token was accepted. |
| Match session | Play Match has armed a fixture. |
| RLBot | Optional. This beta does not start RLBot. |
| Replay folder | Optional. Replays are not parsed. |
| Windows installer | This window is the packaged beta. |
| LAN | Still not checked. Two computers have not joined. |

## Install or repair the plugin

1. In Setup, click **Install / Repair Plugin**.
2. Read the preview. It names `rlcenter_career.dll`, the byte size, protocol 1, and the destination `%APPDATA%\bakkesmod\bakkesmod\plugins\rlcenter_career.dll`.
3. Click **Approve copy**. Nothing is copied before that click.
4. If an older `rlcenter_career.dll` is already there, it is saved as `rlcenter_career.dll.bak`. Other plugin files stay where they are.
5. If the packaged DLL is missing, use **Choose a different DLL** and pick the `rlcenter_career.dll` from the same Actions run. A DLL without the protocol 1 marker is refused.

You do not edit `rlcenter_connection.json` or `rlcenter_session.json`. RL center writes those when it launches and when you click Play Match, limits them to your Windows user, and deletes them when you quit. The log does not contain the tokens.

## Launch Rocket League and BakkesMod

1. Choose **Steam** or **Epic Games** in Setup. The choice is saved.
2. Start Rocket League yourself.
3. Start BakkesMod the way you usually do.
4. Press F6 in BakkesMod and run:

```
plugin load rlcenter_career
```

5. Leave Rocket League and BakkesMod open. Return to RL center. Within a few seconds, Setup should say **Plugin Connected**. You do not need to restart the game when you later click Play Match. The plugin keeps trying the local connection and reads a newly armed match on the open socket.

If BakkesMod was already open before RL center, load the plugin again or wait. The plugin retries until RL center is running. Quit RL center and the connection file is removed, so the next launch uses a new token.

## Prepare a Road to Champion match

1. Open your saved Road to Champion career. A general manager or head coach career can simulate a match and cannot file a played result.
2. Open Home and the next scheduled match.
3. Click **Open match center**.

![Match Center before a live game](docs/screenshots/squad-upgrade/22-match-center.png)

4. Check **Your lineup**. The three starters show their saved OVR. The opponent line is the saved roster snapshot, not a live Rocket League rating.
5. Confirm the bridge line still says Electron is listening on `127.0.0.1:27401`.
6. **Play Match in Rocket League** stays off until Windows, your chosen launcher, a running Rocket League process, BakkesMod, the installed DLL, the open socket, and plugin authentication are all true.
7. Click **Play Match in Rocket League**. Match Center should change to **Match Ready**.

This beta does not start Rocket League or RLBot. RLBot v5 is still pre-release, and this build only prepares a plan. It does not send that plan to RLBot and it does not force a team decal. After Match Ready, start an offline exhibition or private match yourself. Put your career player on the field under the same display name as the save. The other cars can be Psyonix bots.

Play the match to the end. Leaving the match early, closing Rocket League, or unloading the plugin sends a cancellation or an incomplete note. The scheduled fixture stays scheduled and no win is awarded.

## Check the result

1. Return to Match Center.
2. A genuine result shows a score, the source text `Rocket League result from the authenticated bridge`, updated starter goals, assists, saves, and shots, and a changed table.
3. Click Save, quit RL center, and open the same career. The score should still be there.
4. **Run mock bridge test** and **Simulate Match** are still available. Their results say they are not a Rocket League match. Do not treat those scores as the gameplay test.

These cases must not award a win:

| What happened | What you should see |
| --- | --- |
| The game crashes or closes before the end | The fixture stays scheduled. News or the inbox can say the plugin disconnected or the match was left. |
| BakkesMod or the plugin disconnects | Plugin Connected turns off. The score is not invented. |
| You cancel or leave the match | The fixture stays scheduled. |
| The same result arrives again | The saved result stays. A second copy is not added. |
| The players are not your saved starting three | Nothing is written. The inbox says the lineup did not match. |
| The match session is older than four hours | Match Ready clears. The fixture stays scheduled. |
| Statistics do not add up to the score | Nothing is written. |

The log file is shown at the bottom of Setup. It is `%APPDATA%\RL center\logs\rl-center.log`. Tokens are redacted. BakkesMod's own F6 console can show `RL center career` lines, and those lines also omit the token.

## If something fails

1. Read the red line in Setup or Match Center.
2. Open the log path from Setup.
3. In BakkesMod, press F6 and run `plugin unload rlcenter_career`, then `plugin load rlcenter_career`.
4. Confirm Rocket League is running and the Career DLL row says installed.
5. Click Install / Repair Plugin again and approve the copy, then load the plugin.
6. Quit RL center and open it again so the connection token is rotated.

Do not paste the connection or session files into a message. They contain local tokens.

## Still unverified until this test is done on your PC

- BakkesMod actually loading `rlcenter_career.dll`
- Plugin Connected on a real Windows session
- Match Ready after Play Match, without restarting the game
- An offline 3v3 match reporting the real score
- Standings and player statistics updating from that match
- The score remaining after the career is reopened
- RLBot launching a match
- LAN play
- The unsigned installer on your machine, including SmartScreen and the install folder
