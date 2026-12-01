import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  CAREER_REFERENCE_DAY,
  STARTING_TEAM_CASH_CENTS,
  STARTING_TRANSFER_BUDGET_CENTS,
  STARTING_WAGE_BUDGET_WEEKLY_CENTS,
  addDays,
  parseCreateCareer,
  type CareerRole,
  type CreateCareerInput,
  type Difficulty,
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
  `)
  const existing = db.prepare('SELECT version FROM schema_migrations WHERE version = 1').get()
  if (!existing) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (1)').run()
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
