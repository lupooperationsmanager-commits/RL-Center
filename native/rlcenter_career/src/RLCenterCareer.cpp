#include "RLCenterCareer.h"
#include <set>

#include "bakkesmod/wrappers/GameEvent/ServerWrapper.h"
#include "bakkesmod/wrappers/GameObject/PriWrapper.h"

BAKKESMOD_PLUGIN(RLCenterCareer, "RL Center Career", "1.0.0", PLUGINTYPE_FREEPLAY)

void RLCenterCareer::logState(const std::string& detail) {
  if (!cvarManager) return;
  cvarManager->log("RL center career [" + phase_ + "] " + detail);
}

void RLCenterCareer::onLoad() {
  phase_ = "connecting";
  connection_ = readPluginConnection();
  if (!connection_.loaded) {
    phase_ = "disconnected";
    logState(connection_.error);
  } else if (!bridge_.start(connection_.token)) {
    phase_ = "error";
    logState(bridge_.lastError());
  } else {
    phase_ = "connecting";
    logState("The connection thread started. No match is armed yet. The token was not logged.");
  }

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
  if (gameWrapper->IsInOnlineGame() || caller.IsNull()) return;
  const auto candidate = readCareerSession();
  // A new round follows each goal. Only send one start per game.
  if (candidate.loaded && session_.sessionId == candidate.sessionId) return;
  if (!candidate.loaded) return;
  session_ = candidate;
  bridge_.beginGame(session_.sessionId);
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
  if (!matchOpen_ || !session_.loaded || caller.IsNull() || gameWrapper->IsInOnlineGame()) return;
  const auto active = readCareerSession();
  if (!active.loaded || active.token != session_.token) { matchOpen_ = false; return; }
  auto players = caller.GetPRIs();
  auto teams = caller.GetTeams();
  int yourScore = 0;
  int opponentScore = 0;
  int yourTeam = -1;
  const std::string localName = gameWrapper->GetPlayerName().ToString();
  std::multiset<std::string> rivals, mates;
  int humans = 0;
  std::vector<PlayerLine> lines;
  for (int index = 0; index < players.Count(); ++index) {
    PriWrapper pri = players.Get(index);
    if (pri.IsNull()) continue;
    const std::string name = pri.GetPlayerName().ToString();
    if (pri.GetTeamNum() == 1) rivals.insert(name);
    if (pri.GetTeamNum() == 0) {
      if (name == localName || name == session_.playerName) { yourTeam = 0; ++humans; }
      else mates.insert(name);
    }
  }
  if (yourTeam != 0 || humans != 1 || teams.Count() < 2 ||
      rivals != std::multiset<std::string>{session_.opponents[0],session_.opponents[1],session_.opponents[2]} ||
      mates != std::multiset<std::string>{session_.teammates[0],session_.teammates[1]}) {
    phase_ = "error";
    bridge_.sendMatchCancel(session_.token, session_.fixtureId, "Roster check failed. Verify the active offline match.");
    logState("Roster check failed. Verify the active offline match. No score was sent.");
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
    if (line.name == localName) line.name = session_.playerName;
    line.goals = pri.GetMatchGoals();
    line.assists = pri.GetMatchAssists();
    line.saves = pri.GetMatchSaves();
    line.shots = pri.GetMatchShots();
    lines.push_back(line);
  }
  matchOpen_ = false;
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
  if (!matchOpen_ || !session_.loaded) return;
  // Destroyed can fire with an unsafe caller. This path only cancels; it does not read stats.
  bridge_.sendMatchCancel(session_.token, session_.fixtureId, "The match was left before the result.");
  phase_ = "error";
  matchOpen_ = false;
  logState("The match was left before a result. No score was invented.");
}
