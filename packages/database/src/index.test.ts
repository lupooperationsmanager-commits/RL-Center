import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mockCancelScript, mockMatchScript, sealMatchWitness } from '@rl-center/bridge-protocol'
import { STARTING_TEAM_CASH_CENTS, STARTING_TRANSFER_BUDGET_CENTS } from '@rl-center/domain'
import { addDays, addMonths, developmentGain, expectedMonthlyCents } from '@rl-center/domain'
import {
  accountBalances,
  advanceCareerDay,
  askCeo,
  assignEditorPlayer,
  cancelMockBridge,
  createCareer,
  createCareerFromEditor,
  createEditorClub,
  createEditorPlayer,
  deleteCareer,
  developStarters,
  listCareerEvents,
  listConversations,
  listPersonHistory,
  replyToChat,
  runTraining,
  searchMarket,
  setDevelopmentSpeed,
  setTactic,
  signTransfer,
  ensureSquad,
  getCarPreset,
  getCareer,
  getSetting,
  hireStaff,
  journalLines,
  ledgerBalances,
  listBoardDecisions,
  listCareers,
  listEditorClubs,
  listEditorPlayers,
  listFixtures,
  listContracts,
  listPayments,
  listPeople,
  listSeasons,
  listStandingHistory,
  listStandings,
  listTrophies,
  offerContract,
  replaceEditorClub,
  updateEditorPlayer,
  recordExpectation,
  openDatabase,
  requestOwnContract,
  respondToContract,
  runMockBridge,
  rolloverSeason,
  setCarPreset,
  setPersonOvr,
  setPortraitPath,
  setSetting,
  setStarter,
  acceptPluginEvent,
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
    const wages = () => accountBalances(db, career.id).find((row) => row.personId === person.id)?.balanceCents
    const controller = () => accountBalances(db, career.id).find((row) => row.kind === 'player_cash' && row.personId === null)?.balanceCents
    expect(teamCash()).toBe(STARTING_TEAM_CASH_CENTS - paid)
    expect(wages()).toBe(500_000 + ask * 2)
    expect(controller()).toBe(0)
    expect(accountBalances(db, career.id).find((row) => row.personId === other.id)?.balanceCents).toBe(0)
    expect(payments.filter((item) => item.kind === 'salary' && item.status === 'completed').every((item) => item.amountCents === ask)).toBe(true)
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
    const createdAccount = accountBalances(db, career.id).find((row) => row.personId === created.id)
    expect(createdAccount?.balanceCents).toBeGreaterThan(0)
    expect(accountBalances(db, career.id).find((row) => row.personId === imported.id)?.balanceCents).toBe(0)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
  })

  it('pays a coach and a second player into their own accounts', () => {
    const db = tempDb()
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    const [first, second] = listPeople(db, career.id).filter((person) => person.kind === 'imported')
    if (!first || !second) throw new Error('missing players')
    const coach = hireStaff(db, career.id, 'Bench Coach')
    const terms = (monthly: number) => ({
      months: 1,
      monthlySalaryCents: monthly,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    offerContract(db, career.id, first.id, terms(expectedMonthlyCents(first.ovr, first.potential)))
    offerContract(db, career.id, second.id, terms(expectedMonthlyCents(second.ovr, second.potential)))
    offerContract(db, career.id, coach.id, terms(800_000))
    settleDue(db, career.id)
    const balance = (personId: string) => accountBalances(db, career.id).find((row) => row.personId === personId)?.balanceCents
    expect(balance(first.id)).toBe(expectedMonthlyCents(first.ovr, first.potential))
    expect(balance(second.id)).toBe(expectedMonthlyCents(second.ovr, second.potential))
    expect(balance(coach.id)).toBe(800_000)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'player_cash')?.balanceCents).toBe(0)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'staff_cash')?.balanceCents).toBe(0)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    settleDue(db, career.id)
    expect(balance(first.id)).toBe(expectedMonthlyCents(first.ovr, first.potential))
  })

  it('moves a wage that was credited to the controller onto the contracted person', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    const person = listPeople(db, career.id).find((item) => item.kind === 'imported')
    if (!person) throw new Error('missing player')
    const contract = offerContract(db, career.id, person.id, {
      months: 1,
      monthlySalaryCents: expectedMonthlyCents(person.ovr, person.potential),
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    const paymentId = 'misdirected-wage'
    db.prepare(
      `INSERT INTO scheduled_payments (id, career_id, contract_id, person_id, kind, due_on, amount_cents, status)
       VALUES (?, ?, ?, ?, 'salary', ?, 123_400, 'completed')`,
    ).run(paymentId, career.id, contract.id, person.id, career.currentDay)
    const controller = accountBalances(db, career.id).find((row) => row.kind === 'player_cash')
    const teamCash = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')
    if (!controller || !teamCash) throw new Error('missing accounts')
    const entryId = 'misdirected-entry'
    db.prepare(`INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key) VALUES (?, ?, ?, ?, ?)`).run(
      entryId,
      career.id,
      career.currentDay,
      'salary for the wrong account',
      `payment:${paymentId}`,
    )
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, 0)`).run(
      'misdirected-debit',
      entryId,
      controller.id,
      123_400,
    )
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, 0, ?)`).run(
      'misdirected-credit',
      entryId,
      teamCash.id,
      123_400,
    )
    const again = openDatabase(file)
    expect(accountBalances(again, career.id).find((row) => row.personId === person.id)?.balanceCents).toBe(123_400)
    expect(accountBalances(again, career.id).find((row) => row.kind === 'player_cash' && row.personId === null)?.balanceCents).toBe(0)
    expect(ledgerBalances(again).debitCents).toBe(ledgerBalances(again).creditCents)
    const third = openDatabase(file)
    expect(accountBalances(third, career.id).find((row) => row.personId === person.id)?.balanceCents).toBe(123_400)
  })

  it('crowns a simulated champion, pays the prize and bonus once, and keeps the old season', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    const person = listPeople(db, career.id).find((item) => item.kind === 'imported' && item.starterSlot !== null)
    if (!person) throw new Error('missing starter')
    const salary = expectedMonthlyCents(person.ovr, person.potential)
    offerContract(db, career.id, person.id, {
      months: 6,
      monthlySalaryCents: salary,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 250_000,
    })
    settleDue(db, career.id)
    for (const starter of listPeople(db, career.id).filter((item) => item.starterSlot !== null)) {
      setPersonOvr(db, career.id, starter.id, 99)
    }
    for (let step = 0; step < 12 && listTrophies(db, career.id).length === 0; step += 1) simulateNextFixture(db, career.id)
    const trophies = listTrophies(db, career.id)
    expect(trophies).toHaveLength(1)
    expect(trophies[0]?.teamId).toBe(career.teamId)
    expect(trophies[0]?.prizeCents).toBe(10_000_000)
    expect(trophies[0]?.provenance).toBe('career_simulated')
    expect(listSeasons(db, career.id).find((season) => season.status === 'active')?.stage).toBe('finished')
    expect(accountBalances(db, career.id).find((row) => row.personId === person.id)?.balanceCents).toBe(salary + 250_000)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(
      STARTING_TEAM_CASH_CENTS - salary - 250_000 + 10_000_000,
    )
    expect(accountBalances(db, career.id).find((row) => row.kind === 'prize_income')?.balanceCents).toBe(10_000_000)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    const cash = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    expect(() => simulateNextFixture(db, career.id)).toThrow(/scheduled/)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(cash)
    expect(listTrophies(db, career.id)).toHaveLength(1)
    const next = rolloverSeason(db, career.id)
    expect(next.number).toBe(2)
    expect(next.stage).toBe('group')
    expect(listStandingHistory(db, career.id).some((row) => row.teamId === career.teamId && row.played > 0)).toBe(true)
    expect(listStandings(db, career.id).every((row) => row.played === 0)).toBe(true)
    expect(listContracts(db, career.id).some((contract) => contract.personId === person.id && contract.status === 'active')).toBe(true)
    expect(listPeople(db, career.id).some((item) => item.displayName === person.displayName)).toBe(true)
    expect(() => rolloverSeason(db, career.id)).toThrow(/in progress/)
    const reopened = openDatabase(file)
    expect(listTrophies(reopened, career.id)).toHaveLength(1)
    expect(listStandingHistory(reopened, career.id).length).toBeGreaterThan(0)
    expect(listStandings(reopened, career.id).every((row) => row.played === 0)).toBe(true)
  })

  it('raises a starter rating after a win when potential allows it', () => {
    const db = tempDb()
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    const starter = listPeople(db, career.id).find((person) => person.starterSlot === 0)
    if (!starter) throw new Error('missing starter')
    const lowered = setPersonOvr(db, career.id, starter.id, 60)
    expect(lowered.potential).toBeGreaterThan(60)
    const gain = developmentGain(listPeople(db, career.id).find((person) => person.id === starter.id)?.traitConsistency ?? 50)
    developStarters(db, career.id)
    expect(listPeople(db, career.id).find((person) => person.id === starter.id)?.ovr).toBe(60)
    expect(listPeople(db, career.id).find((person) => person.id === starter.id)?.developmentPoints).toBe(gain)
    for (let step = 1; step < Math.ceil(4 / gain); step += 1) developStarters(db, career.id)
    expect(listPeople(db, career.id).find((person) => person.id === starter.id)?.ovr).toBe(61)
    setDevelopmentSpeed(db, career.id, 'fast')
    for (let step = 0; step < Math.ceil(2 / gain); step += 1) developStarters(db, career.id)
    expect(listPeople(db, career.id).find((person) => person.id === starter.id)?.ovr).toBe(62)
  })

  it('keeps a new club beside the old one and carries a custom player into a career', () => {
    const db = tempDb()
    const funds = {
      region: 'EU',
      league: 'RLCS',
      sheet: '2027 RLCS Kickoff',
      cashCents: 300_000_000,
      worthCents: 450_000_000,
    }
    const first = createEditorClub(db, { ...funds, name: 'Harbor', abbreviation: 'HBR' })
    const second = createEditorClub(db, { ...funds, name: 'Northline', abbreviation: 'NL' })
    expect(listEditorClubs(db).filter((club) => club.status === 'active')).toHaveLength(2)
    const player = createEditorPlayer(db, {
      clubId: second.id,
      displayName: 'Kite',
      country: 'France',
      ovr: 88,
      potential: 94,
      playstyle: 'striker',
      availability: 'active',
    })
    expect(player.attributes.shooting_accuracy).toBeGreaterThan(0)
    expect(player.ratingProvenance).toBe('user_selected')
    const moved = assignEditorPlayer(db, player.id, first.id)
    expect(moved.clubId).toBe(first.id)
    expect(listEditorPlayers(db, second.id)).toHaveLength(0)
    assignEditorPlayer(db, player.id, second.id)
    const retired = updateEditorPlayer(db, player.id, {
      displayName: 'Kite',
      country: 'France',
      ovr: 88,
      potential: 94,
      playstyle: 'striker',
      availability: 'retired',
    })
    expect(retired.clubId).toBeNull()
    expect(() => assignEditorPlayer(db, player.id, second.id)).toThrow(/returning/)
    updateEditorPlayer(db, player.id, {
      displayName: 'Kite',
      country: 'France',
      ovr: 88,
      potential: 94,
      playstyle: 'striker',
      availability: 'returning',
    })
    assignEditorPlayer(db, player.id, second.id)
    createEditorPlayer(db, {
      clubId: second.id,
      displayName: 'Puck',
      country: 'France',
      ovr: 76,
      potential: 84,
      playstyle: 'support',
      availability: 'active',
    })
    createEditorPlayer(db, {
      clubId: second.id,
      displayName: 'Reed',
      country: 'France',
      ovr: 74,
      potential: 82,
      playstyle: 'defensive_anchor',
      availability: 'active',
    })
    const source = {
      name: 'Gentle Mates',
      abbreviation: 'GM',
      region: 'EU',
      league: 'RLCS',
      sheet: '2027 RLCS Kickoff',
      teamId: 'rlcs:gentle-mates',
    }
    expect(() => replaceEditorClub(db, source, { ...funds, name: 'Mates Blue', abbreviation: 'MB' }, false)).toThrow(/confirmation/)
    replaceEditorClub(db, source, { ...funds, name: 'Mates Blue', abbreviation: 'MB' }, true)
    expect(source.name).toBe('Gentle Mates')
    expect(listEditorClubs(db).some((club) => club.status === 'archived' && club.name === 'Gentle Mates')).toBe(true)
    expect(listEditorClubs(db).filter((club) => club.name === 'Northline' && club.status === 'active')).toHaveLength(1)
    const career = createCareerFromEditor(
      db,
      {
        name: 'Northline save',
        role: 'general_manager',
        characterName: 'Lupo',
        country: 'France',
        sheet: '2027 RLCS Kickoff',
        teamId: `editor:${second.id}`,
        seriesLength: 'shortened',
        difficulty: 'professional',
        startingRating: null,
      },
      second.id,
      '2026-12-01T00:00:00.000Z',
      [{ team: 'Team Vitality', teamId: 'rlcs:team-vitality' }],
    )
    expect(getCareer(db, career.id)?.teamName).toBe('Northline')
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(300_000_000)
    const kite = listPeople(db, career.id).find((person) => person.displayName === 'Kite')
    expect(kite?.ovr).toBe(88)
    expect(kite?.potential).toBe(94)
    expect(kite?.starterSlot).toBe(0)
    expect(() =>
      createCareerFromEditor(
        db,
        {
          name: 'Second save',
          role: 'general_manager',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: `editor:${second.id}`,
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: null,
        },
        second.id,
      ),
    ).toThrow(/already signed/)
    const played = simulateNextFixture(db, career.id)
    const starters = listPeople(db, career.id).filter((person) => person.starterSlot !== null)
    expect(starters.reduce((sum, person) => sum + person.goals, 0)).toBe(played.yourScore)
    expect(starters.every((person) => person.shots >= person.goals && person.games === 1)).toBe(true)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
  })

  it('refuses a match until three starters are assigned', () => {
    const db = tempDb()
    const club = createEditorClub(db, {
      name: 'Short Side',
      abbreviation: 'SS',
      region: 'EU',
      league: 'RLCS',
      sheet: '2027 RLCS Kickoff',
      cashCents: 250_000_000,
      worthCents: 250_000_000,
    })
    createEditorPlayer(db, {
      clubId: club.id,
      displayName: 'Solo',
      country: 'France',
      ovr: 80,
      potential: 90,
      playstyle: 'balanced',
      availability: 'active',
    })
    const career = createCareerFromEditor(
      db,
      {
        name: 'Short save',
        role: 'general_manager',
        characterName: 'Lupo',
        country: 'France',
        sheet: '2027 RLCS Kickoff',
        teamId: `editor:${club.id}`,
        seriesLength: 'shortened',
        difficulty: 'professional',
        startingRating: null,
      },
      club.id,
      '2026-12-01T00:00:00.000Z',
      [{ team: 'Team Vitality', teamId: 'rlcs:team-vitality' }],
    )
    expect(() => simulateNextFixture(db, career.id)).toThrow(/three starters/)
    expect(listFixtures(db, career.id).every((fixture) => fixture.status === 'scheduled')).toBe(true)
  })

  it('signs a free agent onto the lineup and posts the due money once', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    const coachCareer = createCareer(
      db,
      { ...input, name: 'Coach save', role: 'head_coach', characterName: 'Ada', startingRating: null },
      team,
    )
    expect(setTactic(db, coachCareer.id, 'defensive').tactic).toBe('defensive')
    runTraining(db, coachCareer.id)
    expect(listPeople(db, coachCareer.id).filter((person) => person.starterSlot !== null).every((person) => person.developmentPoints >= 1 && person.developmentPoints <= 2)).toBe(true)
    expect(() => runTraining(db, coachCareer.id)).toThrow(/already ran/)
    expect(() => signTransfer(db, coachCareer.id, 'missing', {
      months: 6,
      monthlySalaryCents: 1_000_000,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })).toThrow(/cannot sign/)
    const sable = createEditorPlayer(db, {
      clubId: null,
      displayName: 'Sable',
      country: 'France',
      ovr: 80,
      potential: 88,
      playstyle: 'playmaker',
      availability: 'free_agent',
    })
    const found = searchMarket(db, career.id, { query: 'sab', minOvr: 80, playstyle: 'playmaker' })
    expect(found.map((player) => player.displayName)).toEqual(['Sable'])
    const before = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    const rejected = signTransfer(db, career.id, sable.id, {
      months: 6,
      monthlySalaryCents: 100,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(rejected.status).toBe('rejected')
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(before)
    const ask = expectedMonthlyCents(80, 88)
    const signed = signTransfer(db, career.id, sable.id, {
      months: 6,
      monthlySalaryCents: ask,
      signingBonusCents: 2_500_000,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(signed.status).toBe('signed')
    const person = listPeople(db, career.id).find((item) => item.displayName === 'Sable')
    expect(person?.starterSlot).not.toBeNull()
    expect(accountBalances(db, career.id).find((row) => row.personId === person?.id)?.balanceCents).toBe(ask + 2_500_000)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe((before ?? 0) - ask - 2_500_000)
    const salaries = listPayments(db, career.id).filter((payment) => payment.personId === person?.id && payment.kind === 'salary')
    expect(salaries).toHaveLength(6)
    expect(salaries[0]?.dueOn).toBe(career.currentDay)
    expect(salaries[0]?.status).toBe('completed')
    expect(salaries.slice(1).every((payment) => payment.status === 'scheduled' && payment.dueOn === addMonths(career.currentDay, salaries.indexOf(payment)))).toBe(true)
    const bonus = listPayments(db, career.id).find((payment) => payment.personId === person?.id && payment.kind === 'signing_bonus')
    expect(bonus?.dueOn).toBe(career.currentDay)
    expect(bonus?.status).toBe('completed')
    const cashAfter = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    settleDue(db, career.id)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(cashAfter)
    expect(listPersonHistory(db, career.id, person?.id ?? '').some((row) => row.kind === 'signed' && row.detail.includes(career.currentDay))).toBe(true)
    expect(listCareerEvents(db, career.id).filter((event) => event.kind === 'transfer')).toHaveLength(1)
    expect(listCareerEvents(db, career.id).filter((event) => event.kind === 'transfer')).toHaveLength(1)
    expect(() =>
      signTransfer(db, career.id, sable.id, {
        months: 6,
        monthlySalaryCents: ask,
        signingBonusCents: 0,
        transferFeeCents: 0,
        performanceBonusCents: 0,
        championshipBonusCents: 0,
      }),
    ).toThrow(/active club/)
    expect(ledgerBalances(db).debitCents).toBe(ledgerBalances(db).creditCents)
    const again = openDatabase(file)
    expect(listPeople(again, career.id).some((item) => item.displayName === 'Sable')).toBe(true)
  })

  it('keeps a transfer fee off the player account and leaves the second half scheduled', () => {
    const db = tempDb()
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team)
    const seller = createEditorClub(db, {
      name: 'Vendors',
      abbreviation: 'VND',
      region: 'EU',
      league: 'RLCS',
      sheet: '2027 RLCS Kickoff',
      cashCents: 100_000_000,
      worthCents: 100_000_000,
    })
    const quill = createEditorPlayer(db, {
      clubId: seller.id,
      displayName: 'Quill',
      country: 'France',
      ovr: 70,
      potential: 80,
      playstyle: 'support',
      availability: 'active',
    })
    const ask = expectedMonthlyCents(70, 80)
    const fee = 70 * 20_000
    const before = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents ?? 0
    const signed = signTransfer(db, career.id, quill.id, {
      months: 3,
      monthlySalaryCents: ask,
      signingBonusCents: 0,
      transferFeeCents: fee,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(signed.status).toBe('signed')
    const person = listPeople(db, career.id).find((item) => item.displayName === 'Quill')
    const firstHalf = Math.ceil(fee / 2)
    expect(accountBalances(db, career.id).find((row) => row.personId === person?.id)?.balanceCents).toBe(ask)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'transfer_expense')?.balanceCents).toBe(firstHalf)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(before - ask - firstHalf)
    const installments = listPayments(db, career.id).filter((payment) => payment.personId === person?.id && payment.kind === 'transfer_installment')
    expect(installments.map((payment) => payment.status)).toEqual(['completed', 'scheduled'])
    expect(installments[1]?.dueOn).toBe(addDays(career.currentDay, 35))
    settleDue(db, career.id)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(before - ask - firstHalf)
  })

  it('saves a playing-time reply, raises morale, and records a coach and board reaction', () => {
    const db = tempDb()
    const career = createCareer(db, { ...input, role: 'general_manager', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    const playerCareer = createCareer(db, input, team)
    const first = listConversations(db, career.id)
    expect(first).toHaveLength(3)
    const zenThread = first.find((thread) => thread.personName === 'zen')
    expect(zenThread?.messages[0]?.body).toMatch(/start the next match/)
    expect(listConversations(db, career.id)).toHaveLength(3)
    expect(listCareerEvents(db, career.id).filter((event) => event.headline.includes('asked to start'))).toHaveLength(0)
    const speaker = listPeople(db, career.id).find((person) => person.id === zenThread?.personId)
    expect(speaker?.displayName).toBe('zen')
    expect(speaker?.morale).toBe(70)
    const cash = accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents
    const saved = replyToChat(db, career.id, zenThread?.id ?? '', 'promise_start')
    expect(saved.status).toBe('resolved')
    expect(saved.messages.some((message) => message.body === 'You start the next match.')).toBe(true)
    expect(saved.messages.some((message) => message.senderKind === 'coach' && message.body.includes('saved the promise'))).toBe(true)
    const after = listPeople(db, career.id).find((person) => person.id === speaker?.id)
    expect(after?.morale).toBe(78)
    expect(after?.relationshipManagement).toBe(66)
    expect(after?.starterSlot).not.toBeNull()
    expect(getCareer(db, career.id)?.boardConfidence).toBe(70)
    expect(listBoardDecisions(db, career.id).some((decision) => decision.kind === 'playing_time' && decision.amountCents === 0 && decision.note.includes('playing-time promise'))).toBe(true)
    expect(accountBalances(db, career.id).find((row) => row.kind === 'team_cash')?.balanceCents).toBe(cash)
    expect(() => replyToChat(db, career.id, zenThread?.id ?? '', 'promise_start')).toThrow(/already saved/)
    expect(listCareerEvents(db, career.id).some((event) => event.headline.includes('promised'))).toBe(false)
    const playerThread = listConversations(db, playerCareer.id)[0]
    expect(() => replyToChat(db, playerCareer.id, playerThread?.id ?? '', 'promise_start')).toThrow(/cannot set the lineup/)
    expect(listCareerEvents(db, career.id).filter((event) => event.headline.includes('asked to start'))).toHaveLength(0)
    const sable = createEditorPlayer(db, {
      clubId: null,
      displayName: 'Sable',
      country: 'France',
      ovr: 80,
      potential: 88,
      playstyle: 'playmaker',
      availability: 'free_agent',
    })
    signTransfer(db, career.id, sable.id, {
      months: 6,
      monthlySalaryCents: expectedMonthlyCents(80, 88),
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(listPeople(db, career.id).find((person) => person.displayName === 'zen')?.starterSlot).toBeNull()
    simulateNextFixture(db, career.id)
    const benched = listPeople(db, career.id).find((person) => person.displayName === 'zen')
    expect(benched?.morale).toBe(68)
    expect(benched?.relationshipManagement).toBe(58)
    expect(getCareer(db, career.id)?.boardConfidence).toBe(66)
    expect(listCareerEvents(db, career.id).some((event) => event.headline.includes('was left out'))).toBe(false)
    simulateNextFixture(db, career.id)
    expect(listPeople(db, career.id).find((person) => person.displayName === 'zen')?.morale).toBe(68)
  })

  it('files a mock bridge result once and keeps a real player preset empty', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, input, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    const created = listPeople(db, career.id).find((person) => person.kind === 'created')
    const imported = listPeople(db, career.id).find((person) => person.kind === 'imported')
    if (!created || !imported) throw new Error('missing player')
    expect(getCarPreset(db, career.id, imported.id).provenance).toBe('unknown')
    expect(() =>
      setCarPreset(db, career.id, imported.id, { body: 'Fennec', paint: 'Blue', wheels: 'OEM', boost: 'Standard', trail: 'None', goalExplosion: 'Classic' }),
    ).toThrow(/will not invent/)
    expect(setStarter(db, career.id, created.id, 2).starterSlot).toBe(2)
    const preset = setCarPreset(db, career.id, created.id, {
      body: 'Fennec',
      paint: 'Black',
      wheels: 'Cristiano',
      boost: 'Standard',
      trail: 'None',
      goalExplosion: 'Classic',
    })
    expect(preset.forceTeamDecal).toBe(0)
    expect(preset.decal).toBe('')
    expect(preset.provenance).toBe('user_selected')
    const manager = createCareer(db, { ...input, name: 'Manager', role: 'general_manager', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    expect(() => runMockBridge(db, manager.id)).toThrow(/cannot file a played match/)
    const cancelled = cancelMockBridge(db, career.id)
    expect(cancelled.status).toBe('scheduled')
    expect(cancelled.yourScore).toBeNull()
    const played = runMockBridge(db, career.id)
    expect(played.resultSource).toBe('mock_bridge')
    expect(played.yourScore).toBe(3)
    expect(played.opponentScore).toBe(1)
    const lupo = listPeople(db, career.id).find((person) => person.displayName === 'Lupo')
    expect(lupo?.goals).toBe(1)
    expect(lupo?.shots).toBe(2)
    expect(listStandings(db, career.id).find((row) => row.teamId === career.teamId)?.points).toBe(3)
    expect(() => runMockBridge(db, career.id)).toThrow(/No scheduled match/)
    expect(listCareerEvents(db, career.id).some((event) => event.body.includes('Not a Rocket League match'))).toBe(true)
    recordExpectation(db, manager.id, listPeople(db, manager.id)[0].id, 'contract')
    const ask = expectedMonthlyCents(listPeople(db, manager.id)[0].ovr, listPeople(db, manager.id)[0].potential)
    offerContract(db, manager.id, listPeople(db, manager.id)[0].id, {
      months: 2,
      monthlySalaryCents: ask,
      signingBonusCents: 0,
      transferFeeCents: 0,
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    })
    expect(listBoardDecisions(db, manager.id).some((decision) => decision.kind === 'contract' && decision.status === 'kept')).toBe(true)
    const again = openDatabase(file)
    expect(listFixtures(again, career.id).find((fixture) => fixture.id === played.id)?.resultSource).toBe('mock_bridge')
    expect(listPeople(again, career.id).find((person) => person.displayName === 'Lupo')?.goals).toBe(1)
  })

  it('requires a witnessed match session and does not treat a DLL path as authorization', () => {
    const file = tempFile()
    const db = openDatabase(file)
    const career = createCareer(db, input, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    const fixture = listFixtures(db, career.id).find((item) => item.status === 'scheduled')
    if (!fixture) throw new Error('missing fixture')
    const connectionToken = 'rlcenterconnection01'
    const matchToken = 'rlcentermatchtoken1'
    const players = [
      { name: 'Atow.', goals: 1, assists: 1, saves: 1, shots: 2 },
      { name: 'Vatira', goals: 1, assists: 0, saves: 0, shots: 2 },
      { name: 'zen', goals: 1, assists: 0, saves: 0, shots: 2 },
    ]
    const withSession = (script: ReturnType<typeof mockMatchScript>) =>
      script.map((message) => (message.type === 'hello' || message.type === 'heartbeat' ? message : { ...message, sessionToken: matchToken }))
    const script = withSession(mockMatchScript({ token: connectionToken, fixtureId: fixture.id, yourScore: 3, opponentScore: 1, players, nonce: 'live' }))
    const wrongNames = withSession(
      mockMatchScript({
        token: connectionToken,
        fixtureId: fixture.id,
        yourScore: 3,
        opponentScore: 1,
        players: players.map((player, index) => ({ ...player, name: index === 0 ? 'Nobody' : player.name })),
        nonce: 'names',
      }),
    )
    expect(() => acceptPluginEvent(db, career.id, script, connectionToken, 'not-a-witness')).toThrow(/authenticated plugin/)
    expect(() => acceptPluginEvent(db, career.id, wrongNames, connectionToken, sealMatchWitness(matchToken))).toThrow(/not in the saved lineup/)
    expect(listCareerEvents(db, career.id).some((event) => event.body.includes('not in the saved lineup'))).toBe(true)
    expect(listFixtures(db, career.id).find((item) => item.id === fixture.id)?.yourScore).toBeNull()
    const cancelled = acceptPluginEvent(db, career.id, withSession(mockCancelScript(connectionToken, fixture.id, 'stop')), connectionToken, sealMatchWitness(matchToken))
    expect(cancelled.status).toBe('scheduled')
    expect(cancelled.yourScore).toBeNull()
    if (process.platform === 'win32') {
      const played = acceptPluginEvent(db, career.id, script, connectionToken, sealMatchWitness(matchToken))
      expect(played.resultSource).toBe('rocket_league')
      expect(() => acceptPluginEvent(db, career.id, script, connectionToken, sealMatchWitness(matchToken))).toThrow(/No scheduled match/)
    } else {
      expect(() => acceptPluginEvent(db, career.id, script, connectionToken, sealMatchWitness(matchToken))).toThrow(/not Windows/)
      expect(listFixtures(db, career.id).find((item) => item.id === fixture.id)?.yourScore).toBeNull()
      expect(listFixtures(db, career.id).find((item) => item.id === fixture.id)?.resultSource ?? null).toBeNull()
    }
    const again = openDatabase(file)
    const reopened = listFixtures(again, career.id).find((item) => item.id === fixture.id)
    expect(reopened?.status).toBe(process.platform === 'win32' ? 'simulated' : 'scheduled')
    const manager = createCareer(db, { ...input, name: 'Coach desk', role: 'head_coach', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    expect(() => acceptPluginEvent(db, manager.id, script, connectionToken, sealMatchWitness(matchToken))).toThrow(/cannot file a played match/)
    const generalManager = createCareer(db, { ...input, name: 'Front office', role: 'general_manager', startingRating: null }, team, '2026-12-01T00:00:00.000Z', [
      { team: 'Team Vitality', teamId: 'rlcs:team-vitality' },
    ])
    expect(() => acceptPluginEvent(db, generalManager.id, script, connectionToken, sealMatchWitness(matchToken))).toThrow(/cannot file a played match/)
  })

  it('stores the launcher setting', () => {
    const db = tempDb()
    expect(getSetting(db, 'launcher')).toBeNull()
    setSetting(db, 'launcher', 'steam')
    expect(getSetting(db, 'launcher')).toBe('steam')
  })
})
