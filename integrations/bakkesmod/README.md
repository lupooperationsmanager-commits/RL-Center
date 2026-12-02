# rlcenter_career.dll

The plugin source is `native/rlcenter_career`. This repository does not contain the BakkesMod SDK. Configuring that project on Linux is refused, and `rlcenter_career.dll` has not been compiled.

BakkesMod plugins are C++ libraries loaded with `plugin load` from `%APPDATA%\bakkesmod\bakkesmod\plugins\`. The SDK that ships with BakkesMod, or the current [BakkesModSDK](https://github.com/bakkesmodorg/BakkesModSDK) tree, is required before that DLL can be compiled. A plugin tutorial current as of December 2025 is published at https://bakkesplugins.com/wiki/bakkesmod-sdk/plugin-tutorial/starting-a-plugin.

The career app speaks to a future plugin only through the authenticated localhost protocol in `packages/bridge-protocol`:

- Host `127.0.0.1`, port `27401`, not opened by this build.
- First message is `hello` with protocol version 1 and a session token.
- Later messages use increasing sequence numbers and unique event ids.
- Accepted types are `match-start`, `match-update`, `match-result`, and `match-cancel`.

`Play Match in Rocket League` stays disabled until a Windows process reports a live handshake. The mock bridge used in tests is labeled mock and is not a Rocket League result.
