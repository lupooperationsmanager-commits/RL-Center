import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { STARTING_TEAM_CASH_CENTS, STARTING_TRANSFER_BUDGET_CENTS } from '@rl-center/domain'
import {
  accountBalances,
  advanceCareerDay,
  createCareer,
  deleteCareer,
  getCareer,
  journalLines,
  ledgerBalances,
  listCareers,
  openDatabase,
  setSetting,
  getSetting,
  type RosterTeam,
} from './index'

const team: RosterTeam = {
  sheet: '2027 RLCS Kickoff',
  league: 'RLCS',
  season: '2027',
  event: 'Club Kick-Off',
  region: 'EU',
  team: 'Gentle Mates',
  teamId: 'rlcs:gentle-mates',
  players: ['Atow.', 'Vatira', 'zen'],
  rosterStatus: 'announced_or_reported',
  eventParticipation: 'partner',
}

const input = {
  name: 'Gentle Mates',
  role: 'road_to_champion',
  characterName: 'Lupo',
  country: 'France',
  sheet: team.sheet,
  teamId: team.teamId,
  seriesLength: 'shortened',
  difficulty: 'professional',
  startingRating: 60,
}

function tempDb() {
  const dir = mkdtempSync(path.join(tmpdir(), 'rl-center-'))
  return openDatabase(path.join(dir, 'rl-center.sqlite'))
}

describe('careers and ledger', () => {
  it('saves a career, copies the roster, and posts opening cash once', () => {
    const db = tempDb()
    const career = createCareer(db, input, team, '2026-12-01T00:00:00.000Z')
    expect(career.players).toEqual(['Atow.', 'Vatira', 'zen'])
    expect(career.startingRating).toBe(60)
    expect(career.currentDay).toBe('2026-12-01')
    expect(career.transferBudgetCents).toBe(STARTING_TRANSFER_BUDGET_CENTS)
    expect(listCareers(db)).toHaveLength(1)

    const balances = accountBalances(db, career.id)
    const teamCash = balances.find((row) => row.kind === 'team_cash')
    const playerCash = balances.find((row) => row.kind === 'player_cash')
    const equity = balances.find((row) => row.kind === 'owner_equity')
    expect(teamCash?.balanceCents).toBe(STARTING_TEAM_CASH_CENTS)
    expect(playerCash?.balanceCents).toBe(0)
    expect(equity?.balanceCents).toBe(STARTING_TEAM_CASH_CENTS)
    expect(ledgerBalances(db)).toEqual({
      debitCents: STARTING_TEAM_CASH_CENTS,
      creditCents: STARTING_TEAM_CASH_CENTS,
    })
    expect(journalLines(db, career.id)).toHaveLength(2)

    const next = advanceCareerDay(db, career.id, '2026-12-02T00:00:00.000Z')
    expect(next.currentDay).toBe('2026-12-02')
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(
      STARTING_TEAM_CASH_CENTS,
    )

    deleteCareer(db, career.id)
    expect(getCareer(db, career.id)).toBeNull()
    expect(listCareers(db)).toHaveLength(0)
    expect(ledgerBalances(db).debitCents).toBe(0)
  })

  it('does not give a coach a player rating', () => {
    const db = tempDb()
    const career = createCareer(
      db,
      { ...input, role: 'head_coach', startingRating: 90, characterName: 'Coach' },
      team,
    )
    expect(career.role).toBe('head_coach')
    expect(career.startingRating).toBeNull()
  })

  it('stores the launcher setting', () => {
    const db = tempDb()
    expect(getSetting(db, 'launcher')).toBeNull()
    setSetting(db, 'launcher', 'steam')
    expect(getSetting(db, 'launcher')).toBe('steam')
  })
})
