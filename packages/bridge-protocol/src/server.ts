import { randomBytes } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import { reduceBridge, type BridgeMessage, type BridgeOutcome } from './index'
import { MATCH_SESSION_MS, PROTOCOL_VERSION } from './version'
import { sealMatchWitness } from './witness'

export type BridgeHealth = {
  listening: boolean
  address: '127.0.0.1'
  port: number
  phase: 'stopped' | 'listening' | 'match_ready' | 'authenticated' | 'match_active' | 'completed' | 'error'
  authenticated: boolean
  pluginLoaded: boolean
  matchSessionReady: boolean
  sessionId: string | null
  careerId: string | null
  fixtureId: string | null
  lastError: string | null
}

export type BridgeAudit = {
  careerId: string
  fixtureId: string
  kind: 'incomplete' | 'session_expired' | 'duplicate' | 'unsupported_stats' | 'disconnected'
  detail: string
}

export type ArmedSession = {
  token: string
  sessionId: string
  careerId: string
  fixtureId: string
  playerName: string
  armedAt: number
  expiresAt: number
}

export type CareerBridge = {
  port: number
  connectionToken: () => string
  arm: (input: { careerId: string; fixtureId: string; playerName?: string }) => ArmedSession
  disarm: () => void
  health: () => BridgeHealth
  stop: () => Promise<void>
}

function isLoopback(address: string): boolean {
  return address === '127.0.0.1' || address === '::ffff:127.0.0.1' || address === '::1'
}

/**
 * Loopback listener for rlcenter_career.dll.
 * The connection token is created at startup. A match token is created only when a match is armed.
 * Neither token is included in health() or audit text.
 */
