#include "BridgeClient.h"

#include "SessionFile.h"

#ifndef _WIN32
bool BridgeClient::start(const std::string&) {
  error_ = "The bridge client is Windows-only and was not executed.";
  return false;
}
void BridgeClient::stop() {}
bool BridgeClient::copyArmed(ArmedView&) { return false; }
void BridgeClient::noteFixture(const std::string&) {}
bool BridgeClient::sendMatchStart(const std::string&, const std::string&) { return false; }
bool BridgeClient::sendMatchResult(const std::string&, const std::string&, int, int, const std::vector<PlayerLine>&) { return false; }
bool BridgeClient::sendMatchCancel(const std::string&, const std::string&, const std::string&) { return false; }
bool BridgeClient::queueLine(const std::string&) { return false; }
int BridgeClient::nextSequence() { return 0; }
#else

#include <winsock2.h>
#include <ws2tcpip.h>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <mutex>
#include <thread>
#include <vector>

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

std::string jsonString(const std::string& line, const std::string& key) {
  const std::string needle = "\"" + key + "\":\"";
  const auto start = line.find(needle);
  if (start == std::string::npos) return "";
  std::string out;
  for (size_t index = start + needle.size(); index < line.size(); ++index) {
    const char character = line[index];
    if (character == '"') break;
    if (character == '\\' && index + 1 < line.size()) {
      out.push_back(line[++index]);
      continue;
    }
    out.push_back(character);
  }
  return out;
}

std::mutex g_mutex;
std::condition_variable g_ready;
std::vector<std::string> g_queue;
std::thread g_worker;
std::atomic<bool> g_running{false};
std::mutex g_armMutex;
ArmedView g_arm;
std::string g_fixture;
std::atomic<int> g_sequence{0};

void rememberArm(const std::string& line) {
  if (line.find("\"type\":\"match-arm\"") == std::string::npos && line.find("\"type\": \"match-arm\"") == std::string::npos) return;
  const std::string token = jsonString(line, "token");
  const std::string fixtureId = jsonString(line, "fixtureId");
  if (token.empty() || fixtureId.empty()) return;
  std::lock_guard<std::mutex> lock(g_armMutex);
  if (g_fixture != fixtureId || g_arm.token != token) g_sequence.store(0);
  g_fixture = fixtureId;
  g_arm.loaded = true;
  g_arm.token = token;
  g_arm.fixtureId = fixtureId;
  g_arm.playerName = jsonString(line, "playerName");
}

void threadMain() {
  WSADATA data;
  if (WSAStartup(MAKEWORD(2, 2), &data) != 0) return;
  while (g_running.load()) {
    const PluginConnection connection = readPluginConnection();
    if (!connection.loaded) {
      Sleep(500);
      continue;
    }
    SOCKET socket = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socket == INVALID_SOCKET) {
      Sleep(500);
      continue;
    }
    DWORD timeout = 400;
    setsockopt(socket, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_port = htons(27401);
    inet_pton(AF_INET, "127.0.0.1", &address.sin_addr);
    if (connect(socket, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
      closesocket(socket);
      Sleep(500);
      continue;
    }
    const std::string hello = "{\"type\":\"hello\",\"protocolVersion\":1,\"token\":\"" + escape(connection.token) + "\"}\n";
    if (::send(socket, hello.data(), static_cast<int>(hello.size()), 0) == SOCKET_ERROR) {
      closesocket(socket);
      Sleep(500);
      continue;
    }
    std::string incoming;
    int polls = 0;
    while (g_running.load()) {
      std::vector<std::string> pending;
      {
        std::unique_lock<std::mutex> lock(g_mutex);
        g_ready.wait_for(lock, std::chrono::milliseconds(50), [] { return !g_queue.empty() || !g_running.load(); });
        pending.swap(g_queue);
      }
      bool broken = false;
      for (const std::string& line : pending) {
        const std::string payload = line + "\n";
        if (::send(socket, payload.data(), static_cast<int>(payload.size()), 0) == SOCKET_ERROR) broken = true;
      }
      char buffer[2048];
      const int received = ::recv(socket, buffer, sizeof(buffer), 0);
      if (received > 0) {
        incoming.append(buffer, buffer + received);
        if (incoming.size() > 100000) incoming.clear();
        size_t newline = incoming.find('\n');
        while (newline != std::string::npos) {
          rememberArm(incoming.substr(0, newline));
          incoming.erase(0, newline + 1);
          newline = incoming.find('\n');
        }
      } else if (received == 0) {
        broken = true;
      } else {
        const int code = WSAGetLastError();
        if (code != WSAETIMEDOUT && code != WSAEWOULDBLOCK) broken = true;
      }
      if (++polls >= 8) {
        polls = 0;
        const PluginConnection fresh = readPluginConnection();
        if (!fresh.loaded || fresh.token != connection.token) broken = true;
      }
      if (broken) break;
    }
    closesocket(socket);
    if (g_running.load()) Sleep(300);
  }
  WSACleanup();
}

}  // namespace

