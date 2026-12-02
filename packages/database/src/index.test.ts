import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { STARTING_TEAM_CASH_CENTS, STARTING_TRANSFER_BUDGET_CENTS } from '@rl-center/domain'
import { addDays, expectedMonthlyCents } from '@rl-center/domain'
import {
  accountBalances,
  advanceCareerDay,
  askCeo,
  createCareer,
  deleteCareer,
  ensureSquad,
  getCareer,
  getSetting,
  journalLines,
  ledgerBalances,
  listCareers,
  listPayments,
  listPeople,
  listStandings,
  offerContract,
  openDatabase,
  requestOwnContract,
  respondToContract,
  setPortraitPath,
  setSetting,
  setStarter,
  settleDue,
  simulateNextFixture,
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

function tempFile() {
  const dir = mkdtempSync(path.join(tmpdir(), 'rl-center-'))
  return path.join(dir, 'rl-center.sqlite')
}

function tempDb() {
  return openDatabase(tempFile())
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

  it('copies imported players, leaves the created player off the real lineup, and keeps the ledger balanced', () => {
    const db = tempDb()
    const career = createCareer(db, input, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Karmine Corp', teamId: 'rlcs:karmine-corp' },
    ])
    const people = listPeople(db, career.id)
    const imported = people.filter((person) => person.kind === 'imported')
    const created = people.find((person) => person.kind === 'created')
    expect(imported.map((person) => person.displayName)).toEqual(['Atow.', 'Vatira', 'zen'])
    expect(imported.every((person) => person.ratingProvenance === 'rl_center_estimate')).toBe(true)
    expect(imported.every((person) => person.country === null)).toBe(true)
    expect(Object.keys(imported[0].attributes)).toHaveLength(24)
    expect(created?.displayName).toBe('Lupo')
    expect(created?.starterSlot).toBeNull()
    expect(created?.ovr).toBe(60)
    expect(created?.ratingProvenance).toBe('user_selected')
    expect(() => setStarter(db, career.id, imported[0].id, 1)).toThrow(/lineup/)
    expect(() => setPortraitPath(db, career.id, imported[0].id, 'portraits/nope.png')).toThrow(/created player/)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    const result = simulateNextFixture(db, career.id)
    expect(result.status).toBe('simulated')
    expect(result.yourScore).not.toBeNull()
  })

  it('reloads a portrait path and backfills an older save that has no people rows', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    db.prepare('DELETE FROM people WHERE career_id = ?').run(career.id)
    ensureSquad(db, career.id, [{ team: 'Team Vitality', teamId: 'rlcs:team-vitality' }])
    const people = listPeople(db, career.id)
    expect(people.every((person) => person.kind === 'imported')).toBe(true)
    expect(setStarter(db, career.id, people[2].id, 0).starterSlot).toBe(0)
    const portrait = setPortraitPath(db, career.id, people[0].id, 'portraits/test.png')
    expect(portrait.portraitStatus).toBe('user_upload')
    expect(portrait.portraitPath).toBe('portraits/test.png')
    const again = openDatabase(file)
    expect(listPeople(again, career.id).find((person) => person.id === people[0].id)?.portraitPath).toBe('portraits/test.png')
  })

  it('pays a contract from day 1 through day 36 once, and keeps a budget increase off the cash account', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    const person = listPeople(db, career.id).find((item) => item.kind === 'imported')
    if (!person) throw new Error('missing player')
    const ask = expectedMonthlyCents(person.ovr, person.potential)
    expect(() =>
      offerContract(db, career.id, person.id, {
        months: 2,
        monthlySalaryCents: Math.round(ask * 0.5),
        signingBonusCents: 0,
        transferFeeCents: 0,
        performanceBonusCents: 0,
        championshipBonusCents: 0,
      }),
    ).not.toThrow()
    const rejected = listPayments(db, career.id)
    expect(rejected).toHaveLength(0)
    const other = listPeople(db, career.id).find((item) => item.id !== person.id && item.kind === 'imported')
    if (!other) throw new Error('missing teammate')
    const otherAsk = expectedMonthlyCents(other.ovr, other.potential)
    const countered = offerContract(db, career.id, other.id, {
      months: 2,
      monthlySalaryCents: Math.round(otherAsk * 0.8),
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(countered.negotiationStatus).toBe('countered')
    const signed = offerContract(db, career.id, person.id, {
      months: 2,
      monthlySalaryCents: ask,
      signingBonusCents: 500_000,
      transferFeeCents: 400_000,
      performanceBonusCents: 100_000,
      championshipBonusCents: 250_000,
    })
    expect(signed.status).toBe('active')
    settleDue(db, career.id)
    for (let step = 0; step < 35; step += 1) advanceCareerDay(db, career.id)
    expect(getCareer(db, career.id)?.currentDay).toBe(addDays('2026-12-01', 35))
    const payments = listPayments(db, career.id)
    expect(payments.filter((item) => item.status === 'completed')).toHaveLength(5)
    expect(payments.filter((item) => item.status === 'contingent')).toHaveLength(2)
    const paid = 500_000 + ask * 2 + 400_000
    const teamCash = () => accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    const playerCash = () => accountBalances(db, career.id).find((row) => row.kind === 'player_cash')?.balanceCents
    expect(teamCash()).toBe(STARTING_TEAM_CASH_CENTS - paid)
    expect(playerCash()).toBe(500_000 + ask * 2)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'transfer_expense')?.balanceCents).toBe(400_000)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    settleDue(db, career.id)
    expect(teamCash()).toBe(STARTING_TEAM_CASH_CENTS - paid)
    const again = openDatabase(file)
    expect(accountBalances(again, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(STARTING_TEAM_CASH_CENTS - paid)
    const beforeBudget = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    const budget = askCeo(db, career.id, 'budget', 100_000)
    expect(budget.status).toBe('approved')
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(beforeBudget)
    expect(getCareer(db, career.id)?.wageBudgetWeeklyCents).toBe(career.wageBudgetWeeklyCents + 100_000)
    const injection = askCeo(db, career.id, 'cash_injection', 50_000_000)
    expect(injection.status).toBe('approved')
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe((beforeBudget ?? 0) + 50_000_000)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    const table = listStandings(db, career.id)
    simulateNextFixture(db, career.id)
    const after = listStandings(db, career.id)
    expect(after.find((row) => row.teamId === career.teamId)?.played).toBe(1)
    expect((after.find((row) => row.teamId === career.teamId)?.points ?? 0) + (after.find((row) => row.teamId === 'rlcs:team-vitality')?.points ?? 0)).toBeGreaterThan(0)
    expect(table.find((row) => row.teamId === career.teamId)?.played).toBe(0)
    expect(() => offerContract(openDatabase(file), career.id, person.id, {
      months: 1,
      monthlySalaryCents: ask,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })).toThrow()
  })

  it('lets a Road to Champion player accept a personal offer and blocks a club offer', () => {
    const db = tempDb()
    const career = createCareer(db, input, team)
    const imported = listPeople(db, career.id).find((person) => person.kind === 'imported')
    const created = listPeople(db, career.id).find((person) => person.kind === 'created')
    if (!imported || !created) throw new Error('missing people')
    expect(() =>
      offerContract(db, career.id, imported.id, {
        months: 3,
        monthlySalaryCents: 1_000_000,
        signingBonusCents: 0,
        transferFeeCents: 0,
        performanceBonusCents: 0,
        championshipBonusCents: 0,
      }),
    ).toThrow(/club contracts/)
    const offer = requestOwnContract(db, career.id)
    expect(offer.personId).toBe(created.id)
    expect(offer.status).toBe('offered')
    const accepted = respondToContract(db, career.id, offer.id, 'accept')
    expect(accepted.status).toBe('active')
    expect(listPayments(db, career.id).every((payment) => payment.status !== 'completed')).toBe(true)
    settleDue(db, career.id)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'player_cash')?.balanceCents).toBeGreaterThan(0)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
  })

  it('stores the launcher setting', () => {
    const db = tempDb()
    expect(getSetting(db, 'launcher')).toBeNull()
    setSetting(db, 'launcher', 'steam')
    expect(getSetting(db, 'launcher')).toBe('steam')
  })
})