export function startCareerBridge(input: {
  port?: number
  now?: () => number
  sessionMs?: number
  onAudit?: (event: BridgeAudit) => void
  onTerminal: (event: { session: ArmedSession; messages: BridgeMessage[]; outcome: BridgeOutcome; witnessId: string }) => void
}): Promise<CareerBridge> {
  if (input.port !== undefined && (!Number.isInteger(input.port) || input.port < 0 || input.port > 65535)) {
    return Promise.reject(new Error('The bridge port is not valid.'))
  }
  const now = input.now ?? Date.now
  const sessionMs = input.sessionMs ?? MATCH_SESSION_MS
  const connectionToken = randomBytes(24).toString('hex')
  let armed: ArmedSession | null = null
  let messages: BridgeMessage[] = []
  let phase: BridgeHealth['phase'] = 'listening'
  let authenticated = false
  let lastError: string | null = null
  let current: Socket | null = null
  let terminal = false
  let settled = false

  const loaded = () => authenticated && current !== null && !current.destroyed
  const sessionOpen = () => Boolean(armed) && !terminal && !settled && now() <= (armed?.expiresAt ?? 0)

  const health = (port: number): BridgeHealth => ({
    listening: true,
    address: '127.0.0.1',
    port,
    phase,
    authenticated,
    pluginLoaded: loaded(),
    matchSessionReady: sessionOpen(),
    sessionId: sessionOpen() ? armed?.sessionId ?? null : null,
    careerId: armed?.careerId ?? null,
    fixtureId: armed?.fixtureId ?? null,
    lastError,
  })

  const audit = (kind: BridgeAudit['kind'], detail: string) => {
    if (!armed) return
    input.onAudit?.({ careerId: armed.careerId, fixtureId: armed.fixtureId, kind, detail })
  }

  const ingest = (message: BridgeMessage) => {
    if (message.type === 'hello') {
      if (message.protocolVersion !== PROTOCOL_VERSION || message.token !== connectionToken) {
        lastError = 'The plugin token was rejected.'
        phase = 'error'
        return
      }
      authenticated = true
      lastError = null
      if (settled) {
        phase = 'completed'
        return
      }
      messages = [message]
      terminal = false
      phase = sessionOpen() ? 'match_ready' : 'authenticated'
      return
    }
    if (!authenticated) {
      lastError = 'The plugin has not authenticated.'
      phase = 'error'
      return
    }
    if (terminal || settled) {
      lastError = 'The session already finished. The saved result was kept.'
      phase = 'error'
      if (message.type === 'match-result' || message.type === 'match-start') audit('duplicate', lastError)
      return
    }
    if (armed && now() > armed.expiresAt) {
      lastError = 'The match session expired. The fixture was not changed.'
      phase = 'error'
      audit('session_expired', lastError)
      return
    }
    if (message.type !== 'heartbeat' && !armed) {
      lastError = 'No match session is armed. The fixture was not changed.'
      phase = 'authenticated'
      return
    }
    if (armed && 'fixtureId' in message && message.fixtureId !== armed.fixtureId) {
      lastError = 'The bridge named a different match. Nothing was written.'
      phase = 'error'
      return
    }
    messages.push(message)
    const outcome = reduceBridge(messages, connectionToken, armed ? { matchToken: armed.token } : undefined)
    if (outcome.status === 'rejected') {
      messages.pop()
      lastError = outcome.reason
      phase = 'error'
      if (message.type === 'match-result' || message.type === 'match-update') audit('unsupported_stats', outcome.reason)
      return
    }
    if (message.type === 'match-start') phase = 'match_active'
    if (message.type === 'heartbeat') lastError = null
    if ((outcome.status === 'result' || outcome.status === 'cancelled') && armed) {
      const sawStart = messages.some((item) => item.type === 'match-start')
      if (!sawStart) {
        lastError = 'A result needs a match-start event. Nothing was written.'
        phase = 'error'
        return
      }
      terminal = true
      settled = outcome.status === 'result'
      phase = outcome.status === 'result' ? 'completed' : 'error'
      const session = armed
      const witnessId = sealMatchWitness(session.token)
      input.onTerminal({ session, messages: [...messages], outcome, witnessId })
    }
  }

  return new Promise((resolve, reject) => {
    const server: Server = createServer((socket) => {
      const remote = socket.remoteAddress ?? ''
      if (!isLoopback(remote)) {
        lastError = 'The bridge refused a non-local connection.'
        socket.destroy()
        return
      }
      if (current && !current.destroyed) {
        lastError = 'A plugin connection is already open.'
        socket.destroy()
        return
      }
      current = socket
      let buffer = ''
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8')
        if (buffer.length > 100_000) {
          buffer = ''
          lastError = 'The bridge received a message it could not read.'
          phase = 'error'
          socket.destroy()
          return
        }
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          try {
            ingest(JSON.parse(trimmed) as BridgeMessage)
          } catch {
            lastError = 'The bridge received a message it could not read.'
            phase = 'error'
          }
        }
      })
      socket.on('close', () => {
        if (current === socket) current = null
        authenticated = false
        if (terminal || settled || !armed) return
        const sawStart = messages.some((item) => item.type === 'match-start')
        lastError = sawStart
          ? 'The plugin disconnected before a result. The fixture was not changed.'
          : 'The plugin disconnected. The fixture was not changed.'
        audit(sawStart ? 'incomplete' : 'disconnected', lastError)
      })
    })
    server.on('error', (error: NodeJS.ErrnoException) => {
      if (!server.listening) reject(error)
      else lastError = error.code === 'EADDRINUSE' ? '127.0.0.1:27401 is already in use.' : 'The local bridge stopped.'
    })
    server.listen(input.port ?? 0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('The bridge did not bind.'))
        return
      }
      const sendArm = (session: ArmedSession) => {
        if (!current || current.destroyed) return
        current.write(
          `${JSON.stringify({
            type: 'match-arm',
            sessionId: session.sessionId,
            fixtureId: session.fixtureId,
            token: session.token,
            careerId: session.careerId,
            playerName: session.playerName,
          })}\n`,
        )
      }
      resolve({
        port: address.port,
        connectionToken: () => connectionToken,
        arm(session) {
          const armedAt = now()
          armed = {
            token: randomBytes(24).toString('hex'),
            sessionId: randomBytes(16).toString('hex'),
            careerId: session.careerId,
            fixtureId: session.fixtureId,
            playerName: session.playerName ?? '',
            armedAt,
            expiresAt: armedAt + sessionMs,
          }
          messages = messages.filter((message) => message.type === 'hello')
          terminal = false
          settled = false
          phase = authenticated ? 'match_ready' : 'listening'
          lastError = null
          sendArm(armed)
          return { ...armed }
        },
        disarm() {
          armed = null
          messages = messages.filter((message) => message.type === 'hello')
          terminal = false
          settled = false
          phase = authenticated ? 'authenticated' : 'listening'
          lastError = null
        },
        health: () => health(address.port),
        stop: () =>
          new Promise((closeResolve) => {
            phase = 'stopped'
            server.close(() => closeResolve())
          }),
      })
    })
  })
}
