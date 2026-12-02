import { connect } from 'node:net'
import { describe, expect, it } from 'vitest'
import { startCareerBridge, type ArmedSession } from './server'

const players = [
  { name: 'Atow.', goals: 1, assists: 1, saves: 1, shots: 2 },
  { name: 'Vatira', goals: 1, assists: 0, saves: 0, shots: 2 },
  { name: 'zen', goals: 1, assists: 0, saves: 0, shots: 2 },
]

function send(port: number, lines: unknown[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect({ port, host: '127.0.0.1' }, () => {
      socket.write(`${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
      socket.end()
    })
    socket.on('error', reject)
    socket.on('close', () => resolve())
  })
}

async function settled(port: number, lines: unknown[]): Promise<void> {
  await send(port, lines)
  await new Promise((resolve) => setTimeout(resolve, 30))
}

describe('career bridge', () => {
  it('listens on loopback, authenticates one session, and rejects a bad token', async () => {
    const seen: string[] = []
    const bridge = await startCareerBridge({
      port: 0,
      onTerminal: (event) => seen.push(event.outcome.status),
    })
    expect(bridge.health().address).toBe('127.0.0.1')
    expect(bridge.health().listening).toBe(true)
    expect(bridge.health().authenticated).toBe(false)
    const session = bridge.arm({ careerId: 'career-1', fixtureId: 'fixture-1' })
    await settled(bridge.port, [{ type: 'hello', protocolVersion: 1, token: 'wrongtokenvalue01' }])
    expect(bridge.health().authenticated).toBe(false)
    expect(bridge.health().lastError).toMatch(/token/)
    await settled(bridge.port, [
      { type: 'hello', protocolVersion: 1, token: session.token },
      { type: 'match-start', eventId: 'a-start', sequence: 1, fixtureId: 'other-fixture' },
    ])
    expect(bridge.health().phase).toBe('error')
    expect(seen).toEqual([])
    await settled(bridge.port, [
      { type: 'hello', protocolVersion: 1, token: session.token },
      { type: 'match-start', eventId: 'b-start', sequence: 1, fixtureId: 'fixture-1' },
      { type: 'match-result', eventId: 'b-result', sequence: 2, fixtureId: 'fixture-1', yourScore: 3, opponentScore: 1, players },
    ])
    expect(seen).toEqual(['result'])
    expect(bridge.health().authenticated).toBe(true)
    expect(bridge.health().phase).toBe('completed')
    await settled(bridge.port, [
      { type: 'hello', protocolVersion: 1, token: session.token },
      { type: 'heartbeat', sequence: 3 },
    ])
    expect(bridge.health().lastError).toMatch(/already finished/)
    await bridge.stop()
  })

  it('keeps the fixture path open when the plugin disconnects before a result', async () => {
    const seen: string[] = []
    const bridge = await startCareerBridge({ port: 0, onTerminal: (event) => seen.push(event.outcome.status) })
    const session: ArmedSession = bridge.arm({ careerId: 'career-1', fixtureId: 'fixture-1' })
    await new Promise<void>((resolve, reject) => {
      const socket = connect({ port: bridge.port, host: '127.0.0.1' }, () => {
        socket.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: session.token })}\n`)
        socket.destroy()
        setTimeout(resolve, 30)
      })
      socket.on('error', reject)
    })
    expect(bridge.health().lastError).toMatch(/disconnected/)
    expect(seen).toEqual([])
    const cancelled = await new Promise<string>((resolve) => {
      const next = startCareerBridge({
        port: 0,
        onTerminal: (event) => resolve(event.outcome.status),
      })
      void next.then(async (open) => {
        const armed = open.arm({ careerId: 'career-1', fixtureId: 'fixture-1' })
        await settled(open.port, [
          { type: 'hello', protocolVersion: 1, token: armed.token },
          { type: 'match-start', eventId: 'c-start', sequence: 1, fixtureId: 'fixture-1' },
          { type: 'match-cancel', eventId: 'c-cancel', sequence: 2, fixtureId: 'fixture-1', reason: 'left' },
        ])
        await open.stop()
      })
    })
    expect(cancelled).toBe('cancelled')
    await bridge.stop()
  })
})
