#include "BridgeClient.h"

#ifndef _WIN32
bool BridgeClient::sendHello(const std::string&) {
  error_ = "The bridge client is Windows-only and was not executed.";
  return false;
}
bool BridgeClient::sendMatchStart(const std::string&, const std::string&) { return false; }
bool BridgeClient::sendMatchResult(const std::string&, const std::string&, int, int, const std::vector<PlayerLine>&) { return false; }
bool BridgeClient::sendMatchCancel(const std::string&, const std::string&, const std::string&) { return false; }
bool BridgeClient::sendLine(const std::string&) { return false; }
#else

#include <winsock2.h>
#include <ws2tcpip.h>

#pragma comment(lib, "ws2_32.lib")

namespace {

std::string escape(const std::string& value) {
  std::string out;
  for (const char character : value) {
    if (character == '\\' || character == '"') out.push_back('\\');
    if (character == '\n' || character == '\r') continue;
    out.push_back(character);
  }
  return out;
}

}  // namespace

bool BridgeClient::sendLine(const std::string& line) {
  WSADATA data;
  if (WSAStartup(MAKEWORD(2, 2), &data) != 0) {
    error_ = "Winsock did not start.";
    return false;
  }
  const SOCKET socket = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (socket == INVALID_SOCKET) {
    error_ = "The local socket was not created.";
    WSACleanup();
    return false;
  }
  DWORD timeout = 500;
  setsockopt(socket, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
  setsockopt(socket, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
  sockaddr_in address{};
  address.sin_family = AF_INET;
  address.sin_port = htons(27401);
  inet_pton(AF_INET, "127.0.0.1", &address.sin_addr);
  if (connect(socket, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
    error_ = "127.0.0.1:27401 did not accept the plugin.";
    closesocket(socket);
    WSACleanup();
    return false;
  }
  const std::string payload = line + "\n";
  const int sent = ::send(socket, payload.data(), static_cast<int>(payload.size()), 0);
  closesocket(socket);
  WSACleanup();
  if (sent != static_cast<int>(payload.size())) {
    error_ = "The bridge did not receive the full message.";
    return false;
  }
  error_.clear();
  return true;
}

bool BridgeClient::sendHello(const std::string& token) {
  if (helloSent_) return true;
  const bool ok = sendLine("{\"type\":\"hello\",\"protocolVersion\":1,\"token\":\"" + escape(token) + "\"}");
  if (ok) helloSent_ = true;
  return ok;
}

bool BridgeClient::sendMatchStart(const std::string& token, const std::string& fixtureId) {
  if (!sendHello(token)) return false;
  ++sequence_;
  return sendLine("{\"type\":\"match-start\",\"eventId\":\"" + escape(fixtureId) + ":start\",\"sequence\":" + std::to_string(sequence_) +
                   ",\"fixtureId\":\"" + escape(fixtureId) + "\"}");
}

bool BridgeClient::sendMatchResult(const std::string& token, const std::string& fixtureId, int yourScore, int opponentScore, const std::vector<PlayerLine>& players) {
  if (!sendHello(token)) return false;
  ++sequence_;
  std::string body = "{\"type\":\"match-result\",\"eventId\":\"" + escape(fixtureId) + ":result\",\"sequence\":" + std::to_string(sequence_) +
                     ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"yourScore\":" + std::to_string(yourScore) +
                     ",\"opponentScore\":" + std::to_string(opponentScore) + ",\"players\":[";
  for (size_t index = 0; index < players.size(); ++index) {
    if (index > 0) body += ",";
    const PlayerLine& player = players[index];
    body += "{\"name\":\"" + escape(player.name) + "\",\"goals\":" + std::to_string(player.goals) + ",\"assists\":" + std::to_string(player.assists) +
            ",\"saves\":" + std::to_string(player.saves) + ",\"shots\":" + std::to_string(player.shots) + "}";
  }
  body += "]}";
  return sendLine(body);
}

bool BridgeClient::sendMatchCancel(const std::string& token, const std::string& fixtureId, const std::string& reason) {
  if (!sendHello(token)) return false;
  ++sequence_;
  return sendLine("{\"type\":\"match-cancel\",\"eventId\":\"" + escape(fixtureId) + ":cancel\",\"sequence\":" + std::to_string(sequence_) +
                  ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"reason\":\"" + escape(reason) + "\"}");
}

#endif
