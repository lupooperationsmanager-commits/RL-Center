#pragma once

#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "BridgeClient.h"
#include "SessionFile.h"

#include <string>

// Symbols used below are from the public BakkesMod SDK:
// BakkesModPlugin, BAKKESMOD_PLUGIN, HookEventWithCaller, UnhookEvent,
// ServerWrapper, PriWrapper::GetMatchGoals/Assists/Saves/Shots, and TeamWrapper::GetScore.
class RLCenterCareer : public BakkesMod::Plugin::BakkesModPlugin {
 public:
  void onLoad() override;
  void onUnload() override;

 private:
  void onRoundStart(ServerWrapper caller);
  void onMatchEnded(ServerWrapper caller);
  void onMatchDestroyed(ServerWrapper caller);
  void logState(const std::string& detail);

  BridgeClient bridge_;
  PluginConnection connection_;
  CareerSession session_;
  bool matchOpen_ = false;
  std::string phase_ = "disconnected";
};
