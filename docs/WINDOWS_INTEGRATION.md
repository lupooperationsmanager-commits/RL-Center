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
6. RL center writes `%APPDATA%\bakkesmod\rlcenter_session.json` only after Play Match is armed on Windows. The file holds the session token, fixture id, and player name. The plugin must not log the token. The renderer never receives the token.
7. Electron listens on `127.0.0.1:27401` for the life of the app. The plugin speaks protocol version 1: `hello`, `match-start`, `match-update`, `match-result`, and `match-cancel`. A result becomes `rocket_league` only when the DLL file is present on Windows.

The CMake target links `lib/pluginsdk.lib`, which is the library in the public SDK. The source uses `HookEventWithCaller<ServerWrapper>`, `UnhookEvent`, `GetPRIs`, `GetTeams`, `GetScore`, and the PRI match counters. Those signatures were checked against a local clone of https://github.com/bakkesmodorg/BakkesModSDK. The clone is not in this repository. This Linux machine did not compile the DLL.

Windows CI run 46805779852 compiled `rlcenter_career.dll` with MSVC 19.52 and uploaded it as the `rlcenter_career` artifact. Download that artifact on the Windows machine, then approve the copy into `%APPDATA%\bakkesmod\bakkesmod\plugins\`. A compiled DLL is not a played match.

## RLBot

RLBot v5 is the target because match launching lives in RLBotServer. The project wiki still describes v5 as pre-release: https://wiki.rlbot.org/v5/framework/v5/

Psyonix bot skills documented by the v5 match file are Beginner, Rookie, Pro, and Allstar. Career difficulty maps onto those four names. This build writes a match plan and does not start RLBot.

## Installer

`installer/rl-center.nsi` is unsigned. Compile it with NSIS only on Windows. The install directory is `%LOCALAPPDATA%\RL center`. It must not be pointed at an RL Career Hub folder.

`scripts/windows/build-app.ps1` runs the TypeScript build and, if `makensis` is on PATH, compiles the installer. It has not been run.
