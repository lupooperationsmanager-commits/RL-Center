#include "RLCenterCareer.h"

#include "bakkesmod/wrappers/GameEvent/ServerWrapper.h"
#include "bakkesmod/wrappers/GameObject/PriWrapper.h"

extern "C" __declspec(dllexport) const char RLCenterProtocolMarker[] = "RLCENTER_PROTOCOL_1";

BAKKESMOD_PLUGIN(RLCenterCareer, "RL Center Career", "1.0.0", PLUGINTYPE_FREEPLAY)

namespace {

void refreshSession(BridgeClient& bridge, CareerSession& session) {
  ArmedView armed;
  CareerSession file = readCareerSession();
  if (bridge.copyArmed(armed) && !armed.token.empty() && !armed.fixtureId.empty()) {
    session.loaded = true;
    session.token = armed.token;
    session.fixtureId = armed.fixtureId;
    session.playerName = !armed.playerName.empty() ? armed.playerName : file.playerName;
    session.error.clear();
  } else {
    session = file;
  }
  if (session.loaded) bridge.noteFixture(session.fixtureId);
}

}  // namespace

void RLCenterCareer::logState(const std::string& detail) {
  if (!cvarManager) return;
  cvarManager->log("RL center career [" + phase_ + "] " + detail);
}

void RLCenterCareer::onLoad() {
  phase_ = "connecting";
  connection_ = readPluginConnection();
  if (!bridge_.start(connection_.token)) {
    phase_ = "error";
    logState(bridge_.lastError());
  } else {
    phase_ = "connecting";
    logState("The connection thread started. It retries until RL center is open. No match is armed yet. The token was not logged.");
  }
  session_ = readCareerSession();

  // StartRound is hooked by bakkesmodorg/AutoReplayUploader. EventMatchEnded and Destroyed
  // are documented on https://bakkesplugins.com/wiki/bakkesmod-sdk/functions/commonly-hooked-functions
  gameWrapper->HookEventWithCaller<ServerWrapper>(
      "Function GameEvent_Soccar_TA.Active.StartRound",
      [this](ServerWrapper caller, void*, std::string) { onRoundStart(caller); });
  gameWrapper->HookEventWithCaller<ServerWrapper>(
      "Function TAGame.GameEvent_Soccar_TA.EventMatchEnded",
      [this](ServerWrapper caller, void*, std::string) { onMatchEnded(caller); });
  gameWrapper->HookEventWithCaller<ServerWrapper>(
      "Function TAGame.GameEvent_Soccar_TA.Destroyed",
      [this](ServerWrapper caller, void*, std::string) { onMatchDestroyed(caller); });
}

void RLCenterCareer::onUnload() {
  bridge_.stop();
  gameWrapper->UnhookEvent("Function GameEvent_Soccar_TA.Active.StartRound");
  gameWrapper->UnhookEvent("Function TAGame.GameEvent_Soccar_TA.EventMatchEnded");
  gameWrapper->UnhookEvent("Function TAGame.GameEvent_Soccar_TA.Destroyed");
  phase_ = "disconnected";
  logState("Plugin unloaded.");
}

void RLCenterCareer::onRoundStart(ServerWrapper caller) {
  refreshSession(bridge_, session_);
  if (!session_.loaded || caller.IsNull()) {
    logState(session_.loaded ? "The match caller was empty." : "No match session is armed. No match event was sent.");
    return;
  }
  phase_ = "match_active";
  matchOpen_ = true;
  if (!bridge_.sendMatchStart(session_.token, session_.fixtureId)) {
    phase_ = "error";
    logState(bridge_.lastError());
    return;
  }
  logState("Match start was sent for the saved fixture.");
}

void RLCenterCareer::onMatchEnded(ServerWrapper caller) {
  refreshSession(bridge_, session_);
  if (!session_.loaded || caller.IsNull()) return;
  auto players = caller.GetPRIs();
  auto teams = caller.GetTeams();
  int yourScore = 0;
  int opponentScore = 0;
  int yourTeam = -1;
  std::vector<PlayerLine> lines;
  for (int index = 0; index < players.Count(); ++index) {
    PriWrapper pri = players.Get(index);
    if (pri.IsNull()) continue;
    const std::string name = pri.GetPlayerName().ToString();
    if (name == session_.playerName) yourTeam = pri.GetTeamNum();
  }
  if (yourTeam < 0 || teams.Count() < 2) {
    phase_ = "error";
    bridge_.sendMatchCancel(session_.token, session_.fixtureId, "The saved player was not in the match.");
    logState("The saved player was not in the match. No score was sent.");
    matchOpen_ = false;
    return;
  }
  yourScore = teams.Get(yourTeam).GetScore();
  opponentScore = teams.Get(yourTeam == 0 ? 1 : 0).GetScore();
  for (int index = 0; index < players.Count(); ++index) {
    PriWrapper pri = players.Get(index);
    if (pri.IsNull() || pri.GetTeamNum() != yourTeam) continue;
    PlayerLine line;
    line.name = pri.GetPlayerName().ToString();
    line.goals = pri.GetMatchGoals();
    line.assists = pri.GetMatchAssists();
    line.saves = pri.GetMatchSaves();
    line.shots = pri.GetMatchShots();
    lines.push_back(line);
  }
  if (!bridge_.sendMatchResult(session_.token, session_.fixtureId, yourScore, opponentScore, lines)) {
    phase_ = "error";
    logState(bridge_.lastError());
    return;
  }
  phase_ = "completed";
  matchOpen_ = false;
  logState("Match result was sent. The token was not logged.");
}

void RLCenterCareer::onMatchDestroyed(ServerWrapper) {
  refreshSession(bridge_, session_);
  if (!matchOpen_ || !session_.loaded) return;
  // Destroyed can fire with an unsafe caller. This path only cancels; it does not read stats.
  bridge_.sendMatchCancel(session_.token, session_.fixtureId, "The match was left before the result.");
  phase_ = "error";
  matchOpen_ = false;
  logState("The match was left before a result. No score was invented.");
}
