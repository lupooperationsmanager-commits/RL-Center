#pragma once

#include <string>
#include <vector>

struct PlayerLine {
  std::string name;
  int goals = 0;
  int assists = 0;
  int saves = 0;
  int shots = 0;
};

struct ArmedView {
  bool loaded = false;
  std::string token;
  std::string fixtureId;
  std::string playerName;
};

// Persistent Winsock client for 127.0.0.1:27401.
// Hello uses the connection token. Match messages use a separate session token.
// A match-arm message on the open socket updates the armed fixture without a restart.
class BridgeClient {
 public:
  bool start(const std::string& connectionToken);
  void stop();
  bool copyArmed(ArmedView& into);
  void noteFixture(const std::string& fixtureId);
  bool sendMatchStart(const std::string& sessionToken, const std::string& fixtureId);
  bool sendMatchResult(const std::string& sessionToken, const std::string& fixtureId, int yourScore, int opponentScore, const std::vector<PlayerLine>& players);
  bool sendMatchCancel(const std::string& sessionToken, const std::string& fixtureId, const std::string& reason);
  const std::string& lastError() const { return error_; }

 private:
  bool queueLine(const std::string& line);
  int nextSequence();
  std::string error_;
  bool started_ = false;
};
