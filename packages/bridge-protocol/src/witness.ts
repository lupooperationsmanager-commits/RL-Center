import { randomBytes } from 'node:crypto'

export type SealedWitness = {
  platform: NodeJS.Platform
  matchToken: string
  connectionAuthenticated: true
  matchArmed: true
  sawMatchStart: true
}

const sealed = new Map<string, SealedWitness>()

/**
 * Called by the loopback server after it has already accepted hello, an armed match, and match-start.
 * The renderer cannot create this id.
 */
export function sealMatchWitness(matchToken: string): string {
  const id = randomBytes(16).toString('hex')
  sealed.set(id, {
    platform: process.platform,
    matchToken,
    connectionAuthenticated: true,
    matchArmed: true,
    sawMatchStart: true,
  })
  return id
}

export function consumeMatchWitness(id: string): SealedWitness | null {
  const found = sealed.get(id)
  if (!found) return null
  sealed.delete(id)
  return found
}
