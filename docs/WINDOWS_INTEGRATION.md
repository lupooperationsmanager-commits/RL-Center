# Windows integration

This file is the check list for a Windows machine. Nothing in it has been executed here. The Linux session did not compile `rlcenter_career.dll`, did not launch Rocket League, and did not build the NSIS installer.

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

Windows CI run 46805779852 compiled the plugin that was on commit `c305036`. The connection and match tokens were split after that run, so that artifact does not contain the newer plugin. A new Windows compile is required before installation. A compiled DLL is not a played match. The installer script remains unsigned and has not been compiled.

## RLBot

RLBot v5 is the target because match launching lives in RLBotServer. The project wiki still describes v5 as pre-release: https://wiki.rlbot.org/v5/framework/v5/

Psyonix bot skills documented by the v5 match file are Beginner, Rookie, Pro, and Allstar. Career difficulty maps onto those four names. This build writes a match plan and does not start RLBot.

## Installer

`installer/rl-center.nsi` is unsigned. Compile it with NSIS only on Windows. The install directory is `%LOCALAPPDATA%\RL center`. It must not be pointed at an RL Career Hub folder.

`scripts/windows/build-app.ps1` runs the TypeScript build and, if `makensis` is on PATH, compiles the installer. It has not been run.
