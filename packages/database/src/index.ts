import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  ATTRIBUTE_KEYS,
  CAREER_REFERENCE_DAY,
  STARTING_TEAM_CASH_CENTS,
  STARTING_TRANSFER_BUDGET_CENTS,
  STARTING_WAGE_BUDGET_WEEKLY_CENTS,
  addDays,
  attributesAround,
  canEditLineup,
  canEditPersonRating,
  estimateOvr,
  estimatePlaystyle,
  estimatePotential,
  parseCreateCareer,
  shiftAttributes,
  simulateScore,
  type AttributeKey,
  type CareerRole,
  type CreateCareerInput,
  type Difficulty,
  type PlayStyle,
  type SeriesLength,
} from '@rl-center/domain'

export type RosterTeam = {
  sheet: string
  league: string
  season: string
  event: string
  region: string
  team: string
  teamId: string
  players: string[]
  rosterStatus: string
  eventParticipation: string
}

export type CareerRecord = {
  id: string
  name: string
  role: CareerRole
  characterName: string
  country: string
  teamId: string
  teamName: string
  sheet: string
  league: string
  season: string
  event: string
  region: string
  players: string[]
  rosterStatus: string
  eventParticipation: string
  startingRating: number | null
  seriesLength: SeriesLength
  difficulty: Difficulty
  currentDay: string
  transferBudgetCents: number
  wageBudgetWeeklyCents: number
  createdAt: string
  updatedAt: string
}

export type AccountBalance = {
  id: string
  kind: 'team_cash' | 'player_cash' | 'owner_equity'
  name: string
  balanceCents: number
}

export type JournalLine = {
  entryId: string
  postedOn: string
  memo: string
  accountName: string
  debitCents: number
  creditCents: number
}

type CareerRow = {
  id: string
  name: string
  role: CareerRole
  character_name: string
  country: string
  team_id: string
  team_name: string
  sheet: string
  league: string
  season: string
  event: string
  region: string
  roster_json: string
  roster_status: string
  event_participation: string
  starting_rating: number | null
  series_length: SeriesLength
  difficulty: Difficulty
  current_day: string
  transfer_budget_cents: number
  wage_budget_weekly_cents: number
  created_at: string
  updated_at: string
}

