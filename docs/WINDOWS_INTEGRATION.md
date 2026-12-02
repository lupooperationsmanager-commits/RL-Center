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
6. RL center writes `%APPDATA%\bakkesmod\rlcenter_session.json` only after Play Match is armed. The file holds the session token, fixture id, and player name. The plugin must not log the token.
7. The plugin connects to `127.0.0.1:27401` and speaks protocol version 1: `hello`, `match-start`, `match-result`, and `match-cancel`.

SDK calls in the source are limited to the public plugin class, `HookEventWithCaller`, `UnhookEvent`, `ServerWrapper`, `PriWrapper` match stats, and `TeamWrapper::GetScore`. Those names come from the BakkesMod SDK headers and the BakkesPlugins function list. They were not compiled against the SDK in this environment.

## RLBot

RLBot v5 is the target because match launching lives in RLBotServer. The project wiki still describes v5 as pre-release: https://wiki.rlbot.org/v5/framework/v5/

Psyonix bot skills documented by the v5 match file are Beginner, Rookie, Pro, and Allstar. Career difficulty maps onto those four names. This build writes a match plan and does not start RLBot.

## Installer

`installer/rl-center.nsi` is unsigned. Compile it with NSIS only on Windows. The install directory is `%LOCALAPPDATA%\RL center`. It must not be pointed at an RL Career Hub folder.

`scripts/windows/build-app.ps1` runs the TypeScript build and, if `makensis` is on PATH, compiles the installer. It has not been run.
