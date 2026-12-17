import { randomBytes } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import { PROTOCOL_VERSION, reduceBridge, type BridgeMessage, type BridgeOutcome } from './index'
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

export type ArmedSession = {
  token: string
  sessionId: string
  careerId: string
  fixtureId: string
}

export type CareerBridge = {
  port: number
  connectionToken: () => string
  arm: (input: { careerId: string; fixtureId: string }) => ArmedSession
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
 * Neither token is included in health().
 */
export function startCareerBridge(input: {
  port?: number
  onTerminal: (event: { session: ArmedSession; messages: BridgeMessage[]; outcome: BridgeOutcome; witnessId: string }) => void
}): Promise<CareerBridge> {
  if (input.port !== undefined && (!Number.isInteger(input.port) || input.port < 0 || input.port > 65535)) {
    return Promise.reject(new Error('The bridge port is not valid.'))
  }
  const connectionToken = randomBytes(24).toString('hex')
  let armed: ArmedSession | null = null
  let messages: BridgeMessage[] = []
  let phase: BridgeHealth['phase'] = 'listening'
  let authenticated = false
  let lastError: string | null = null
  let current: Socket | null = null
  let terminal = false

  const loaded = () => authenticated && current !== null && !current.destroyed

  const health = (port: number): BridgeHealth => ({
    listening: true,
    address: '127.0.0.1',
    port,
    phase,
    authenticated,
    pluginLoaded: loaded(),
    matchSessionReady: Boolean(armed) && !terminal,
    sessionId: armed?.sessionId ?? null,
    careerId: armed?.careerId ?? null,
    fixtureId: armed?.fixtureId ?? null,
    lastError,
  })

  const ingest = (socket: Socket, message: BridgeMessage) => {
    if (message.type === 'hello') {
      if (message.protocolVersion !== PROTOCOL_VERSION || message.token !== connectionToken) {
        lastError = 'The plugin token was rejected.'
        phase = 'error'
        return
      }
      authenticated = true
      messages = [message]
      terminal = false
      phase = armed ? 'match_ready' : 'authenticated'
      lastError = null
      return
    }
    if (!authenticated) {
      lastError = 'The plugin has not authenticated.'
      phase = 'error'
      return
    }
    if (terminal) {
      lastError = 'The session already finished.'
      phase = 'error'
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
      socket.on('error', () => { if (current === socket) lastError = 'The plugin connection stopped.' })
      socket.setEncoding('utf8')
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
            ingest(socket, JSON.parse(trimmed) as BridgeMessage)
          } catch {
            lastError = 'The bridge received a message it could not read.'
            phase = 'error'
          }
        }
      })
      socket.on('close', () => {
        if (current !== socket) return
        current = null
        authenticated = false
        if (!terminal && armed) lastError = 'The plugin disconnected. The fixture was not changed.'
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
      resolve({
        port: address.port,
        connectionToken: () => connectionToken,
        arm(session) {
          armed = {
            token: randomBytes(24).toString('hex'),
            sessionId: randomBytes(16).toString('hex'),
            careerId: session.careerId,
            fixtureId: session.fixtureId,
          }
          messages = messages.filter((message) => message.type === 'hello')
          terminal = false
          phase = authenticated ? 'match_ready' : 'listening'
          lastError = null
          if (current && !current.destroyed) {
            current.write(
              `${JSON.stringify({
                type: 'match-arm',
                sessionId: armed.sessionId,
                fixtureId: armed.fixtureId,
                token: armed.token,
                careerId: armed.careerId,
              })}\n`,
            )
          }
          return { ...armed }
        },
        disarm() {
          armed = null
          messages = messages.filter((message) => message.type === 'hello')
          terminal = false
          phase = authenticated ? 'authenticated' : 'listening'
          lastError = null
        },
        health: () => health(address.port),
        stop: () =>
          new Promise((closeResolve) => {
            phase = 'stopped'
            current?.destroy()
            server.close(() => closeResolve())
          }),
      })
    })
  })
}