export function openDatabase(filename: string): DatabaseSync {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys = ON;')
  migrate(db)
  return db
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS careers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      character_name TEXT NOT NULL,
      country TEXT NOT NULL,
      team_id TEXT NOT NULL,
      team_name TEXT NOT NULL,
      sheet TEXT NOT NULL,
      league TEXT NOT NULL,
      season TEXT NOT NULL,
      event TEXT NOT NULL,
      region TEXT NOT NULL,
      roster_json TEXT NOT NULL,
      roster_status TEXT NOT NULL,
      event_participation TEXT NOT NULL,
      starting_rating INTEGER,
      series_length TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      current_day TEXT NOT NULL,
      transfer_budget_cents INTEGER NOT NULL,
      wage_budget_weekly_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      posted_on TEXT NOT NULL,
      memo TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS journal_lines (
      id TEXT PRIMARY KEY,
      entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES accounts(id),
      debit_cents INTEGER NOT NULL CHECK (debit_cents >= 0),
      credit_cents INTEGER NOT NULL CHECK (credit_cents >= 0),
      CHECK ((debit_cents = 0) <> (credit_cents = 0))
    );
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      display_name TEXT NOT NULL,
      country TEXT,
      starter_slot INTEGER,
      ovr INTEGER NOT NULL,
      potential INTEGER NOT NULL,
      playstyle TEXT NOT NULL,
      rating_provenance TEXT NOT NULL,
      portrait_status TEXT NOT NULL,
      portrait_path TEXT,
      games INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      goals INTEGER NOT NULL DEFAULT 0,
      assists INTEGER NOT NULL DEFAULT 0,
      saves INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS person_attributes (
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      attribute_key TEXT NOT NULL,
      value INTEGER NOT NULL,
      PRIMARY KEY (person_id, attribute_key)
    );
    CREATE TABLE IF NOT EXISTS fixtures (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      match_day TEXT NOT NULL,
      opponent_name TEXT NOT NULL,
      opponent_team_id TEXT NOT NULL,
      status TEXT NOT NULL,
      your_score INTEGER,
      opponent_score INTEGER
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_on TEXT NOT NULL,
      kind TEXT NOT NULL
    );
  `)
  const existing = db.prepare('SELECT version FROM schema_migrations WHERE version = 1').get()
  if (!existing) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (1)').run()
  }
  const version2 = db.prepare('SELECT version FROM schema_migrations WHERE version = 2').get()
  if (!version2) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (2)').run()
  }
}

function mapCareer(row: CareerRow): CareerRecord {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    characterName: row.character_name,
    country: row.country,
    teamId: row.team_id,
    teamName: row.team_name,
    sheet: row.sheet,
    league: row.league,
    season: row.season,
    event: row.event,
    region: row.region,
    players: JSON.parse(row.roster_json) as string[],
    rosterStatus: row.roster_status,
    eventParticipation: row.event_participation,
    startingRating: row.starting_rating,
    seriesLength: row.series_length,
    difficulty: row.difficulty,
    currentDay: row.current_day,
    transferBudgetCents: row.transfer_budget_cents,
    wageBudgetWeeklyCents: row.wage_budget_weekly_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listCareers(db: DatabaseSync): CareerRecord[] {
  const rows = db.prepare('SELECT * FROM careers ORDER BY updated_at DESC').all() as CareerRow[]
  return rows.map(mapCareer)
}

export function getCareer(db: DatabaseSync, id: string): CareerRecord | null {
  const row = db.prepare('SELECT * FROM careers WHERE id = ?').get(id) as CareerRow | undefined
  return row ? mapCareer(row) : null
}

export function createCareer(
  db: DatabaseSync,
  input: CreateCareerInput,
  team: RosterTeam,
  nowIso = new Date().toISOString(),
  otherTeams: Array<{ team: string; teamId: string }> = [],
): CareerRecord {
  const parsed = parseCreateCareer(input)
  if (parsed.teamId !== team.teamId || parsed.sheet !== team.sheet) {
    throw new Error('The selected team does not match the roster snapshot.')
  }
  const id = randomUUID()
  const day = CAREER_REFERENCE_DAY
  db.exec('BEGIN')
  try {
    db.prepare(
      `INSERT INTO careers (
        id, name, role, character_name, country, team_id, team_name, sheet, league, season, event,
        region, roster_json, roster_status, event_participation, starting_rating, series_length,
        difficulty, current_day, transfer_budget_cents, wage_budget_weekly_cents, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      parsed.name,
      parsed.role,
      parsed.characterName,
      parsed.country,
      team.teamId,
      team.team,
      team.sheet,
      team.league,
      team.season,
      team.event,
      team.region,
      JSON.stringify(team.players),
      team.rosterStatus,
      team.eventParticipation,
      parsed.startingRating,
      parsed.seriesLength,
      parsed.difficulty,
      day,
      STARTING_TRANSFER_BUDGET_CENTS,
      STARTING_WAGE_BUDGET_WEEKLY_CENTS,
      nowIso,
      nowIso,
    )
    const teamCash = randomUUID()
    const playerCash = randomUUID()
    const equity = randomUUID()
    const insertAccount = db.prepare(
      'INSERT INTO accounts (id, career_id, kind, name) VALUES (?, ?, ?, ?)',
    )
    insertAccount.run(teamCash, id, 'team_cash', `${team.team} team bank`)
    insertAccount.run(playerCash, id, 'player_cash', `${parsed.characterName} personal bank`)
    insertAccount.run(equity, id, 'owner_equity', 'Career-start equity')
    const entryId = randomUUID()
    db.prepare(
      `INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(entryId, id, day, 'Career-start cash', `career-start-cash:${id}`)
    const insertLine = db.prepare(
      `INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents)
       VALUES (?, ?, ?, ?, ?)`,
    )
    insertLine.run(randomUUID(), entryId, teamCash, STARTING_TEAM_CASH_CENTS, 0)
    insertLine.run(randomUUID(), entryId, equity, 0, STARTING_TEAM_CASH_CENTS)
    seedSquad(db, id, {
      role: parsed.role,
      characterName: parsed.characterName,
      country: parsed.country,
      startingRating: parsed.startingRating,
      players: team.players,
      currentDay: day,
      opponent: otherTeams[0] ?? null,
    })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const created = getCareer(db, id)
  if (!created) throw new Error('Career was not saved.')
  return created
}

export function deleteCareer(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM careers WHERE id = ?').run(id)
}

export function renameCareer(db: DatabaseSync, id: string, name: string, nowIso = new Date().toISOString()): CareerRecord {
  const trimmed = name.trim()
  if (trimmed.length < 1 || trimmed.length > 48) {
    throw new Error('Save name must be 1 to 48 characters.')
  }
  const result = db.prepare('UPDATE careers SET name = ?, updated_at = ? WHERE id = ?').run(trimmed, nowIso, id)
  if (Number(result.changes) !== 1) throw new Error('Career was not found.')
  const career = getCareer(db, id)
  if (!career) throw new Error('Career was not found.')
  return career
}

export function touchCareer(db: DatabaseSync, id: string, nowIso = new Date().toISOString()): CareerRecord {
  const result = db.prepare('UPDATE careers SET updated_at = ? WHERE id = ?').run(nowIso, id)
  if (Number(result.changes) !== 1) throw new Error('Career was not found.')
  const career = getCareer(db, id)
  if (!career) throw new Error('Career was not found.')
  return career
}

export function advanceCareerDay(db: DatabaseSync, id: string, nowIso = new Date().toISOString()): CareerRecord {
  const current = getCareer(db, id)
  if (!current) throw new Error('Career was not found.')
  const next = addDays(current.currentDay, 1)
  db.prepare('UPDATE careers SET current_day = ?, updated_at = ? WHERE id = ?').run(next, nowIso, id)
  const career = getCareer(db, id)
  if (!career) throw new Error('Career was not found.')
  return career
}

export function accountBalances(db: DatabaseSync, careerId: string): AccountBalance[] {
  const rows = db
    .prepare(
      `SELECT a.id, a.kind, a.name,
              COALESCE(SUM(l.debit_cents), 0) AS debit_cents,
              COALESCE(SUM(l.credit_cents), 0) AS credit_cents
       FROM accounts a
       LEFT JOIN journal_lines l ON l.account_id = a.id
       WHERE a.career_id = ?
       GROUP BY a.id
       ORDER BY a.kind`,
    )
    .all(careerId) as Array<{
    id: string
    kind: AccountBalance['kind']
    name: string
    debit_cents: number | bigint
    credit_cents: number | bigint
  }>
  return rows.map((row) => {
    const debit = Number(row.debit_cents)
    const credit = Number(row.credit_cents)
    const balance = row.kind === 'owner_equity' ? credit - debit : debit - credit
    return { id: row.id, kind: row.kind, name: row.name, balanceCents: balance }
  })
}

export function journalLines(db: DatabaseSync, careerId: string): JournalLine[] {
  const rows = db
    .prepare(
      `SELECT e.id AS entry_id, e.posted_on, e.memo, a.name AS account_name,
              l.debit_cents, l.credit_cents
       FROM journal_entries e
       JOIN journal_lines l ON l.entry_id = e.id
       JOIN accounts a ON a.id = l.account_id
       WHERE e.career_id = ?
       ORDER BY e.posted_on, e.id, l.id`,
    )
    .all(careerId) as Array<{
    entry_id: string
    posted_on: string
    memo: string
    account_name: string
    debit_cents: number | bigint
    credit_cents: number | bigint
  }>
  return rows.map((row) => ({
    entryId: row.entry_id,
    postedOn: row.posted_on,
    memo: row.memo,
    accountName: row.account_name,
    debitCents: Number(row.debit_cents),
    creditCents: Number(row.credit_cents),
  }))
}

export function ledgerBalances(db: DatabaseSync): { debitCents: number; creditCents: number } {
  const row = db
    .prepare('SELECT COALESCE(SUM(debit_cents), 0) AS debit_cents, COALESCE(SUM(credit_cents), 0) AS credit_cents FROM journal_lines')
    .get() as { debit_cents: number | bigint; credit_cents: number | bigint }
  return { debitCents: Number(row.debit_cents), creditCents: Number(row.credit_cents) }
}

export type PersonRecord = {
  id: string
  careerId: string
  kind: 'imported' | 'created'
  displayName: string
  country: string | null
  starterSlot: number | null
  ovr: number
  potential: number
  playstyle: PlayStyle
  ratingProvenance: 'rl_center_estimate' | 'user_selected' | 'user_edited'
  portraitStatus: 'missing' | 'user_upload'
  portraitPath: string | null
  games: number
  wins: number
  goals: number
  assists: number
  saves: number
  attributes: Record<AttributeKey, number>
}

export type FixtureRecord = {
  id: string
  careerId: string
  matchDay: string
  opponentName: string
  opponentTeamId: string
  status: 'scheduled' | 'simulated'
  yourScore: number | null
  opponentScore: number | null
}

export type NotificationRecord = {
  id: string
  careerId: string
  body: string
  createdOn: string
  kind: string
}

type PersonRow = {
  id: string
  career_id: string
  kind: 'imported' | 'created'
  display_name: string
  country: string | null
  starter_slot: number | null
  ovr: number
  potential: number
  playstyle: PlayStyle
  rating_provenance: PersonRecord['ratingProvenance']
  portrait_status: 'missing' | 'user_upload'
  portrait_path: string | null
  games: number
  wins: number
  goals: number
  assists: number
  saves: number
}

function writeAttributes(db: DatabaseSync, personId: string, attributes: Record<AttributeKey, number>): void {
  const statement = db.prepare(
    `INSERT INTO person_attributes (person_id, attribute_key, value) VALUES (?, ?, ?)
     ON CONFLICT(person_id, attribute_key) DO UPDATE SET value = excluded.value`,
  )
  for (const key of ATTRIBUTE_KEYS) statement.run(personId, key, attributes[key])
}

function readAttributes(db: DatabaseSync, personId: string): Record<AttributeKey, number> {
  const rows = db
    .prepare('SELECT attribute_key, value FROM person_attributes WHERE person_id = ?')
    .all(personId) as Array<{ attribute_key: AttributeKey; value: number }>
  const attributes = {} as Record<AttributeKey, number>
  for (const key of ATTRIBUTE_KEYS) {
    attributes[key] = rows.find((row) => row.attribute_key === key)?.value ?? 0
  }
  return attributes
}

function mapPerson(db: DatabaseSync, row: PersonRow): PersonRecord {
  return {
    id: row.id,
    careerId: row.career_id,
    kind: row.kind,
    displayName: row.display_name,
    country: row.country,
    starterSlot: row.starter_slot,
    ovr: row.ovr,
    potential: row.potential,
    playstyle: row.playstyle,
    ratingProvenance: row.rating_provenance,
    portraitStatus: row.portrait_status,
    portraitPath: row.portrait_path,
    games: row.games,
    wins: row.wins,
    goals: row.goals,
    assists: row.assists,
    saves: row.saves,
    attributes: readAttributes(db, row.id),
  }
}

function insertPerson(
  db: DatabaseSync,
  careerId: string,
  person: {
    kind: 'imported' | 'created'
    displayName: string
    country: string | null
    starterSlot: number | null
    ovr: number
    potential: number
    playstyle: PlayStyle
    ratingProvenance: PersonRecord['ratingProvenance']
  },
): void {
  const id = randomUUID()
  db.prepare(
    `INSERT INTO people (
      id, career_id, kind, display_name, country, starter_slot, ovr, potential, playstyle,
      rating_provenance, portrait_status, portrait_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'missing', NULL)`,
  ).run(
    id,
    careerId,
    person.kind,
    person.displayName,
    person.country,
    person.starterSlot,
    person.ovr,
    person.potential,
    person.playstyle,
    person.ratingProvenance,
  )
  writeAttributes(db, id, attributesAround(person.displayName, person.ovr))
}

function seedSquad(
  db: DatabaseSync,
  careerId: string,
  input: {
    role: CareerRole
    characterName: string
    country: string
    startingRating: number | null
    players: string[]
    currentDay: string
    opponent: { team: string; teamId: string } | null
  },
): void {
  input.players.forEach((name, index) => {
    const ovr = estimateOvr(name)
    insertPerson(db, careerId, {
      kind: 'imported',
      displayName: name,
      country: null,
      starterSlot: index < 3 ? index : null,
      ovr,
      potential: estimatePotential(name, ovr),
      playstyle: estimatePlaystyle(name),
      ratingProvenance: 'rl_center_estimate',
    })
  })
  if (input.startingRating !== null || input.role === 'road_to_champion' || input.role === 'gm_player') {
    const ovr = input.startingRating ?? 60
    insertPerson(db, careerId, {
      kind: 'created',
      displayName: input.characterName,
      country: input.country,
      starterSlot: null,
      ovr,
      potential: Math.min(99, ovr + 8),
      playstyle: 'balanced',
      ratingProvenance: 'user_selected',
    })
  }
  if (input.opponent) {
    db.prepare(
      `INSERT INTO fixtures (id, career_id, match_day, opponent_name, opponent_team_id, status, your_score, opponent_score)
       VALUES (?, ?, ?, ?, ?, 'scheduled', NULL, NULL)`,
    ).run(randomUUID(), careerId, addDays(input.currentDay, 3), input.opponent.team, input.opponent.teamId)
  }
}

export function ensureSquad(
  db: DatabaseSync,
  careerId: string,
  otherTeams: Array<{ team: string; teamId: string }> = [],
): void {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const count = db.prepare('SELECT COUNT(*) AS count FROM people WHERE career_id = ?').get(careerId) as { count: number }
  if (Number(count.count) === 0) {
    seedSquad(db, careerId, {
      role: career.role,
      characterName: career.characterName,
      country: career.country,
      startingRating: career.startingRating,
      players: career.players,
      currentDay: career.currentDay,
      opponent: null,
    })
  }
  const fixtures = db.prepare('SELECT COUNT(*) AS count FROM fixtures WHERE career_id = ?').get(careerId) as { count: number }
  if (Number(fixtures.count) === 0 && otherTeams[0]) {
    db.prepare(
      `INSERT INTO fixtures (id, career_id, match_day, opponent_name, opponent_team_id, status, your_score, opponent_score)
       VALUES (?, ?, ?, ?, ?, 'scheduled', NULL, NULL)`,
    ).run(randomUUID(), careerId, addDays(career.currentDay, 3), otherTeams[0].team, otherTeams[0].teamId)
  }
}

export function listPeople(db: DatabaseSync, careerId: string): PersonRecord[] {
  const rows = db
    .prepare('SELECT * FROM people WHERE career_id = ? ORDER BY starter_slot IS NULL, starter_slot, display_name')
    .all(careerId) as PersonRow[]
  return rows.map((row) => mapPerson(db, row))
}

export function getPerson(db: DatabaseSync, careerId: string, personId: string): PersonRecord | null {
  const row = db.prepare('SELECT * FROM people WHERE career_id = ? AND id = ?').get(careerId, personId) as PersonRow | undefined
  return row ? mapPerson(db, row) : null
}

export function setStarter(db: DatabaseSync, careerId: string, personId: string, slot: 0 | 1 | 2): PersonRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canEditLineup(career.role)) {
    throw new Error('This role can view the squad but cannot change the lineup.')
  }
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  db.prepare('UPDATE people SET starter_slot = NULL WHERE career_id = ? AND starter_slot = ?').run(careerId, slot)
  db.prepare('UPDATE people SET starter_slot = NULL WHERE id = ? AND starter_slot IS NOT NULL').run(personId)
  db.prepare('UPDATE people SET starter_slot = ? WHERE id = ?').run(slot, personId)
  const updated = getPerson(db, careerId, personId)
  if (!updated) throw new Error('Player was not found.')
  return updated
}

export function setPersonOvr(db: DatabaseSync, careerId: string, personId: string, ovr: number): PersonRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  if (!canEditPersonRating(career.role, person.kind === 'created')) {
    throw new Error('This role cannot edit that rating.')
  }
  if (!Number.isInteger(ovr) || ovr < 0 || ovr > 100) throw new Error('Rating must be an integer from 0 to 100.')
  const attributes = shiftAttributes(person.attributes, ovr - person.ovr)
  db.prepare(`UPDATE people SET ovr = ?, potential = CASE WHEN potential < ? THEN ? ELSE potential END, rating_provenance = 'user_edited' WHERE id = ?`).run(
    ovr,
    ovr,
    Math.min(99, ovr),
    personId,
  )
  writeAttributes(db, personId, attributes)
  const updated = getPerson(db, careerId, personId)
  if (!updated) throw new Error('Player was not found.')
  return updated
}

export function setPortraitPath(db: DatabaseSync, careerId: string, personId: string, relativePath: string): PersonRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  if (career.role === 'road_to_champion' && person.kind !== 'created') {
    throw new Error('A Road to Champion career can upload a photo only for the created player.')
  }
  db.prepare(`UPDATE people SET portrait_path = ?, portrait_status = 'user_upload' WHERE id = ?`).run(relativePath, personId)
  const updated = getPerson(db, careerId, personId)
  if (!updated) throw new Error('Player was not found.')
  return updated
}

export function listFixtures(db: DatabaseSync, careerId: string): FixtureRecord[] {
  const rows = db.prepare('SELECT * FROM fixtures WHERE career_id = ? ORDER BY match_day').all(careerId) as Array<{
    id: string
    career_id: string
    match_day: string
    opponent_name: string
    opponent_team_id: string
    status: 'scheduled' | 'simulated'
    your_score: number | null
    opponent_score: number | null
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    matchDay: row.match_day,
    opponentName: row.opponent_name,
    opponentTeamId: row.opponent_team_id,
    status: row.status,
    yourScore: row.your_score,
    opponentScore: row.opponent_score,
  }))
}

export function listNotifications(db: DatabaseSync, careerId: string): NotificationRecord[] {
  const rows = db.prepare('SELECT * FROM notifications WHERE career_id = ? ORDER BY created_on DESC').all(careerId) as Array<{
    id: string
    career_id: string
    body: string
    created_on: string
    kind: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    body: row.body,
    createdOn: row.created_on,
    kind: row.kind,
  }))
}

export function simulateNextFixture(db: DatabaseSync, careerId: string): FixtureRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled')
  if (!fixture) throw new Error('No scheduled match is saved.')
  const starters = listPeople(db, careerId).filter((person) => person.starterSlot !== null)
  const yourOvr = starters.length
    ? Math.round(starters.reduce((sum, person) => sum + person.ovr, 0) / starters.length)
    : 60
  const score = simulateScore(yourOvr, estimateOvr(fixture.opponentName), `${careerId}:${fixture.id}`)
  db.prepare(`UPDATE fixtures SET status = 'simulated', your_score = ?, opponent_score = ? WHERE id = ?`).run(
    score.yours,
    score.opponent,
    fixture.id,
  )
  const won = score.yours > score.opponent
  starters.forEach((person, index) => {
    const goals = index === 0 ? score.yours : 0
    db.prepare(
      'UPDATE people SET games = games + 1, wins = wins + ?, goals = goals + ?, assists = assists + ?, saves = saves + 1 WHERE id = ?',
    ).run(won ? 1 : 0, goals, index === 1 ? Math.min(score.yours, 1) : 0, person.id)
  })
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    careerId,
    `Simulated ${score.yours}-${score.opponent} against ${fixture.opponentName}. This was not a live Rocket League match.`,
    career.currentDay,
    'simulated_match',
  )
  const updated = listFixtures(db, careerId).find((item) => item.id === fixture.id)
  if (!updated) throw new Error('Match result was not saved.')
  return updated
}

export function getSetting(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setSetting(db: DatabaseSync, key: string, value: string): void {
  if (!/^[a-z0-9_.:-]{1,64}$/i.test(key)) throw new Error('Invalid setting.')
  if (value.length > 200) throw new Error('Setting value is too long.')
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value)
}
