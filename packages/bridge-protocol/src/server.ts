import { createServer, type Server, type Socket } from 'node:net'
import { reduceBridge, type BridgeMessage, type BridgeOutcome } from './index'

/**
 * Authenticated localhost listener for a future rlcenter_career.dll.
 * It binds only to 127.0.0.1. The Electron app does not start it until Play Match is ready.
 */
export function startBridgeServer(input: { token: string; port?: number }): Promise<{
  port: number
  stop: () => Promise<void>
  done: Promise<BridgeOutcome>
}> {
  if (input.port !== undefined && (!Number.isInteger(input.port) || input.port < 0 || input.port > 65535)) {
    return Promise.reject(new Error('The bridge port is not valid.'))
  }
  const messages: BridgeMessage[] = []
  let settled = false
  let resolveDone: (outcome: BridgeOutcome) => void = () => {}
  const done = new Promise<BridgeOutcome>((resolve) => {
    resolveDone = resolve
  })
  const finish = (outcome: BridgeOutcome, socket?: Socket) => {
    if (settled) return
    settled = true
    resolveDone(outcome)
    socket?.destroy()
  }
  return new Promise((resolve, reject) => {
    const server: Server = createServer((socket) => {
      const remote = socket.remoteAddress ?? ''
      if (remote !== '127.0.0.1' && remote !== '::ffff:127.0.0.1') {
        finish({ status: 'rejected', reason: 'The bridge refused a non-local connection.' }, socket)
        return
      }
      let buffer = ''
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8')
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          let parsed: BridgeMessage
          try {
            parsed = JSON.parse(trimmed) as BridgeMessage
          } catch {
            finish({ status: 'rejected', reason: 'The bridge received a message it could not read.' }, socket)
            return
          }
          messages.push(parsed)
          const outcome = reduceBridge(messages, input.token)
          if (outcome.status !== 'pending') finish(outcome, socket)
        }
      })
      socket.on('end', () => {
        if (!settled) finish(reduceBridge(messages, input.token), socket)
      })
    })
    server.on('error', reject)
    server.listen(input.port ?? 0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('The bridge did not bind.'))
        return
      }
      resolve({
        port: address.port,
        done,
        stop: () =>
          new Promise((closeResolve) => {
            server.close(() => closeResolve())
          }),
      })
    })
  })
}