bool BridgeClient::start(const std::string&) {
  if (started_) return true;
  g_running.store(true);
  g_worker = std::thread(threadMain);
  started_ = true;
  error_.clear();
  return true;
}

void BridgeClient::stop() {
  g_running.store(false);
  g_ready.notify_all();
  if (g_worker.joinable()) g_worker.join();
  started_ = false;
}

bool BridgeClient::copyArmed(ArmedView& into) {
  std::lock_guard<std::mutex> lock(g_armMutex);
  if (!g_arm.loaded) return false;
  into = g_arm;
  return true;
}

void BridgeClient::noteFixture(const std::string& fixtureId) {
  std::lock_guard<std::mutex> lock(g_armMutex);
  if (g_fixture != fixtureId) {
    g_fixture = fixtureId;
    g_sequence.store(0);
  }
}

bool BridgeClient::queueLine(const std::string& line) {
  if (!started_) {
    error_ = "The plugin has not connected.";
    return false;
  }
  {
    std::lock_guard<std::mutex> lock(g_mutex);
    g_queue.push_back(line);
  }
  g_ready.notify_all();
  error_.clear();
  return true;
}

int BridgeClient::nextSequence() {
  return g_sequence.fetch_add(1) + 1;
}

bool BridgeClient::sendMatchStart(const std::string& sessionToken, const std::string& fixtureId) {
  noteFixture(fixtureId);
  const int sequence = nextSequence();
  return queueLine("{\"type\":\"match-start\",\"eventId\":\"" + escape(fixtureId) + ":start\",\"sequence\":" + std::to_string(sequence) +
                    ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"sessionToken\":\"" + escape(sessionToken) + "\"}");
}

bool BridgeClient::sendMatchResult(const std::string& sessionToken, const std::string& fixtureId, int yourScore, int opponentScore,
                                   const std::vector<PlayerLine>& players) {
  const int sequence = nextSequence();
  std::string body = "{\"type\":\"match-result\",\"eventId\":\"" + escape(fixtureId) + ":result\",\"sequence\":" + std::to_string(sequence) +
                     ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"sessionToken\":\"" + escape(sessionToken) + "\",\"yourScore\":" +
                     std::to_string(yourScore) + ",\"opponentScore\":" + std::to_string(opponentScore) + ",\"players\":[";
  for (size_t index = 0; index < players.size(); ++index) {
    if (index > 0) body += ",";
    const PlayerLine& player = players[index];
    body += "{\"name\":\"" + escape(player.name) + "\",\"goals\":" + std::to_string(player.goals) + ",\"assists\":" + std::to_string(player.assists) +
            ",\"saves\":" + std::to_string(player.saves) + ",\"shots\":" + std::to_string(player.shots) + "}";
  }
  body += "]}";
  return queueLine(body);
}

bool BridgeClient::sendMatchCancel(const std::string& sessionToken, const std::string& fixtureId, const std::string& reason) {
  const int sequence = nextSequence();
  return queueLine("{\"type\":\"match-cancel\",\"eventId\":\"" + escape(fixtureId) + ":cancel\",\"sequence\":" + std::to_string(sequence) +
                   ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"sessionToken\":\"" + escape(sessionToken) + "\",\"reason\":\"" + escape(reason) +
                   "\"}");
}

#endif
