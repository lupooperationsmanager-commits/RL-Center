import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

type Entry = { sheet: string; players: string[]; teamId: string; officialLogoPath: string }

const rosters = JSON.parse(
  readFileSync(path.join(process.cwd(), 'data/seed/rosters.json'), 'utf8'),
) as { entries: Entry[] }

describe('roster seed', () => {
  it('keeps the four snapshots at the source counts', () => {
    const count = (sheet: string) => rosters.entries.filter((entry) => entry.sheet === sheet).length
    expect(count('2026 RLCS Worlds')).toBe(20)
    expect(count('2026 CRL')).toBe(14)
    expect(count('2027 RLCS Kickoff')).toBe(24)
    expect(count('2027 CRL Pending')).toBe(16)
  })

  it('does not invent 2027 CRL players or official logos', () => {
    const pending = rosters.entries.filter((entry) => entry.sheet === '2027 CRL Pending')
    expect(pending.every((entry) => entry.players.length === 0)).toBe(true)
    expect(rosters.entries.every((entry) => entry.officialLogoPath === '')).toBe(true)
  })
})
