# Windows integration

This file is the check list for a Windows machine. The player-facing steps are in `WINDOWS_FIRST_PLAYABLE_TEST.md`. This Linux session did not launch Rocket League and did not install the beta.

## Plugin

1. Install Visual Studio 2022 with the Desktop development with C++ workload.
2. Clone https://github.com/bakkesmodorg/BakkesModSDK next to this repository. Do not copy it into the repo.
3. From `native/rlcenter_career`:

```
cmake -S . -B build -DBAKKESMOD_SDK_DIR=C:\path\to\BakkesModSDK
cmake --build build --config Release
```

4. The expected output is `rlcenter_career.dll`. Copy it only after you approve the copy, into `%APPDATA%\bakkesmod\bakkesmod\plugins\`.
5. In BakkesMod press F6 and run `plugin load rlcenter_career`.
6. On Windows, RL center writes `%APPDATA%\bakkesmod\rlcenter_connection.json` when the app starts. The plugin reads that file and sends `hello` before any match. The token is not logged and is not sent to the renderer.
7. Play Match writes a separate `%APPDATA%\bakkesmod\rlcenter_session.json` with its own token, session id, fixture id, and player name. That file is not required for the plugin to authenticate.
8. Electron listens on `127.0.0.1:27401`. A result becomes `rocket_league` only after the plugin authenticated, the match was armed, and the bridge received `match-start` and `match-result` for that fixture on Windows. A DLL found in a folder does not authorize the result.
9. In Setup, choose `rlcenter_career.dll` and approve the copy. The destination is `%APPDATA%\bakkesmod\bakkesmod\plugins\rlcenter_career.dll`. An older copy of this plugin is saved as `rlcenter_career.dll.bak`. Other plugins are not touched. Then press F6 in BakkesMod and run `plugin load rlcenter_career`.

The CMake target links `lib/pluginsdk.lib`, which is the library in the public SDK. The source uses `HookEventWithCaller<ServerWrapper>`, `UnhookEvent`, `GetPRIs`, `GetTeams`, `GetScore`, and the PRI match counters. Those signatures were checked against a local clone of https://github.com/bakkesmodorg/BakkesModSDK. The clone is not in this repository. This Linux machine did not compile the DLL.

Main already kept the working DLL and Electron build: run [46817982582](https://github.com/lupooperationsmanager-commits/RL-Center/actions/runs/46817982582) on commit `fab1193` passed both jobs at 11:35 PM CT. The development beta packages a new DLL from the same commit as the installer and refuses a file that lacks `RLCENTER_PROTOCOL_1`. A compiled DLL is not a played match.

## RLBot

RLBot v5 is the target because match launching lives in RLBotServer. The project wiki still describes v5 as pre-release: https://wiki.rlbot.org/v5/framework/v5/

Psyonix bot skills documented by the v5 match file are Beginner, Rookie, Pro, and Allstar. Career difficulty maps onto those four names. This build writes a match plan and does not start RLBot.

## Installer

The Windows workflow runs `npm run dist:win -w @rl-center/desktop`. electron-builder compiles the unsigned NSIS installer `RL-center-beta-setup.exe` and uploads it. Uninstall does not delete `%APPDATA%\RL center`. The installer does not reference RL Career Hub.

`installer/rl-center.nsi` is not the beta installer. `scripts/windows/build-app.ps1` calls the same electron-builder command. It has not been run on a Windows PC in this session.
