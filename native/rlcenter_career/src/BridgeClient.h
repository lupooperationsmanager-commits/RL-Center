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

// Persistent Winsock client for 127.0.0.1:27401.
// Hello uses the connection token. Match messages use a separate session token.
class BridgeClient {
 public:
  bool start(const std::string& connectionToken);
  void stop();
  void beginGame(const std::string& id) { gameId_ = id; sequence_ = 0; }
  bool sendMatchStart(const std::string& sessionToken, const std::string& fixtureId);
  bool sendMatchResult(const std::string& sessionToken, const std::string& fixtureId, int yourScore, int opponentScore, const std::vector<PlayerLine>& players);
  bool sendMatchCancel(const std::string& sessionToken, const std::string& fixtureId, const std::string& reason);
  const std::string& lastError() const { return error_; }

 private:
  bool queueLine(const std::string& line);
  std::string error_;
  std::string gameId_;
  int sequence_ = 0;
  bool started_ = false;
};
