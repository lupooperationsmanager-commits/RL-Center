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

// Winsock client for 127.0.0.1:27401. It sends newline JSON and does not log the token.
class BridgeClient {
 public:
  bool sendHello(const std::string& token);
  bool sendMatchStart(const std::string& token, const std::string& fixtureId);
  bool sendMatchResult(const std::string& token, const std::string& fixtureId, int yourScore, int opponentScore, const std::vector<PlayerLine>& players);
  bool sendMatchCancel(const std::string& token, const std::string& fixtureId, const std::string& reason);
  const std::string& lastError() const { return error_; }

 private:
  bool sendLine(const std::string& line);
  std::string error_;
  int sequence_ = 0;
  bool helloSent_ = false;
};
