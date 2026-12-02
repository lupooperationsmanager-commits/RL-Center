import { describe, expect, it } from 'vitest'
import { mockCancelScript, mockMatchScript, probeConnections, reduceBridge } from './index'

const token = 'mocktokenvalue01'
const players = [
  { name: 'Atow.', goals: 1, assists: 1, saves: 1, shots: 2 },
  { name: 'Vatira', goals: 1, assists: 0, saves: 0, shots: 2 },
  { name: 'zen', goals: 1, assists: 0, saves: 0, shots: 2 },
]

describe('bridge protocol', () => {
  it('accepts a mock result once and rejects a repeated event', () => {
    const script = mockMatchScript({ token, fixtureId: 'fixture-1', yourScore: 3, opponentScore: 1, players })
    const outcome = reduceBridge(script, token)
    expect(outcome.status).toBe('result')
    if (outcome.status !== 'result') return
    expect(outcome.yourScore).toBe(3)
    const again = reduceBridge([...script, { type: 'heartbeat', sequence: 4 }], token)
    expect(again.status).toBe('rejected')
  })

  it('rejects a bad token, a skipped sequence, a goal mismatch, and a result after cancel', () => {
    expect(reduceBridge(mockMatchScript({ token, fixtureId: 'fixture-1', yourScore: 3, opponentScore: 1, players }), 'short').status).toBe('rejected')
    const skipped = mockMatchScript({ token, fixtureId: 'fixture-1', yourScore: 3, opponentScore: 1, players })
    skipped[1] = { ...skipped[1], sequence: 2 } as typeof skipped[1]
    expect(reduceBridge(skipped, token).status).toBe('rejected')
    const mismatch = mockMatchScript({
      token,
      fixtureId: 'fixture-1',
      yourScore: 3,
      opponentScore: 1,
      players: players.map((player) => ({ ...player, goals: 0 })),
    })
    expect(reduceBridge(mismatch, token).status).toBe('rejected')
    const cancelled = reduceBridge(mockCancelScript(token, 'fixture-1'), token)
    expect(cancelled.status).toBe('cancelled')
  })

  it('keeps Play Match off unless every Windows check is true', () => {
    const ready = {
      platform: 'win32',
      launcher: 'steam',
      launcherInstalled: true,
      rocketLeagueFound: true,
      rocketLeagueRunning: true,
      bakkesModFound: true,
      pluginDllFound: true,
      pluginLoaded: true,
      bridgeListening: true,
      pluginAuthenticated: true,
      matchSessionReady: false,
      rlbotFound: false,
      replayFound: false,
    }
    expect(probeConnections({ ...ready, platform: 'linux' }).playReady).toBe(false)
    expect(probeConnections({ ...ready, pluginAuthenticated: false }).playReady).toBe(false)
    expect(probeConnections({ ...ready, pluginLoaded: false }).playReady).toBe(false)
    expect(probeConnections({ ...ready, pluginDllFound: false }).playReady).toBe(false)
    expect(probeConnections({ ...ready, bridgeListening: false }).playReady).toBe(false)
    expect(probeConnections(ready).playReady).toBe(true)
    expect(probeConnections(ready).probes.find((probe) => probe.name === 'Match session')?.detail).toMatch(/not armed/)
  })
})
