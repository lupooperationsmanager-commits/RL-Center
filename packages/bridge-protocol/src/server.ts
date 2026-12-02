import { randomBytes } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import { reduceBridge, type BridgeMessage, type BridgeOutcome } from './index'

export type BridgeHealth = {
  listening: boolean
  address: '127.0.0.1'
  port: number
  phase: 'stopped' | 'listening' | 'match_ready' | 'authenticated' | 'match_active' | 'completed' | 'error'
  authenticated: boolean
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
 * The token is created here. Callers cannot supply one, and this object never logs it.
 */
export function startCareerBridge(input: {
  port?: number
  onTerminal: (event: { session: ArmedSession; messages: BridgeMessage[]; outcome: BridgeOutcome }) => void
}): Promise<CareerBridge> {
  if (input.port !== undefined && (!Number.isInteger(input.port) || input.port < 0 || input.port > 65535)) {
    return Promise.reject(new Error('The bridge port is not valid.'))
  }
  let armed: ArmedSession | null = null
  let messages: BridgeMessage[] = []
  let phase: BridgeHealth['phase'] = 'listening'
  let authenticated = false
  let lastError: string | null = null
  let current: Socket | null = null
  let terminal = false

  const health = (port: number): BridgeHealth => ({
    listening: true,
    address: '127.0.0.1',
    port,
    phase,
    authenticated,
    sessionId: armed?.sessionId ?? null,
    careerId: armed?.careerId ?? null,
    fixtureId: armed?.fixtureId ?? null,
    lastError,
  })

  const ingest = (socket: Socket, message: BridgeMessage) => {
    if (!armed || terminal) {
      lastError = terminal ? 'The session already finished.' : 'No career session is armed.'
      phase = 'error'
      socket.destroy()
      return
    }
    if ('fixtureId' in message && message.fixtureId !== armed.fixtureId) {
      lastError = 'The bridge named a different match. Nothing was written.'
      phase = 'error'
      return
    }
    messages.push(message)
    const outcome = reduceBridge(messages, armed.token)
    if (outcome.status === 'rejected') {
      messages.pop()
      lastError = outcome.reason
      phase = 'error'
      return
    }
    if (message.type === 'hello') {
      authenticated = true
      phase = 'authenticated'
      lastError = null
    }
    if (message.type === 'match-start') phase = 'match_active'
    if (message.type === 'heartbeat') lastError = null
    if (outcome.status === 'result' || outcome.status === 'cancelled') {
      terminal = true
      phase = outcome.status === 'result' ? 'completed' : 'error'
      const session = armed
      input.onTerminal({ session, messages: [...messages], outcome })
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
            ingest(socket, JSON.parse(trimmed) as BridgeMessage)
          } catch {
            lastError = 'The bridge received a message it could not read.'
            phase = 'error'
          }
        }
      })
      socket.on('close', () => {
        if (current === socket) current = null
        if (!terminal && armed && lastError === null) lastError = 'The plugin disconnected. The fixture was not changed.'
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
        arm(session) {
          armed = {
            token: randomBytes(24).toString('hex'),
            sessionId: randomBytes(16).toString('hex'),
            careerId: session.careerId,
            fixtureId: session.fixtureId,
          }
          messages = []
          authenticated = false
          terminal = false
          phase = 'match_ready'
          lastError = null
          return { ...armed }
        },
        disarm() {
          armed = null
          messages = []
          authenticated = false
          terminal = false
          phase = 'listening'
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
