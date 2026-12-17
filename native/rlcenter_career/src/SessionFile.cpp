#include "SessionFile.h"

#include <cstdlib>
#include <fstream>
#include <sstream>

namespace {

std::string jsonString(const std::string& document, const std::string& key) {
  const std::string needle = "\"" + key + "\"";
  const auto keyAt = document.find(needle);
  if (keyAt == std::string::npos) return "";
  const auto colon = document.find(':', keyAt + needle.size());
  if (colon == std::string::npos) return "";
  const auto open = document.find('"', colon + 1);
  if (open == std::string::npos) return "";
  std::string value;
  for (size_t index = open + 1; index < document.size(); ++index) {
    const char character = document[index];
    if (character == '\\' && index + 1 < document.size()) {
      value.push_back(document[++index]);
      continue;
    }
    if (character == '"') break;
    if (character == '\n' || character == '\r') continue;
    value.push_back(character);
  }
  return value;
}

}  // namespace

CareerSession readCareerSession() {
  CareerSession session;
  const char* appData = std::getenv("APPDATA");
  if (appData == nullptr || appData[0] == '\0') {
    session.error = "APPDATA is not set, so the RL center session file was not read.";
    return session;
  }
  const std::string path = std::string(appData) + "\\bakkesmod\\rlcenter_session.json";
  std::ifstream input(path);
  if (!input) {
    session.error = "The RL center session file is missing. Play Match has not armed this plugin.";
    return session;
  }
  std::ostringstream buffer;
  buffer << input.rdbuf();
  const std::string document = buffer.str();
  session.token = jsonString(document, "token");
  session.fixtureId = jsonString(document, "fixtureId");
  session.playerName = jsonString(document, "playerName");
  session.sessionId = jsonString(document, "sessionId");
  for (int i = 0; i < 3; ++i) session.opponents[i] = jsonString(document, "opponent" + std::to_string(i));
  for (int i = 0; i < 2; ++i) session.teammates[i] = jsonString(document, "mate" + std::to_string(i));
  if (session.sessionId.empty() || session.token.size() < 16 || session.fixtureId.empty() || session.playerName.empty()) {
    session.token.clear();
    session.error = "The RL center session file is missing the fixture or player. The token was not logged.";
    return session;
  }
  session.loaded = true;
  return session;
}

PluginConnection readPluginConnection() {
  PluginConnection connection;
  const char* appData = std::getenv("APPDATA");
  if (appData == nullptr || appData[0] == '\0') {
    connection.error = "APPDATA is not set, so the RL center connection file was not read.";
    return connection;
  }
  const std::string path = std::string(appData) + "\\bakkesmod\\rlcenter_connection.json";
  std::ifstream input(path);
  if (!input) {
    connection.error = "The RL center connection file is missing. Open RL center so the plugin can authenticate.";
    return connection;
  }
  std::ostringstream buffer;
  buffer << input.rdbuf();
  connection.token = jsonString(buffer.str(), "token");
  if (connection.token.size() < 16) {
    connection.token.clear();
    connection.error = "The RL center connection file has no usable token. The token was not logged.";
    return connection;
  }
  connection.loaded = true;
  return connection;
}
