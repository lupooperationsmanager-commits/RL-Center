#pragma once

#include <string>

struct CareerSession {
  bool loaded = false;
  std::string token;
  std::string fixtureId;
  std::string playerName;
  std::string sessionId;
  std::string opponents[3];
  std::string teammates[2];
  std::string error;
};

// Reads %APPDATA%\bakkesmod\rlcenter_session.json. The token is never logged.
CareerSession readCareerSession();

struct PluginConnection {
  bool loaded = false;
  std::string token;
  std::string error;
};

// Reads %APPDATA%\bakkesmod\rlcenter_connection.json. This is separate from a match session.
PluginConnection readPluginConnection();
