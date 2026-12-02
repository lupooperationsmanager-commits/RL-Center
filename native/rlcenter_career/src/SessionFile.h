#pragma once

#include <string>

struct CareerSession {
  bool loaded = false;
  std::string token;
  std::string fixtureId;
  std::string playerName;
  std::string error;
};

// Reads %APPDATA%\bakkesmod\rlcenter_session.json. The token is never logged.
CareerSession readCareerSession();
