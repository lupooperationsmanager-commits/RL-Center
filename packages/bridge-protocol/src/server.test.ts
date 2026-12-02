import { connect } from 'node:net'
import { describe, expect, it } from 'vitest'
import { pluginInstallPlan, refusePlayUnlessReady, rlbotMatchPlan, sessionPhase } from './index'
import { startBridgeServer } from './server'

const token = 'rlcenterlivetoken1'
const players = [
  { name: 'Atow.', goals: 1, assists: 1, saves: 1, shots: 2 },
  { name: 'Vatira', goals: 1, assists: 0, saves: 0, shots: 2 },
  { name: 'zen', goals: 1, assists: 0, saves: 0, shots: 2 },
]

function send(port: number, lines: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1', () => {
      socket.write(lines.join('\n') + '\n')
      socket.end()
    })
    socket.on('error', reject)
    socket.on('close', () => resolve())
  })
}

describe('local bridge server', () => {
  it('accepts one local result and rejects a bad token without writing a career', async () => {
    const server = await startBridgeServer({ token })
    await send(server.port, [
      JSON.stringify({ type: 'hello', protocolVersion: 1, token }),
      JSON.stringify({ type: 'match-start', eventId: 'live-1', sequence: 1, fixtureId: 'fixture-1' }),
      JSON.stringify({
        type: 'match-result',
        eventId: 'live-2',
        sequence: 2,
        fixtureId: 'fixture-1',
        yourScore: 3,
        opponentScore: 1,
        players,
      }),
    ])
    const outcome = await server.done
    expect(outcome.status).toBe('result')
    await server.stop()

    const rejected = await startBridgeServer({ token })
    await send(rejected.port, [JSON.stringify({ type: 'hello', protocolVersion: 1, token: 'wrongtokenvalue1' })])
    const bad = await rejected.done
    expect(bad.status).toBe('rejected')
    await rejected.stop()
  })

  it('describes connection states and keeps RLBot and plugin install from launching or copying', () => {
    expect(sessionPhase([], token, false).phase).toBe('disconnected')
    expect(sessionPhase([], token, true).phase).toBe('match_ready')
    expect(sessionPhase([{ type: 'hello', protocolVersion: 1, token }], token, true).phase).toBe('authenticated')
    expect(() => refusePlayUnlessReady(false)).toThrow(/stays off/)
    const plan = rlbotMatchPlan({
      difficulty: 'world_class',
      launcher: 'steam',
      playerName: 'Lupo',
      teammates: ['Atow.', 'Vatira'],
      opponents: ['Bot A', 'Bot B', 'Bot C'],
    })
    expect(plan.launched).toBe(false)
    expect(plan.decalForced).toBe(false)
    expect(plan.skill).toBe('Pro')
    expect(plan.toml).toContain('type = "Human"')
    expect(plan.toml).not.toContain('decal')
    expect(pluginInstallPlan().copiesFiles).toBe(false)
    expect(pluginInstallPlan().built).toBe(false)
  })
})
