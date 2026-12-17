# RL center | Windows playtest

## Start a career

Use Windows 10 or 11 x64. The build is unsigned. Only install a copy you trust. If you downloaded the portable build, extract the entire folder before launching RL center.exe. For the installer, run the setup executable and use the RL center shortcut. The app uses %APPDATA%\RL center. Back up the entire folder with the app closed before testing older RL center careers. Nothing needs to be copied from RL Career Hub.

1. Press any key. Select **Create a New Career → Underdog run**. Pick a North American team with a full roster. Your player starts beside two teammates, with the other player on the bench. The preset fills in United States, 68 OVR, Quick, and Ultimate. Adjust them as you like.
2. Pick a unique name, start the career and enter the career computer. Open Home, then Match Center. Simulate a match to test the calendar, stats and news. Each new standard career uses a regional career schedule and playoffs. Quick uses a single game in groups and best of three in playoffs. Shortened uses three and five. Authentic uses five and seven. These are custom formats. Older and editor saves keep their single-game format.
3. Use the desktop icons for squad, chats, news, the board, bank and setup. Mute player stories or news categories in the feed and unmute them from its header. The feed is local. Close the panel and press Escape to return to the menu. Join Saved Career to resume.
4. Player roles can play. GM and coach roles can simulate. In GM + Player you can manage contracts as well. If you are out of a tournament, simulate the other teams' remaining fixtures and roll over from Home.

## Optional experimental Rocket League connection

The simulation requires none of the following tools. This path needs testing on a gaming PC. It is offline only. Keep your regular controls and use the official offline option. Never use community mods for online matchmaking. Relaunch with EAC for online play.

1. Install Rocket League through [Steam or Epic](https://www.rocketleague.com/), [BakkesMod](https://bakkesmod.com/), [RLBot v5](https://rlbot.org/v5/) including its server, and [64-bit Python 3.12](https://www.python.org/downloads/windows/). See [Epic's launch instructions](https://www.epicgames.com/help/c-37599050/c-42869540/a16737879). Close Rocket League before starting offline practice.
2. From the RL center folder run setup-bots.cmd once. It asks first, then installs the Python interface in a dedicated environment. In an installed version open %LOCALAPPDATA%\Programs\RL center to find the script and the Optional plugin folder. In a source checkout the script is in scripts\windows.
3. Start RL center. In Setup choose your launcher. Use Choose plugin DLL to preview Optional plugin\rlcenter_career.dll from the same build. Approve the copy only if the destination is your BakkesMod plugins folder. A compiled plugin must match your current game and mod versions. If blocked or incompatible, use simulation.
4. Open BakkesMod and a player career, then Home → Match Center → Offline practice. The helper requests a separate warm-up via RLBot. Wait until the Rocket League window is open in offline mode. Press F6 there and enter `plugin load rlcenter_career`. Check Setup for an authenticated connection. If RL center restarts, reload the plugin to refresh its session. The helper never changes your system launch options.
5. Choose Play Match in Rocket League to replace the warm-up with a fresh 3v3 game. Play on blue. Leave the app running. The plugin checks the player, teammates and opponents. Finish overtime before leaving. Confirm one game was added, then play the next game of the series. Local 3v3 uses built-in bots at four levels. Ultimate maps to Allstar. No custom pro AI, LAN co-op, automatic quick-chat tactics, online social network or official season results are included.
6. If the process stops, names differ or the score does not arrive, cancel the session in Match Center, exit the offline game, and restart practice. Keep the fixture scheduled or explicitly simulate the remaining games. Mixed series identify the source of every game. The helper closes separately from the game. For a clean switch back to normal play, close the mod tools and restart the game with EAC enabled.

## Playtest notes

Keep the game version, launcher, mode, step, expected and actual behavior, whether the issue repeats, and a cropped screenshot of the relevant message. Never include connection files, session tokens, personal paths or saves in public reports. Check kickoff rotations, bot awareness, score capture, cancellation, restart, season rollover and duplicate prevention. No feedback is uploaded automatically.

## Design references

[First playthrough](https://www.youtube.com/watch?v=rP26CbVtT84) at 2m32 and 6m56 covers rating choice and team management. [Episode 1](https://www.youtube.com/watch?v=LReBrftwGeY) at 2m05–2m53 and 8m30–10m16 informed the underdog preset, feed muting and controls help. [Episode 2](https://www.youtube.com/watch?v=R4JWWpGANFo) at 27m54 informed the priority for lineup feedback. No creator endorsement is implied. Team snapshots are from the owner's December 1 workbook. Pending CRL entries are view-only. Asset rights and live testing still need review before wider distribution.

Technical references include [RLBot config files](https://wiki.rlbot.org/v5/botmaking/config-files/), [MatchManager](https://github.com/RLBot/python-interface/blob/master/rlbot/managers/match.py), [Epic mod support](https://www.epicgames.com/help/c-37599050/a22460826?lang=en-US) and the [BakkesMod SDK](https://github.com/bakkesmodorg/BakkesModSDK).
