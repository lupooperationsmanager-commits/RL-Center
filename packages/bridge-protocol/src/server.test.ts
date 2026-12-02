import { connect, type Socket } from 'node:net'
import { describe, expect, it } from 'vitest'
import { startCareerBridge } from './server'

const players = [
  { name: 'Atow.', goals: 1, assists: 1, saves: 1, shots: 2 },
  { name: 'Vatira', goals: 1, assists: 0, saves: 0, shots: 2 },
  { name: 'zen', goals: 1, assists: 0, saves: 0, shots: 2 },
]

function hold(port: number, send: (socket: Socket) => void): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect({ port, host: '127.0.0.1' }, () => resolve(socket))
    socket.on('error', reject)
    socket.once('connect', () => send(socket))
  })
}

const pause = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))

describe('career bridge', () => {
  it('authenticates before a match is armed and rejects a result for another fixture', async () => {
    const seen: string[] = []
    const bridge = await startCareerBridge({
      port: 0,
      onTerminal: (event) => seen.push(event.outcome.status),
    })
    expect(bridge.health().address).toBe('127.0.0.1')
    expect(bridge.health().authenticated).toBe(false)
    expect(bridge.health().matchSessionReady).toBe(false)
    const socket = await hold(bridge.port, (client) => {
      client.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: 'wrongtokenvalue01' })}\n`)
    })
    await pause()
    expect(bridge.health().authenticated).toBe(false)
    expect(bridge.health().lastError).toMatch(/token/)
    socket.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: bridge.connectionToken() })}\n`)
    await pause()
    expect(bridge.health().authenticated).toBe(true)
    expect(bridge.health().pluginLoaded).toBe(true)
    expect(bridge.health().matchSessionReady).toBe(false)
    socket.write(
      `${JSON.stringify({ type: 'match-start', eventId: 'early', sequence: 1, fixtureId: 'fixture-1', sessionToken: 'notamatchtoken01' })}\n`,
    )
    await pause()
    expect(bridge.health().lastError).toMatch(/No match session/)
    expect(bridge.health().authenticated).toBe(true)
    expect(seen).toEqual([])
    const session = bridge.arm({ careerId: 'career-1', fixtureId: 'fixture-1' })
    expect(bridge.health().matchSessionReady).toBe(true)
    expect(session.token).not.toBe(bridge.connectionToken())
    socket.write(
      `${JSON.stringify({ type: 'match-start', eventId: 'wrong', sequence: 1, fixtureId: 'other-fixture', sessionToken: session.token })}\n`,
    )
    await pause()
    expect(bridge.health().lastError).toMatch(/different match/)
    expect(seen).toEqual([])
    socket.write(
      `${[
        JSON.stringify({ type: 'match-start', eventId: 'b-start', sequence: 1, fixtureId: 'fixture-1', sessionToken: session.token }),
        JSON.stringify({
          type: 'match-result',
          eventId: 'b-result',
          sequence: 2,
          fixtureId: 'fixture-1',
          sessionToken: session.token,
          yourScore: 3,
          opponentScore: 1,
          players,
        }),
      ].join('\n')}\n`,
    )
    await pause()
    expect(seen).toEqual(['result'])
    expect(bridge.health().phase).toBe('completed')
    socket.end()
    await bridge.stop()
  })

  it('does not award a result when the plugin disconnects or cancels', async () => {
    const seen: string[] = []
    const bridge = await startCareerBridge({ port: 0, onTerminal: (event) => seen.push(event.outcome.status) })
    const socket = await hold(bridge.port, (client) => {
      client.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: bridge.connectionToken() })}\n`)
    })
    await pause()
    expect(bridge.health().authenticated).toBe(true)
    socket.destroy()
    await pause()
    expect(bridge.health().authenticated).toBe(false)
    expect(seen).toEqual([])
    const session = bridge.arm({ careerId: 'career-1', fixtureId: 'fixture-1' })
    const again = await hold(bridge.port, (client) => {
      client.write(
        `${[
          JSON.stringify({ type: 'hello', protocolVersion: 1, token: bridge.connectionToken() }),
          JSON.stringify({ type: 'match-start', eventId: 'c-start', sequence: 1, fixtureId: 'fixture-1', sessionToken: session.token }),
          JSON.stringify({
            type: 'match-cancel',
            eventId: 'c-cancel',
            sequence: 2,
            fixtureId: 'fixture-1',
            sessionToken: session.token,
            reason: 'left',
          }),
        ].join('\n')}\n`,
      )
    })
    await pause()
    expect(seen).toEqual(['cancelled'])
    again.end()
    await bridge.stop()
  })

  it('arms over the open socket and refuses an expired, dropped, or inconsistent result', async () => {
    const seen: string[] = []
    const audits: string[] = []
    let clock = 1_000
    const bridge = await startCareerBridge({
      port: 0,
      now: () => clock,
      sessionMs: 50,
      onAudit: (event) => audits.push(event.kind),
      onTerminal: (event) => seen.push(event.outcome.status),
    })
    const incoming: Buffer[] = []
    const socket = await hold(bridge.port, (client) => {
      client.on('data', (chunk) => incoming.push(chunk))
      client.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: bridge.connectionToken() })}\n`)
    })
    await pause()
    const session = bridge.arm({ careerId: 'career-1', fixtureId: 'fixture-1', playerName: 'Atow.' })
    await pause()
    const armedText = Buffer.concat(incoming).toString('utf8')
    expect(armedText).toContain('"type":"match-arm"')
    expect(armedText).toContain('"playerName":"Atow."')
    expect(JSON.stringify(bridge.health())).not.toContain(session.token)
    expect(JSON.stringify(bridge.health())).not.toContain(bridge.connectionToken())
    clock += 100
    socket.write(
      `${JSON.stringify({ type: 'match-start', eventId: 'late', sequence: 1, fixtureId: 'fixture-1', sessionToken: session.token })}\n`,
    )
    await pause()
    expect(audits).toContain('session_expired')
    expect(seen).toEqual([])
    socket.destroy()
    await bridge.stop()

    const live: string[] = []
    const notes: string[] = []
    const next = await startCareerBridge({
      port: 0,
      onAudit: (event) => notes.push(`${event.kind}:${event.detail}`),
      onTerminal: (event) => live.push(event.outcome.status),
    })
    const active = await hold(next.port, (client) => {
      client.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: next.connectionToken() })}\n`)
    })
    await pause()
    const match = next.arm({ careerId: 'career-1', fixtureId: 'fixture-1', playerName: 'Atow.' })
    active.write(
      `${JSON.stringify({ type: 'match-start', eventId: 'drop-start', sequence: 1, fixtureId: 'fixture-1', sessionToken: match.token })}\n`,
    )
    await pause()
    active.destroy()
    await pause()
    expect(live).toEqual([])
    expect(notes.some((item) => item.startsWith('incomplete'))).toBe(true)
    const retry = await hold(next.port, (client) => {
      client.write(`${JSON.stringify({ type: 'hello', protocolVersion: 1, token: next.connectionToken() })}\n`)
    })
    await pause()
    retry.write(
      `${[
        JSON.stringify({ type: 'match-start', eventId: 'bad-start', sequence: 1, fixtureId: 'fixture-1', sessionToken: match.token }),
        JSON.stringify({
          type: 'match-result',
          eventId: 'bad-stats',
          sequence: 2,
          fixtureId: 'fixture-1',
          sessionToken: match.token,
          yourScore: 3,
          opponentScore: 1,
          players: players.map((player) => ({ ...player, goals: 0, shots: 0 })),
        }),
      ].join('\n')}\n`,
    )
    await pause()
    expect(live).toEqual([])
    expect(notes.some((item) => item.startsWith('unsupported_stats'))).toBe(true)
    expect(next.health().lastError).toMatch(/goals|statistics|Shots/)
    retry.end()
    await next.stop()
  })
})
