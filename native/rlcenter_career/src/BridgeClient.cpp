#include "BridgeClient.h"

#ifndef _WIN32
bool BridgeClient::start(const std::string&) {
  error_ = "The bridge client is Windows-only and was not executed.";
  return false;
}
void BridgeClient::stop() {}
bool BridgeClient::sendMatchStart(const std::string&, const std::string&) { return false; }
bool BridgeClient::sendMatchResult(const std::string&, const std::string&, int, int, const std::vector<PlayerLine>&) { return false; }
bool BridgeClient::sendMatchCancel(const std::string&, const std::string&, const std::string&) { return false; }
bool BridgeClient::queueLine(const std::string&) { return false; }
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

std::mutex g_mutex;
std::condition_variable g_ready;
std::vector<std::string> g_queue;
std::thread g_worker;
std::atomic<bool> g_running{false};
SOCKET g_socket = INVALID_SOCKET;

bool sendFull(const std::string& payload) {
  size_t offset = 0;
  while (offset < payload.size()) {
    int sent = ::send(g_socket, payload.data() + offset, static_cast<int>(payload.size() - offset), 0);
    if (sent <= 0) return false;
    offset += sent;
  }
  return true;
}

void threadMain(std::string connectionToken) {
  WSADATA data;
  if (WSAStartup(MAKEWORD(2, 2), &data) != 0) return;
  g_socket = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (g_socket == INVALID_SOCKET) {
    WSACleanup();
    return;
  }
  DWORD timeout = 400;
  setsockopt(g_socket, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
  sockaddr_in address{};
  address.sin_family = AF_INET;
  address.sin_port = htons(27401);
  inet_pton(AF_INET, "127.0.0.1", &address.sin_addr);
  if (connect(g_socket, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
    closesocket(g_socket);
    g_socket = INVALID_SOCKET;
    WSACleanup();
    return;
  }
  const std::string hello = "{\"type\":\"hello\",\"protocolVersion\":1,\"token\":\"" + escape(connectionToken) + "\"}\n";
  if (!sendFull(hello)) g_running.store(false);
  char buffer[1024];
  while (g_running.load()) {
    std::vector<std::string> pending;
    {
      std::unique_lock<std::mutex> lock(g_mutex);
      g_ready.wait_for(lock, std::chrono::milliseconds(200), [] { return !g_queue.empty() || !g_running.load(); });
      pending.swap(g_queue);
    }
    for (const std::string& line : pending) {
      const std::string payload = line + "\n";
      if (!sendFull(payload)) { g_running.store(false); break; }
    }
    if (g_socket != INVALID_SOCKET) {
      const int received = ::recv(g_socket, buffer, sizeof(buffer), 0);
      if (received == 0 || (received < 0 && WSAGetLastError() != WSAETIMEDOUT)) break;
    }
  }
  if (g_socket != INVALID_SOCKET) {
    closesocket(g_socket);
    g_socket = INVALID_SOCKET;
  }
  WSACleanup();
}

}  // namespace

bool BridgeClient::start(const std::string& connectionToken) {
  if (started_) return true;
  g_running.store(true);
  g_worker = std::thread(threadMain, connectionToken);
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

bool BridgeClient::sendMatchStart(const std::string& sessionToken, const std::string& fixtureId) {
  ++sequence_;
  return queueLine("{\"type\":\"match-start\",\"eventId\":\"" + escape(gameId_) + ":start\",\"sequence\":" + std::to_string(sequence_) +
                    ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"sessionToken\":\"" + escape(sessionToken) + "\"}");
}

bool BridgeClient::sendMatchResult(const std::string& sessionToken, const std::string& fixtureId, int yourScore, int opponentScore,
                                   const std::vector<PlayerLine>& players) {
  ++sequence_;
  std::string body = "{\"type\":\"match-result\",\"eventId\":\"" + escape(gameId_) + ":result\",\"sequence\":" + std::to_string(sequence_) +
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
  ++sequence_;
  return queueLine("{\"type\":\"match-cancel\",\"eventId\":\"" + escape(gameId_) + ":cancel\",\"sequence\":" + std::to_string(sequence_) +
                   ",\"fixtureId\":\"" + escape(fixtureId) + "\",\"sessionToken\":\"" + escape(sessionToken) + "\",\"reason\":\"" + escape(reason) +
                   "\"}");
}

#endif
