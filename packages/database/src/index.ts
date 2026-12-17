import { formatFor, addGame, decideGame, gamesFor, type Game } from './series'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  teamChemistry, moraleAdjustedChemistry,
  ATTRIBUTE_KEYS,
  CAREER_REFERENCE_DAY,
  PLAYSTYLES,
  STARTING_TEAM_CASH_CENTS,
  STARTING_TRANSFER_BUDGET_CENTS,
  STARTING_WAGE_BUDGET_WEEKLY_CENTS,
  CHAT_CHOICES,
  addDays,
  addMonths,
  adjustedAsk,
  attributesAround,
  chatChoiceEffect,
  clampRating,
  developmentGain,
  fictionalTraits,
  promiseOutcome,
  canEditLineup,
  canEditPersonRating,
  canOfferContract,
  canPlayMatch,
  canSetTactic,
  canSpendClubMoney,
  developmentSteps,
  estimateOvr,
  expectedMonthlyCents,
  hashName,
  isPlayerRole,
  judgeOffer,
  estimatePlaystyle,
  estimatePotential,
  parseCreateCareer,
  shiftAttributes,
  simulateScore,
  type AttributeKey,
  type CareerRole,
  type CreateCareerInput,
  type Difficulty,
  type DevelopmentSpeed,
  type PlayStyle,
  type SeriesLength,
} from '@rl-center/domain'
import { consumeMatchWitness, mockCancelScript, mockMatchScript, reduceBridge, type BridgeMessage } from '@rl-center/bridge-protocol'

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
  developmentSpeed: DevelopmentSpeed
  tactic: string
  boardConfidence: number
  createdAt: string
  updatedAt: string
}

export type AccountBalance = {
  id: string
  kind: 'team_cash' | 'player_cash' | 'staff_cash' | 'person_cash' | 'owner_equity' | 'transfer_expense' | 'prize_income'
  personId: string | null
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
  development_speed: DevelopmentSpeed | null
  tactic: string | null
  board_confidence: number | null
  created_at: string
  updated_at: string
}

export function openDatabase(filename: string): DatabaseSync {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  // One migration transaction prevents partially upgraded saves and repeated disk syncs.
  db.exec('BEGIN IMMEDIATE')
  try {
    migrate(db)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    db.close()
    throw error
  }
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
      name TEXT NOT NULL,
      person_id TEXT
    );
    CREATE TABLE IF NOT EXISTS seasons (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      number INTEGER NOT NULL,
      label TEXT NOT NULL,
      stage TEXT NOT NULL,
      status TEXT NOT NULL,
      champion_team_id TEXT,
      champion_name TEXT,
      prize_cents INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS trophies (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      season_id TEXT NOT NULL,
      competition TEXT NOT NULL,
      team_id TEXT NOT NULL,
      team_name TEXT NOT NULL,
      won_on TEXT NOT NULL,
      prize_cents INTEGER NOT NULL,
      provenance TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS standing_history (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL,
      season_id TEXT NOT NULL,
      season_number INTEGER NOT NULL,
      team_id TEXT NOT NULL,
      team_name TEXT NOT NULL,
      played INTEGER NOT NULL,
      wins INTEGER NOT NULL,
      draws INTEGER NOT NULL,
      losses INTEGER NOT NULL,
      goals_for INTEGER NOT NULL,
      goals_against INTEGER NOT NULL,
      points INTEGER NOT NULL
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
    CREATE TABLE IF NOT EXISTS contracts (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      negotiation_status TEXT NOT NULL,
      start_on TEXT NOT NULL,
      end_on TEXT NOT NULL,
      months INTEGER NOT NULL,
      monthly_salary_cents INTEGER NOT NULL,
      signing_bonus_cents INTEGER NOT NULL,
      transfer_fee_cents INTEGER NOT NULL,
      performance_bonus_cents INTEGER NOT NULL,
      championship_bonus_cents INTEGER NOT NULL,
      counter_monthly_cents INTEGER,
      created_on TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS scheduled_payments (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      contract_id TEXT NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      due_on TEXT,
      amount_cents INTEGER NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS standings (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      team_id TEXT NOT NULL,
      team_name TEXT NOT NULL,
      played INTEGER NOT NULL,
      wins INTEGER NOT NULL,
      draws INTEGER NOT NULL,
      losses INTEGER NOT NULL,
      goals_for INTEGER NOT NULL,
      goals_against INTEGER NOT NULL,
      points INTEGER NOT NULL,
      provenance TEXT NOT NULL,
      UNIQUE (career_id, team_id)
    );
    CREATE TABLE IF NOT EXISTS board_decisions (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      status TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      note TEXT NOT NULL,
      created_on TEXT NOT NULL,
      decided_on TEXT
    );
    CREATE TABLE IF NOT EXISTS editor_clubs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      abbreviation TEXT NOT NULL,
      region TEXT NOT NULL,
      league TEXT NOT NULL,
      sheet TEXT NOT NULL,
      source_team_id TEXT,
      status TEXT NOT NULL,
      logo_path TEXT,
      cash_cents INTEGER NOT NULL,
      worth_cents INTEGER NOT NULL,
      created_on TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS editor_players (
      id TEXT PRIMARY KEY,
      club_id TEXT,
      signed_career_id TEXT,
      display_name TEXT NOT NULL,
      country TEXT,
      ovr INTEGER NOT NULL,
      potential INTEGER NOT NULL,
      playstyle TEXT NOT NULL,
      attributes_json TEXT NOT NULL,
      availability TEXT NOT NULL,
      portrait_path TEXT,
      rating_provenance TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS editor_news (
      id TEXT PRIMARY KEY,
      created_on TEXT NOT NULL,
      headline TEXT NOT NULL,
      body TEXT NOT NULL,
      kind TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      topic TEXT NOT NULL,
      status TEXT NOT NULL,
      created_on TEXT NOT NULL,
      UNIQUE (career_id, topic)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      sender_kind TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_on TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS expectations (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      conversation_id TEXT,
      kind TEXT NOT NULL,
      status TEXT NOT NULL,
      promised_on TEXT NOT NULL,
      note TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS career_events (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      subject_id TEXT,
      headline TEXT NOT NULL,
      body TEXT NOT NULL,
      created_on TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS person_history (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      detail TEXT NOT NULL,
      recorded_on TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS plugin_events (
      id TEXT PRIMARY KEY,
      career_id TEXT NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
      fixture_id TEXT NOT NULL,
      event_id TEXT NOT NULL UNIQUE,
      sequence INTEGER NOT NULL,
      kind TEXT NOT NULL,
      source TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS car_presets (
      person_id TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      paint TEXT NOT NULL,
      wheels TEXT NOT NULL,
      boost TEXT NOT NULL,
      trail TEXT NOT NULL,
      goal_explosion TEXT NOT NULL,
      decal TEXT NOT NULL DEFAULT '',
      force_team_decal INTEGER NOT NULL DEFAULT 0 CHECK (force_team_decal = 0),
      provenance TEXT NOT NULL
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
  const version3 = db.prepare('SELECT version FROM schema_migrations WHERE version = 3').get()
  if (!version3) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (3)').run()
  }
  const version4 = db.prepare('SELECT version FROM schema_migrations WHERE version = 4').get()
  if (!version4) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (4)').run()
  }
  const version5 = db.prepare('SELECT version FROM schema_migrations WHERE version = 5').get()
  if (!version5) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (5)').run()
  }
  const version6 = db.prepare('SELECT version FROM schema_migrations WHERE version = 6').get()
  if (!version6) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (6)').run()
  }
  const version7 = db.prepare('SELECT version FROM schema_migrations WHERE version = 7').get()
  if (!version7) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (7)').run()
  }
  const version8 = db.prepare('SELECT version FROM schema_migrations WHERE version = 8').get()
  if (!version8) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (8)').run()
  }
  ensureColumn(db, 'careers', 'tour', 'ALTER TABLE careers ADD COLUMN tour INTEGER NOT NULL DEFAULT 0')
  ensureColumn(db, 'fixtures', 'archived_season', 'ALTER TABLE fixtures ADD COLUMN archived_season TEXT')
  db.exec(`CREATE TABLE IF NOT EXISTS series_games (
    fixture_id TEXT NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
    game_number INTEGER NOT NULL, us INTEGER NOT NULL, them INTEGER NOT NULL, source TEXT NOT NULL,
    PRIMARY KEY(fixture_id,game_number)
  )`)
  const version9 = db.prepare('SELECT version FROM schema_migrations WHERE version = 9').get()
  if (!version9) {
    db.prepare('INSERT INTO schema_migrations (version) VALUES (9)').run()
  }
  ensureColumn(db, 'accounts', 'person_id', 'ALTER TABLE accounts ADD COLUMN person_id TEXT')
  ensureColumn(db, 'people', 'shots', 'ALTER TABLE people ADD COLUMN shots INTEGER NOT NULL DEFAULT 0')
  ensureColumn(db, 'people', 'editor_player_id', 'ALTER TABLE people ADD COLUMN editor_player_id TEXT')
  ensureColumn(db, 'people', 'development_points', 'ALTER TABLE people ADD COLUMN development_points INTEGER NOT NULL DEFAULT 0')
  ensureColumn(db, 'careers', 'development_speed', `ALTER TABLE careers ADD COLUMN development_speed TEXT NOT NULL DEFAULT 'normal'`)
  ensureColumn(db, 'careers', 'tactic', `ALTER TABLE careers ADD COLUMN tactic TEXT NOT NULL DEFAULT 'balanced'`)
  ensureColumn(db, 'careers', 'board_confidence', 'ALTER TABLE careers ADD COLUMN board_confidence INTEGER NOT NULL DEFAULT 70')
  ensureColumn(db, 'people', 'morale', 'ALTER TABLE people ADD COLUMN morale INTEGER')
  ensureColumn(db, 'people', 'relationship_management', 'ALTER TABLE people ADD COLUMN relationship_management INTEGER')
  ensureColumn(db, 'people', 'ambition', 'ALTER TABLE people ADD COLUMN ambition INTEGER')
  ensureColumn(db, 'people', 'loyalty', 'ALTER TABLE people ADD COLUMN loyalty INTEGER')
  ensureColumn(db, 'people', 'professionalism', 'ALTER TABLE people ADD COLUMN professionalism INTEGER')
  ensureColumn(db, 'people', 'confidence', 'ALTER TABLE people ADD COLUMN confidence INTEGER')
  ensureColumn(db, 'people', 'adaptability', 'ALTER TABLE people ADD COLUMN adaptability INTEGER')
  ensureColumn(db, 'people', 'trait_consistency', 'ALTER TABLE people ADD COLUMN trait_consistency INTEGER')
  ensureColumn(db, 'fixtures', 'home_team_id', 'ALTER TABLE fixtures ADD COLUMN home_team_id TEXT')
  ensureColumn(db, 'fixtures', 'home_team_name', 'ALTER TABLE fixtures ADD COLUMN home_team_name TEXT')
  ensureColumn(db, 'fixtures', 'round', `ALTER TABLE fixtures ADD COLUMN round TEXT NOT NULL DEFAULT 'group'`)
  ensureColumn(db, 'fixtures', 'result_source', 'ALTER TABLE fixtures ADD COLUMN result_source TEXT')
  ensureColumn(db, 'car_presets', 'decal', "ALTER TABLE car_presets ADD COLUMN decal TEXT NOT NULL DEFAULT ''")
  repairFinanceAccounts(db)
  db.exec('INSERT OR IGNORE INTO schema_migrations (version) VALUES (10)')
}

function ensureColumn(db: DatabaseSync, table: string, column: string, statement: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (!columns.some((item) => item.name === column)) db.exec(statement)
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
    developmentSpeed: row.development_speed ?? 'normal',
    tactic: row.tactic ?? 'balanced',
    boardConfidence: row.board_confidence ?? 70,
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

export type PlayerBlueprint = {
  editorPlayerId: string | null
  displayName: string
  country: string | null
  ovr: number
  potential: number
  playstyle: PlayStyle
  attributes: Record<AttributeKey, number>
  portraitPath: string | null
}

export function createCareer(
  db: DatabaseSync,
  input: CreateCareerInput,
  team: RosterTeam,
  nowIso = new Date().toISOString(),
  otherTeams: Array<{ team: string; teamId: string; hasPlayers?: boolean }> = [],
  options: { openingCashCents?: number; blueprints?: PlayerBlueprint[]; tour?: boolean } = {},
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
    const openingCash = options.openingCashCents ?? STARTING_TEAM_CASH_CENTS
    if (!Number.isInteger(openingCash) || openingCash < 0) throw new Error('Starting funds must be a non-negative integer number of cents.')
    const teamCash = randomUUID()
    const playerCash = randomUUID()
    const equity = randomUUID()
    const insertAccount = db.prepare(
      'INSERT INTO accounts (id, career_id, kind, name) VALUES (?, ?, ?, ?)',
    )
    insertAccount.run(teamCash, id, 'team_cash', `${team.team} team bank`)
    insertAccount.run(playerCash, id, 'player_cash', `${parsed.characterName} personal bank`)
    insertAccount.run(randomUUID(), id, 'staff_cash', 'Staff bank')
    insertAccount.run(randomUUID(), id, 'prize_income', 'Championship prize income')
    insertAccount.run(equity, id, 'owner_equity', 'Career-start equity')
    insertAccount.run(randomUUID(), id, 'transfer_expense', 'Transfer and fee expense')
    const entryId = randomUUID()
    db.prepare(
      `INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(entryId, id, day, 'Career-start cash', `career-start-cash:${id}`)
    const insertLine = db.prepare(
      `INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents)
       VALUES (?, ?, ?, ?, ?)`,
    )
    insertLine.run(randomUUID(), entryId, teamCash, openingCash, 0)
    insertLine.run(randomUUID(), entryId, equity, 0, openingCash)
    seedSquad(db, id, {
      role: parsed.role,
      characterName: parsed.characterName,
      country: parsed.country,
      startingRating: parsed.startingRating,
      players: team.players,
      currentDay: day,
      opponent: otherTeams.find((item) => item.hasPlayers !== false) ?? null,
      blueprints: options.blueprints ?? [],
    })
    if (options.tour) {
      if (team.players.length < 3 || !otherTeams.some(t=>t.hasPlayers !== false)) throw new Error('Choose a roster with three players and a regional opponent.')
      db.prepare('UPDATE careers SET tour = 1 WHERE id = ?').run(id)
      if (isPlayerRole(parsed.role)) {
        if (team.players.some(name=>name.toLowerCase()===parsed.characterName.toLowerCase())) throw new Error('Choose a unique player name.')
        const created = listPeople(db,id).find(p=>p.kind==='created')
        if (!created) throw new Error('Created player missing.')
        setStarter(db,id,created.id,2)
      }
    }
    ensureCompetition(db, id, otherTeams)
    ensureSeason(db, id)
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
  db.exec('BEGIN')
  try {
    db.prepare('UPDATE careers SET current_day = ?, updated_at = ? WHERE id = ?').run(next, nowIso, id)
    settleDueUnlocked(db, id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const career = getCareer(db, id)
  if (!career) throw new Error('Career was not found.')
  return career
}

export function accountBalances(db: DatabaseSync, careerId: string): AccountBalance[] {
  const rows = db
    .prepare(
      `SELECT a.id, a.kind, a.name, a.person_id,
              COALESCE(SUM(l.debit_cents), 0) AS debit_cents,
              COALESCE(SUM(l.credit_cents), 0) AS credit_cents
       FROM accounts a
       LEFT JOIN journal_lines l ON l.account_id = a.id
       WHERE a.career_id = ?
       GROUP BY a.id
       ORDER BY a.kind, a.name`,
    )
    .all(careerId) as Array<{
    id: string
    kind: AccountBalance['kind']
    name: string
    person_id: string | null
    debit_cents: number | bigint
    credit_cents: number | bigint
  }>
  return rows.map((row) => {
    const debit = Number(row.debit_cents)
    const credit = Number(row.credit_cents)
    const creditNormal = row.kind === 'owner_equity' || row.kind === 'prize_income'
    const balance = creditNormal ? credit - debit : debit - credit
    return { id: row.id, kind: row.kind, name: row.name, personId: row.person_id, balanceCents: balance }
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
  kind: 'imported' | 'created' | 'staff'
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
  shots: number
  developmentPoints: number
  morale: number
  relationshipManagement: number
  ambition: number
  loyalty: number
  professionalism: number
  confidence: number
  adaptability: number
  traitConsistency: number
  attributes: Record<AttributeKey, number>
}

export type FixtureRecord = {
  id: string
  careerId: string
  matchDay: string
  opponentName: string
  opponentTeamId: string
  homeTeamId: string | null
  homeTeamName: string | null
  round: string
  status: 'scheduled' | 'simulated'
  yourScore: number | null
  opponentScore: number | null
  resultSource: string | null
  bestOf: number
  games: Game[]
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
  kind: 'imported' | 'created' | 'staff'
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
  shots: number
  development_points: number
  editor_player_id: string | null
  morale: number | null
  relationship_management: number | null
  ambition: number | null
  loyalty: number | null
  professionalism: number | null
  confidence: number | null
  adaptability: number | null
  trait_consistency: number | null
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

function hydrateTraits(db: DatabaseSync, row: PersonRow): PersonRow {
  if (row.ambition != null && row.morale != null && row.trait_consistency != null) return row
  const traits = fictionalTraits(row.display_name)
  const next = {
    morale: row.morale ?? 70,
    relationship_management: row.relationship_management ?? 60,
    ambition: row.ambition ?? traits.ambition,
    loyalty: row.loyalty ?? traits.loyalty,
    professionalism: row.professionalism ?? traits.professionalism,
    confidence: row.confidence ?? traits.confidence,
    adaptability: row.adaptability ?? traits.adaptability,
    trait_consistency: row.trait_consistency ?? traits.consistency,
  }
  db.prepare(
    `UPDATE people
     SET morale = ?, relationship_management = ?, ambition = ?, loyalty = ?, professionalism = ?, confidence = ?, adaptability = ?, trait_consistency = ?
     WHERE id = ?`,
  ).run(
    next.morale,
    next.relationship_management,
    next.ambition,
    next.loyalty,
    next.professionalism,
    next.confidence,
    next.adaptability,
    next.trait_consistency,
    row.id,
  )
  return { ...row, ...next }
}

function mapPerson(db: DatabaseSync, row: PersonRow): PersonRecord {
  const traits = hydrateTraits(db, row)
  return {
    id: traits.id,
    careerId: traits.career_id,
    kind: traits.kind,
    displayName: traits.display_name,
    country: traits.country,
    starterSlot: traits.starter_slot,
    ovr: traits.ovr,
    potential: traits.potential,
    playstyle: traits.playstyle,
    ratingProvenance: traits.rating_provenance,
    portraitStatus: traits.portrait_status,
    portraitPath: traits.portrait_path,
    games: traits.games,
    wins: traits.wins,
    goals: traits.goals,
    assists: traits.assists,
    saves: traits.saves,
    shots: traits.shots ?? 0,
    developmentPoints: traits.development_points ?? 0,
    morale: traits.morale ?? 70,
    relationshipManagement: traits.relationship_management ?? 60,
    ambition: traits.ambition ?? 50,
    loyalty: traits.loyalty ?? 50,
    professionalism: traits.professionalism ?? 50,
    confidence: traits.confidence ?? 50,
    adaptability: traits.adaptability ?? 50,
    traitConsistency: traits.trait_consistency ?? 50,
    attributes: readAttributes(db, traits.id),
  }
}

function insertPerson(
  db: DatabaseSync,
  careerId: string,
  person: {
    kind: 'imported' | 'created' | 'staff'
    displayName: string
    country: string | null
    starterSlot: number | null
    ovr: number
    potential: number
    playstyle: PlayStyle
    ratingProvenance: PersonRecord['ratingProvenance']
  },
): string {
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
  ensurePersonAccount(db, careerId, id, person.displayName, person.kind)
  return id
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
    blueprints?: PlayerBlueprint[]
  },
): void {
  input.players.forEach((name, index) => {
    const blueprint = input.blueprints?.find((item) => item.displayName === name)
    const ovr = blueprint?.ovr ?? estimateOvr(name)
    const id = insertPerson(db, careerId, {
      kind: 'imported',
      displayName: name,
      country: blueprint?.country ?? null,
      starterSlot: index < 3 ? index : null,
      ovr,
      potential: blueprint?.potential ?? estimatePotential(name, ovr),
      playstyle: blueprint?.playstyle ?? estimatePlaystyle(name),
      ratingProvenance: blueprint ? 'user_selected' : 'rl_center_estimate',
    })
    if (blueprint) {
      writeAttributes(db, id, blueprint.attributes)
      if (blueprint.portraitPath) {
        db.prepare(`UPDATE people SET portrait_path = ?, portrait_status = 'user_upload' WHERE id = ?`).run(blueprint.portraitPath, id)
      }
      if (blueprint.editorPlayerId) {
        db.prepare('UPDATE people SET editor_player_id = ? WHERE id = ?').run(blueprint.editorPlayerId, id)
      }
    }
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
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  if (career.role === 'road_to_champion') {
    if (person.kind !== 'created') throw new Error('This role can view the squad but cannot change the lineup.')
  } else if (!canEditLineup(career.role)) {
    throw new Error('This role can view the squad but cannot change the lineup.')
  }
  if (![0,1,2].includes(slot) || person.kind === 'staff') throw new Error('Choose a valid roster slot.')
  const current = listPeople(db,careerId).find(p=>p.starterSlot===slot)
  db.prepare('UPDATE people SET starter_slot = NULL WHERE career_id = ? AND starter_slot = ?').run(careerId, slot)
  db.prepare('UPDATE people SET starter_slot = ? WHERE id = ?').run(slot, personId)
  if (current && current.id !== personId && person.starterSlot !== null) {
    db.prepare('UPDATE people SET starter_slot = ? WHERE id = ?').run(person.starterSlot, current.id)
  }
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
  const tour = db.prepare('SELECT series_length FROM careers WHERE id=? AND tour=1').get(careerId) as {series_length: SeriesLength} | undefined
  const rows = db.prepare('SELECT * FROM fixtures WHERE career_id = ? AND archived_season IS NULL ORDER BY match_day, rowid').all(careerId) as Array<{
    id: string
    career_id: string
    match_day: string
    opponent_name: string
    opponent_team_id: string
    home_team_id: string | null
    home_team_name: string | null
    round: string | null
    status: 'scheduled' | 'simulated'
    your_score: number | null
    opponent_score: number | null
    result_source: string | null
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    matchDay: row.match_day,
    opponentName: row.opponent_name,
    opponentTeamId: row.opponent_team_id,
    homeTeamId: row.home_team_id,
    homeTeamName: row.home_team_name,
    round: row.round ?? 'group',
    status: row.status,
    yourScore: row.your_score,
    opponentScore: row.opponent_score,
    resultSource: row.result_source ?? null,
    bestOf: tour ? formatFor(tour.series_length, row.round ?? 'group') : 1,
    games: gamesFor(db,row.id),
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

function userPlays(fixture: FixtureRecord, career: CareerRecord): boolean {
  const home = fixture.homeTeamId ?? career.teamId
  return home === career.teamId || fixture.opponentTeamId === career.teamId
}

function finalizeSeries(db: DatabaseSync, career: CareerRecord, fixture: FixtureRecord, result: ReturnType<typeof addGame>) {
  if (!result.finished) return
  if (result.us > result.them) developStarters(db,career.id)
  settleKind(db,career,'training',()=>false)
  settlePlayingTime(db,career)
  const label = result.source === 'rocket_league' ? 'Rocket League' : result.source === 'mixed' ? 'Mixed series' : 'Simulation'
  const headline = label + ' · ' + career.teamName + ' ' + result.left + '–' + result.right + ' ' + fixture.opponentName
  const body = result.games.map((g,i)=>'G' + (i+1) + '  ' + g.us + '–' + g.them + (g.source==='simulated'?' SIM':' RL')).join('   /   ')
  recordMatch(db,career.id,career.teamId,career.teamName,fixture.opponentTeamId,fixture.opponentName,result.left,result.right)
  recordEvent(db,{careerId:career.id,kind:result.source==='rocket_league'?'rocket_league':'match',subjectId:fixture.id,headline,body,createdOn:career.currentDay,key:'match:'+fixture.id})
  db.prepare('INSERT INTO notifications (id,career_id,body,created_on,kind) VALUES (?,?,?,?,?)').run(randomUUID(),career.id,headline,career.currentDay,'in_universe_generated')
}

function matchDay(db: DatabaseSync, career: CareerRecord, fixture: FixtureRecord) {
  if (career.currentDay >= fixture.matchDay || !db.prepare('SELECT id FROM careers WHERE id=? AND tour=1').get(career.id)) return
  db.prepare('UPDATE careers SET current_day=?,updated_at=? WHERE id=?').run(fixture.matchDay,new Date().toISOString(),career.id)
  settleDueUnlocked(db,career.id)
  career.currentDay = fixture.matchDay
}

export function simulateNextFixture(db: DatabaseSync, careerId: string): FixtureRecord {
  db.exec('SAVEPOINT simulate_next')
  try {
    const result = simulateUnlocked(db,careerId)
    db.exec('RELEASE simulate_next')
    return result
  } catch (e) {
    db.exec('ROLLBACK TO simulate_next; RELEASE simulate_next')
    throw e
  }
}

function simulateUnlocked(db: DatabaseSync, careerId: string): FixtureRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const scheduled = listFixtures(db, careerId).filter((item) => item.status === 'scheduled')
  const fixture = scheduled.find((item) => userPlays(item, career)) ?? scheduled[0]
  if (!fixture) throw new Error('No scheduled match is saved.')
  if (userPlays(fixture, career)) assertThreeStarters(db, careerId)
  for (const earlier of scheduled) {
    if (earlier.id === fixture.id) break
    if (!userPlays(earlier, career)) resolveNeutral(db, career, earlier)
  }
  matchDay(db,career,fixture)
  if (userPlays(fixture, career)) resolveUserMatch(db, career, fixture)
  else resolveNeutral(db, career, fixture)
  advanceBracket(db, career)
  const updated = listFixtures(db, careerId).find((item) => item.id === fixture.id)
  if (!updated) throw new Error('Match result was not saved.')
  return updated
}

function awardUserStats(
  db: DatabaseSync,
  starters: PersonRecord[],
  yourScore: number,
  opponentScore: number,
  seed: string,
  won: boolean,
): void {
  if (starters.length === 0) return
  const goals = starters.map(() => 0)
  for (let goal = 0; goal < yourScore; goal += 1) goals[hashName(`${seed}:goal:${goal}`) % starters.length] += 1
  const assists = starters.map(() => 0)
  for (let goal = 0; goal < yourScore; goal += 1) {
    if (starters.length < 2 || hashName(`${seed}:assist-roll:${goal}`) % 2 === 0) continue
    const scorer = hashName(`${seed}:goal:${goal}`) % starters.length
    let index = hashName(`${seed}:assist:${goal}`) % starters.length
    if (index === scorer) index = (index + 1) % starters.length
    assists[index] += 1
  }
  starters.forEach((person, index) => {
    const shots = goals[index] + 1 + (hashName(`${seed}:shot:${index}`) % 3)
    const saves = hashName(`${seed}:save:${person.id}`) % Math.max(1, opponentScore + 2)
    db.prepare(
      'UPDATE people SET games = games + 1, wins = wins + ?, goals = goals + ?, assists = assists + ?, saves = saves + ?, shots = shots + ? WHERE id = ?',
    ).run(won ? 1 : 0, goals[index], assists[index], saves, shots, person.id)
  })
}

function resolveUserMatch(db: DatabaseSync, career: CareerRecord, fixture: FixtureRecord): void {
  const starters = listPeople(db, career.id).filter((person) => person.starterSlot !== null && person.kind !== 'staff')
  const yourOvr = starters.length
    ? Math.round(starters.reduce((sum, person) => sum + person.ovr, 0) / starters.length)
    : 60
  if (db.prepare('SELECT id FROM careers WHERE id=? AND tour=1').get(career.id)) {
    const chemistry = moraleAdjustedChemistry(teamChemistry(starters.map(p=>p.playstyle)),starters.map(p=>p.morale)) ?? 70
    const difficulty = {beginner:-22,amateur:-14,semi_pro:-7,professional:0,world_class:3,legendary:6,ultimate:9}[career.difficulty]
    const edge = yourOvr + Math.round((chemistry - 70) / 6) - estimateOvr(fixture.opponentName) - difficulty
    const pace = career.tactic === 'aggressive' ? 1.3 : career.tactic === 'defensive' ? 0.75 : 1
    let number = fixture.games.length
    for (; number < fixture.bestOf; number++) {
      const seed = career.id + ':' + fixture.id + ':' + number
      const game = decideGame(seed, edge, pace)
      const series = addGame(db,fixture.id,game,fixture.bestOf)
      awardUserStats(db,starters,game.us,game.them,seed,game.us > game.them)
      if (series.finished) {
        finalizeSeries(db,career,fixture,series)
        return
      }
    }
    throw new Error('The series has no remaining game.')
  }
  const score = simulateScore(yourOvr, estimateOvr(fixture.opponentName), `${career.id}:${fixture.id}`)
  db.prepare(`UPDATE fixtures SET status = 'simulated', your_score = ?, opponent_score = ?, result_source = 'simulated' WHERE id = ?`).run(
    score.yours,
    score.opponent,
    fixture.id,
  )
  settleKind(db, career, 'training', () => false)
  const won = score.yours > score.opponent
  awardUserStats(db, starters, score.yours, score.opponent, `${career.id}:${fixture.id}`, won)
  if (won) developStarters(db, career.id)
  settlePlayingTime(db, career)
  recordEvent(db, {
    careerId: career.id,
    kind: 'match',
    subjectId: fixture.id,
    headline: `Simulated ${score.yours}-${score.opponent} against ${fixture.opponentName}`,
    body: 'Simulated career result. This was not a live Rocket League match.',
    createdOn: career.currentDay,
    key: `match:${fixture.id}`,
  })
  const homeId = fixture.homeTeamId ?? career.teamId
  const homeName = fixture.homeTeamName ?? career.teamName
  recordMatch(db, career.id, homeId, homeName, fixture.opponentTeamId, fixture.opponentName, score.yours, score.opponent)
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    career.id,
    `Simulated ${score.yours}-${score.opponent} against ${fixture.opponentName}. Career standings were updated. This was not a live Rocket League match.`,
    career.currentDay,
    'in_universe_generated',
  )
}

function resolveNeutral(db: DatabaseSync, career: CareerRecord, fixture: FixtureRecord): void {
  matchDay(db,career,fixture)
  const homeName = fixture.homeTeamName ?? 'Home'
  const score = simulateScore(estimateOvr(homeName), estimateOvr(fixture.opponentName), `${career.id}:${fixture.id}`)
  let homeScore = score.yours === score.opponent ? score.yours + 1 : score.yours
  if (fixture.bestOf > 1) {
    for (let i=0;i<fixture.bestOf;i++) {
      const game = decideGame(fixture.id + ':' + i,estimateOvr(homeName)-estimateOvr(fixture.opponentName))
      const series = addGame(db,fixture.id,game,fixture.bestOf)
      if (series.finished) {homeScore=series.left;score.opponent=series.right;break}
    }
  }
  db.prepare(`UPDATE fixtures SET status = 'simulated', your_score = ?, opponent_score = ?, result_source = 'simulated' WHERE id = ?`).run(
    homeScore,
    score.opponent,
    fixture.id,
  )
  recordMatch(
    db,
    career.id,
    fixture.homeTeamId ?? career.teamId,
    homeName,
    fixture.opponentTeamId,
    fixture.opponentName,
    homeScore,
    score.opponent,
  )
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    career.id,
    `Simulated ${homeScore}-${score.opponent} between ${homeName} and ${fixture.opponentName}. This was not a live Rocket League match.`,
    career.currentDay,
    'in_universe_generated',
  )
}

function assertThreeStarters(db: DatabaseSync, careerId: string): PersonRecord[] {
  const people = listPeople(db, careerId).filter((person) => person.kind !== 'staff')
  const starters = [0, 1, 2].map((slot) => people.find((person) => person.starterSlot === slot))
  if (starters.some((person) => !person)) {
    throw new Error('A 3v3 match needs three starters. Assign a full lineup before simulating. No players were invented.')
  }
  return starters as PersonRecord[]
}

function addDevelopment(db: DatabaseSync, careerId: string, person: PersonRecord, gained: number): void {
  const career = getCareer(db, careerId)
  const steps = developmentSteps(career?.developmentSpeed ?? 'normal')
  let points = person.developmentPoints + gained
  let ovr = person.ovr
  let attributes = person.attributes
  while (points >= steps && ovr < person.potential && ovr < 100) {
    points -= steps
    ovr += 1
    attributes = shiftAttributes(attributes, 1)
  }
  if (ovr !== person.ovr) writeAttributes(db, person.id, attributes)
  db.prepare('UPDATE people SET ovr = ?, development_points = ? WHERE id = ?').run(ovr, points, person.id)
}

export function developStarters(db: DatabaseSync, careerId: string): void {
  const starters = listPeople(db, careerId).filter((person) => person.starterSlot !== null && person.kind !== 'staff')
  for (const person of starters) addDevelopment(db, careerId, person, developmentGain(person.traitConsistency))
}

export function setDevelopmentSpeed(db: DatabaseSync, careerId: string, speed: string): CareerRecord {
  if (speed !== 'slow' && speed !== 'normal' && speed !== 'fast') throw new Error('Choose slow, normal, or fast development.')
  const result = db.prepare('UPDATE careers SET development_speed = ? WHERE id = ?').run(speed, careerId)
  if (Number(result.changes) !== 1) throw new Error('Career was not found.')
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  return career
}

export function setTactic(db: DatabaseSync, careerId: string, tactic: string): CareerRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canSetTactic(career.role)) throw new Error('This role can play or manage and cannot set the team tactic.')
  if (!['aggressive', 'defensive', 'possession', 'mechanical', 'balanced'].includes(tactic)) {
    throw new Error('Choose an aggressive, defensive, possession, mechanical, or balanced tactic.')
  }
  db.prepare('UPDATE careers SET tactic = ? WHERE id = ?').run(tactic, careerId)
  const updated = getCareer(db, careerId)
  if (!updated) throw new Error('Career was not found.')
  return updated
}

export function runTraining(db: DatabaseSync, careerId: string): CareerRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canSetTactic(career.role)) throw new Error('This role cannot run team training.')
  const kind = `training:${career.currentDay}`
  const already = db.prepare('SELECT id FROM notifications WHERE career_id = ? AND kind = ?').get(careerId, kind)
  if (already) throw new Error('Training already ran today. Development was not applied again.')
  const starters = assertThreeStarters(db, careerId)
  for (const person of starters) addDevelopment(db, careerId, person, developmentGain(person.traitConsistency))
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    careerId,
    `Training used the ${career.tactic} tactic. Starters gained development progress. This was not a live Rocket League session.`,
    career.currentDay,
    kind,
  )
  recordEvent(db, {
    careerId,
    kind: 'training',
    subjectId: null,
    headline: `${career.teamName} trained`,
    body: `Simulated career story. The ${career.tactic} session added development progress for the starting three.`,
    createdOn: career.currentDay,
    key: `training:${careerId}:${career.currentDay}`,
  })
  settleKind(db, career, 'training', (person) => person.starterSlot !== null)
  return career
}

export type ContractTerms = {
  months: number
  monthlySalaryCents: number
  signingBonusCents: number
  transferFeeCents: number
  performanceBonusCents: number
  championshipBonusCents: number
}

export type ContractRecord = {
  id: string
  careerId: string
  personId: string
  personName: string
  status: string
  negotiationStatus: string
  startOn: string
  endOn: string
  months: number
  monthlySalaryCents: number
  signingBonusCents: number
  transferFeeCents: number
  performanceBonusCents: number
  championshipBonusCents: number
  counterMonthlyCents: number | null
  createdOn: string
}

export type PaymentRecord = {
  id: string
  careerId: string
  contractId: string
  personId: string
  personName: string
  kind: string
  dueOn: string | null
  amountCents: number
  status: string
}

export type StandingRecord = {
  id: string
  careerId: string
  teamId: string
  teamName: string
  played: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  points: number
  provenance: string
}

export type BoardDecision = {
  id: string
  careerId: string
  kind: string
  status: string
  amountCents: number
  note: string
  createdOn: string
  decidedOn: string | null
}

const SEASON_PRIZE_CENTS = 10_000_000

function ensurePersonAccount(
  db: DatabaseSync,
  careerId: string,
  personId: string,
  displayName: string,
  personKind: string,
): string {
  const linked = db.prepare('SELECT id FROM accounts WHERE career_id = ? AND person_id = ?').get(careerId, personId) as
    | { id: string }
    | undefined
  if (linked) return linked.id
  if (personKind === 'created') {
    const legacy = db
      .prepare(`SELECT id FROM accounts WHERE career_id = ? AND kind = 'player_cash' AND person_id IS NULL`)
      .get(careerId) as { id: string } | undefined
    if (legacy) {
      db.prepare('UPDATE accounts SET person_id = ?, name = ? WHERE id = ?').run(personId, `${displayName} personal bank`, legacy.id)
      return legacy.id
    }
  }
  const id = randomUUID()
  db.prepare('INSERT INTO accounts (id, career_id, kind, name, person_id) VALUES (?, ?, ?, ?, ?)').run(
    id,
    careerId,
    'person_cash',
    `${displayName} personal bank`,
    personId,
  )
  return id
}

function redirectMispostedWages(db: DatabaseSync): void {
  const lines = db
    .prepare(
      `SELECT e.career_id, e.idempotency_key, e.posted_on, l.account_id, l.debit_cents, a.person_id
       FROM journal_entries e
       JOIN journal_lines l ON l.entry_id = e.id
       JOIN accounts a ON a.id = l.account_id
       WHERE e.idempotency_key LIKE 'payment:%' AND l.debit_cents > 0 AND a.kind IN ('player_cash', 'staff_cash')`,
    )
    .all() as Array<{
    career_id: string
    idempotency_key: string
    posted_on: string
    account_id: string
    debit_cents: number | bigint
    person_id: string | null
  }>
  for (const line of lines) {
    const paymentId = line.idempotency_key.slice('payment:'.length)
    const payment = db
      .prepare(
        `SELECT p.person_id, p.kind, people.display_name, people.kind AS person_kind
         FROM scheduled_payments p JOIN people ON people.id = p.person_id WHERE p.id = ?`,
      )
      .get(paymentId) as { person_id: string; kind: string; display_name: string; person_kind: string } | undefined
    if (!payment || payment.kind === 'transfer_installment' || line.person_id === payment.person_id) continue
    const redirectKey = `payment-recipient:${paymentId}`
    if (db.prepare('SELECT id FROM journal_entries WHERE idempotency_key = ?').get(redirectKey)) continue
    const destination = ensurePersonAccount(db, line.career_id, payment.person_id, payment.display_name, payment.person_kind)
    const amount = Number(line.debit_cents)
    const entryId = randomUUID()
    db.prepare(`INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key) VALUES (?, ?, ?, ?, ?)`).run(
      entryId,
      line.career_id,
      line.posted_on,
      `Corrected ${payment.kind.replaceAll('_', ' ')} for ${payment.display_name}`,
      redirectKey,
    )
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
      randomUUID(),
      entryId,
      line.account_id,
      0,
      amount,
    )
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
      randomUUID(),
      entryId,
      destination,
      amount,
      0,
    )
  }
}

function ensureSeason(db: DatabaseSync, careerId: string): string {
  const active = db.prepare(`SELECT id FROM seasons WHERE career_id = ? AND status = 'active'`).get(careerId) as
    | { id: string }
    | undefined
  if (active) return active.id
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const row = db.prepare('SELECT COALESCE(MAX(number), 0) AS n FROM seasons WHERE career_id = ?').get(careerId) as {
    n: number | bigint
  }
  const number = Number(row.n) + 1
  const id = randomUUID()
  db.prepare(
    `INSERT INTO seasons (id, career_id, number, label, stage, status, champion_team_id, champion_name, prize_cents)
     VALUES (?, ?, ?, ?, 'group', 'active', NULL, NULL, 0)`,
  ).run(id, careerId, number, `${career.sheet} career season ${number}`)
  return id
}

export type SeasonRecord = {
  id: string
  careerId: string
  number: number
  label: string
  stage: string
  status: string
  championTeamId: string | null
  championName: string | null
  prizeCents: number
}

export type TrophyRecord = {
  id: string
  careerId: string
  seasonId: string
  competition: string
  teamId: string
  teamName: string
  wonOn: string
  prizeCents: number
  provenance: string
}

export type StandingHistoryRecord = StandingRecord & { seasonId: string; seasonNumber: number }

export function listSeasons(db: DatabaseSync, careerId: string): SeasonRecord[] {
  const rows = db.prepare('SELECT * FROM seasons WHERE career_id = ? ORDER BY number').all(careerId) as Array<{
    id: string
    career_id: string
    number: number
    label: string
    stage: string
    status: string
    champion_team_id: string | null
    champion_name: string | null
    prize_cents: number
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    number: row.number,
    label: row.label,
    stage: row.stage,
    status: row.status,
    championTeamId: row.champion_team_id,
    championName: row.champion_name,
    prizeCents: row.prize_cents,
  }))
}

export function listTrophies(db: DatabaseSync, careerId: string): TrophyRecord[] {
  const rows = db.prepare('SELECT * FROM trophies WHERE career_id = ? ORDER BY won_on').all(careerId) as Array<{
    id: string
    career_id: string
    season_id: string
    competition: string
    team_id: string
    team_name: string
    won_on: string
    prize_cents: number
    provenance: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    seasonId: row.season_id,
    competition: row.competition,
    teamId: row.team_id,
    teamName: row.team_name,
    wonOn: row.won_on,
    prizeCents: row.prize_cents,
    provenance: row.provenance,
  }))
}

export function listStandingHistory(db: DatabaseSync, careerId: string): StandingHistoryRecord[] {
  const rows = db
    .prepare('SELECT * FROM standing_history WHERE career_id = ? ORDER BY season_number, points DESC')
    .all(careerId) as Array<{
    id: string
    career_id: string
    season_id: string
    season_number: number
    team_id: string
    team_name: string
    played: number
    wins: number
    draws: number
    losses: number
    goals_for: number
    goals_against: number
    points: number
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    seasonId: row.season_id,
    seasonNumber: row.season_number,
    teamId: row.team_id,
    teamName: row.team_name,
    played: row.played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    points: row.points,
    provenance: 'career_simulated',
  }))
}

function scheduleMatch(
  db: DatabaseSync,
  career: CareerRecord,
  homeId: string,
  homeName: string,
  awayId: string,
  awayName: string,
  round: string,
  day: string,
): void {
  if (awayId === career.teamId && homeId !== career.teamId) {
    const swapId = homeId
    const swapName = homeName
    homeId = awayId
    homeName = awayName
    awayId = swapId
    awayName = swapName
  }
  db.prepare(
    `INSERT INTO fixtures (
      id, career_id, match_day, opponent_name, opponent_team_id, status, your_score, opponent_score, home_team_id, home_team_name, round
    ) VALUES (?, ?, ?, ?, ?, 'scheduled', NULL, NULL, ?, ?, ?)`,
  ).run(randomUUID(), career.id, day, awayName, awayId, homeId, homeName, round)
}

function advanceBracket(db: DatabaseSync, career: CareerRecord): void {
  const fixtures = listFixtures(db, career.id)
  if (fixtures.some((fixture) => fixture.status === 'scheduled')) return
  const season = listSeasons(db, career.id).find((item) => item.status === 'active')
  if (!season || season.stage === 'finished') return
  const table = listStandings(db, career.id)
  const ranked = [...table].sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst))
  if (season.stage === 'group') {
    if (ranked.length >= 4) {
      scheduleMatch(db, career, ranked[0].teamId, ranked[0].teamName, ranked[3].teamId, ranked[3].teamName, 'semi', addDays(career.currentDay, 3))
      scheduleMatch(db, career, ranked[1].teamId, ranked[1].teamName, ranked[2].teamId, ranked[2].teamName, 'semi', addDays(career.currentDay, 6))
      db.prepare(`UPDATE seasons SET stage = 'playoff' WHERE id = ?`).run(season.id)
    } else if (ranked.length >= 2) {
      scheduleMatch(db, career, ranked[0].teamId, ranked[0].teamName, ranked[1].teamId, ranked[1].teamName, 'final', addDays(career.currentDay, 3))
      db.prepare(`UPDATE seasons SET stage = 'final' WHERE id = ?`).run(season.id)
    }
    return
  }
  if (season.stage === 'playoff') {
    const semis = fixtures.filter((fixture) => fixture.round === 'semi' && fixture.status === 'simulated')
    if (semis.length < 2) return
    const winners = semis.map((fixture) => winnerOf(fixture, career))
    scheduleMatch(db, career, winners[0].id, winners[0].name, winners[1].id, winners[1].name, 'final', addDays(career.currentDay, 3))
    db.prepare(`UPDATE seasons SET stage = 'final' WHERE id = ?`).run(season.id)
    return
  }
  const final = fixtures.find((fixture) => fixture.round === 'final' && fixture.status === 'simulated')
  if (final) crownChampion(db, career, season, final)
}

function winnerOf(fixture: FixtureRecord, career: CareerRecord): { id: string; name: string } {
  const homeId = fixture.homeTeamId ?? career.teamId
  const homeName = fixture.homeTeamName ?? career.teamName
  const homeScore = fixture.yourScore ?? 0
  const awayScore = fixture.opponentScore ?? 0
  if (homeScore >= awayScore) return { id: homeId, name: homeName }
  return { id: fixture.opponentTeamId, name: fixture.opponentName }
}

function crownChampion(db: DatabaseSync, career: CareerRecord, season: SeasonRecord, final: FixtureRecord): void {
  const winner = winnerOf(final, career)
  const already = db.prepare('SELECT id FROM trophies WHERE season_id = ?').get(season.id)
  if (already) return
  const prize = winner.id === career.teamId ? SEASON_PRIZE_CENTS : 0
  db.prepare(
    `INSERT INTO trophies (id, career_id, season_id, competition, team_id, team_name, won_on, prize_cents, provenance)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'career_simulated')`,
  ).run(randomUUID(), career.id, season.id, season.label, winner.id, winner.name, career.currentDay, prize)
  db.prepare(`UPDATE seasons SET stage = 'finished', champion_team_id = ?, champion_name = ?, prize_cents = ? WHERE id = ?`).run(
    winner.id,
    winner.name,
    prize,
    season.id,
  )
  if (prize > 0) {
    const key = `prize:${season.id}`
    if (!db.prepare('SELECT id FROM journal_entries WHERE idempotency_key = ?').get(key)) {
      const entryId = randomUUID()
      db.prepare(`INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key) VALUES (?, ?, ?, ?, ?)`).run(
        entryId,
        career.id,
        career.currentDay,
        `Championship prize for ${season.label}`,
        key,
      )
      db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
        randomUUID(),
        entryId,
        accountId(db, career.id, 'team_cash'),
        prize,
        0,
      )
      db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
        randomUUID(),
        entryId,
        accountId(db, career.id, 'prize_income'),
        0,
        prize,
      )
    }
    db.prepare(
      `UPDATE scheduled_payments SET status = 'scheduled', due_on = ?
       WHERE career_id = ? AND kind = 'championship_bonus' AND status = 'contingent'`,
    ).run(career.currentDay, career.id)
    settleDueUnlocked(db, career.id)
  }
  const roster = winner.id === career.teamId ? listPeople(db, career.id)
    .filter((person) => person.starterSlot !== null)
    .map((person) => person.displayName)
    .join(', ') : ''
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    career.id,
    `Simulated champion: ${winner.name}. Roster snapshot: ${roster || 'none recorded'}. This is a career simulation, not an official RLCS or CRL result.`,
    career.currentDay,
    'in_universe_generated',
  )
  settleKind(db, career, 'objective', () => winner.id === career.teamId)
}

export function rolloverSeason(db: DatabaseSync, careerId: string): SeasonRecord {
  db.exec('SAVEPOINT roll_season')
  try {
    const next = rolloverUnlocked(db,careerId)
    db.exec('RELEASE roll_season')
    return next
  } catch (error) {
    db.exec('ROLLBACK TO roll_season; RELEASE roll_season')
    throw error
  }
}

function rolloverUnlocked(db: DatabaseSync, careerId: string): SeasonRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const season = listSeasons(db, careerId).find((item) => item.status === 'active')
  if (!season || season.stage !== 'finished') throw new Error('The current season is still in progress.')
  const standings = listStandings(db, careerId)
  const insertHistory = db.prepare(
    `INSERT INTO standing_history (
      id, career_id, season_id, season_number, team_id, team_name, played, wins, draws, losses, goals_for, goals_against, points
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  for (const row of standings) {
    insertHistory.run(
      randomUUID(),
      careerId,
      season.id,
      season.number,
      row.teamId,
      row.teamName,
      row.played,
      row.wins,
      row.draws,
      row.losses,
      row.goalsFor,
      row.goalsAgainst,
      row.points,
    )
  }
  db.prepare(
    `UPDATE standings
     SET played = 0, wins = 0, draws = 0, losses = 0, goals_for = 0, goals_against = 0, points = 0
     WHERE career_id = ?`,
  ).run(careerId)
  db.prepare(`UPDATE seasons SET status = 'completed' WHERE id = ?`).run(season.id)
  const nextId = ensureSeason(db, careerId)
  const opponents = listFixtures(db, careerId).filter(
    (fixture) => fixture.round === 'group' && (fixture.homeTeamId === null || fixture.homeTeamId === career.teamId),
  )
  db.prepare('UPDATE fixtures SET archived_season=? WHERE career_id=? AND archived_season IS NULL').run(season.id,careerId)
  const seen = new Set<string>()
  let day = addDays(career.currentDay, 3)
  for (const fixture of opponents) {
    if (seen.has(fixture.opponentTeamId) || fixture.opponentTeamId === career.teamId) continue
    seen.add(fixture.opponentTeamId)
    scheduleMatch(db, career, career.teamId, career.teamName, fixture.opponentTeamId, fixture.opponentName, 'group', day)
    day = addDays(day, 3)
  }
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    careerId,
    `Season ${season.number} was archived. Season ${season.number + 1} has a new simulated schedule. Contracts, cash, and the saved roster were kept.`,
    career.currentDay,
    'in_universe_generated',
  )
  const created = listSeasons(db, careerId).find((item) => item.id === nextId)
  if (!created) throw new Error('The next season was not saved.')
  return created
}

function repairFinanceAccounts(db: DatabaseSync): void {
  const careers = db.prepare('SELECT id FROM careers').all() as Array<{ id: string }>
  const insert = db.prepare('INSERT INTO accounts (id, career_id, kind, name) VALUES (?, ?, ?, ?)')
  for (const career of careers) {
    const kinds = new Set(
      (db.prepare('SELECT kind FROM accounts WHERE career_id = ?').all(career.id) as Array<{ kind: string }>).map(
        (row) => row.kind,
      ),
    )
    if (!kinds.has('staff_cash')) insert.run(randomUUID(), career.id, 'staff_cash', 'Staff bank')
    if (!kinds.has('transfer_expense')) insert.run(randomUUID(), career.id, 'transfer_expense', 'Transfer and fee expense')
    if (!kinds.has('prize_income')) insert.run(randomUUID(), career.id, 'prize_income', 'Championship prize income')
    ensureSeason(db, career.id)
  }
  const people = db.prepare('SELECT id, career_id, display_name, kind FROM people').all() as Array<{
    id: string
    career_id: string
    display_name: string
    kind: string
  }>
  for (const person of people) {
    ensurePersonAccount(db, person.career_id, person.id, person.display_name, person.kind)
  }
  redirectMispostedWages(db)
}

export function ensureCompetition(
  db: DatabaseSync,
  careerId: string,
  teams: Array<{ team: string; teamId: string; hasPlayers?: boolean }>,
): void {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const exists = db.prepare('SELECT 1 AS ok FROM standings WHERE career_id = ? AND team_id = ?')
  const insertStanding = db.prepare(
    `INSERT INTO standings (
      id, career_id, team_id, team_name, played, wins, draws, losses, goals_for, goals_against, points, provenance
    ) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 'career_simulated')`,
  )
  for (const team of [{ team: career.teamName, teamId: career.teamId }, ...teams]) {
    if (!exists.get(careerId, team.teamId)) insertStanding.run(randomUUID(), careerId, team.teamId, team.team)
  }
  const fixtures = listFixtures(db, careerId)
  const seen = new Set(fixtures.map((fixture) => fixture.opponentTeamId))
  let day = addDays(fixtures.length ? fixtures[fixtures.length - 1].matchDay : career.currentDay, 3)
  let added = 0
  const insertFixture = db.prepare(
    `INSERT INTO fixtures (id, career_id, match_day, opponent_name, opponent_team_id, status, your_score, opponent_score)
     VALUES (?, ?, ?, ?, ?, 'scheduled', NULL, NULL)`,
  )
  for (const team of teams) {
    if (team.hasPlayers === false || seen.has(team.teamId)) continue
    if (fixtures.length + added >= 8) break
    insertFixture.run(randomUUID(), careerId, day, team.team, team.teamId)
    day = addDays(day, 3)
    added += 1
  }
}

function recordMatch(
  db: DatabaseSync,
  careerId: string,
  homeId: string,
  homeName: string,
  awayId: string,
  awayName: string,
  homeScore: number,
  awayScore: number,
): void {
  const bump = (teamId: string, teamName: string, goalsFor: number, goalsAgainst: number) => {
    const existing = db.prepare('SELECT id FROM standings WHERE career_id = ? AND team_id = ?').get(careerId, teamId)
    if (!existing) {
      db.prepare(
        `INSERT INTO standings (
          id, career_id, team_id, team_name, played, wins, draws, losses, goals_for, goals_against, points, provenance
        ) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 'career_simulated')`,
      ).run(randomUUID(), careerId, teamId, teamName)
    }
    const win = goalsFor > goalsAgainst ? 1 : 0
    const draw = goalsFor === goalsAgainst ? 1 : 0
    const loss = win || draw ? 0 : 1
    const points = win ? 3 : draw ? 1 : 0
    db.prepare(
      `UPDATE standings
       SET played = played + 1, wins = wins + ?, draws = draws + ?, losses = losses + ?,
           goals_for = goals_for + ?, goals_against = goals_against + ?, points = points + ?
       WHERE career_id = ? AND team_id = ?`,
    ).run(win, draw, loss, goalsFor, goalsAgainst, points, careerId, teamId)
  }
  bump(homeId, homeName, homeScore, awayScore)
  bump(awayId, awayName, awayScore, homeScore)
}

function wholeCents(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 5_000_000_000) {
    throw new Error(`${label} must be a non-negative integer number of cents.`)
  }
}

function accountId(db: DatabaseSync, careerId: string, kind: string): string {
  const row = db.prepare('SELECT id FROM accounts WHERE career_id = ? AND kind = ?').get(careerId, kind) as
    | { id: string }
    | undefined
  if (!row) throw new Error('A required bank account is missing.')
  return row.id
}

function committedMonthly(db: DatabaseSync, careerId: string): number {
  const row = db
    .prepare(`SELECT COALESCE(SUM(monthly_salary_cents), 0) AS total FROM contracts WHERE career_id = ? AND status = 'active'`)
    .get(careerId) as { total: number | bigint }
  return Number(row.total)
}

function assertWageRoom(db: DatabaseSync, career: CareerRecord, monthlyCents: number): void {
  const cap = career.wageBudgetWeeklyCents * 4
  if (committedMonthly(db, career.id) + monthlyCents > cap) {
    throw new Error('The wage budget does not cover this salary. Ask the CEO for a budget increase. Club cash was not changed.')
  }
}

function assertStartCash(db: DatabaseSync, careerId: string, amountCents: number): void {
  const cash = accountBalances(db, careerId).find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
  if (amountCents > cash) {
    throw new Error('Club cash does not cover the payments due on the start date. Ask the CEO for a cash injection. A budget increase does not create cash.')
  }
}

function immediateDue(terms: ContractTerms): number {
  return terms.signingBonusCents + terms.monthlySalaryCents + (terms.transferFeeCents > 0 ? Math.ceil(terms.transferFeeCents / 2) : 0)
}

function writeSchedule(db: DatabaseSync, careerId: string, contractId: string, personId: string, terms: ContractTerms, start: string): void {
  const insert = db.prepare(
    `INSERT INTO scheduled_payments (id, career_id, contract_id, person_id, kind, due_on, amount_cents, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  if (terms.signingBonusCents > 0) {
    insert.run(randomUUID(), careerId, contractId, personId, 'signing_bonus', start, terms.signingBonusCents, 'scheduled')
  }
  for (let month = 0; month < terms.months; month += 1) {
    insert.run(randomUUID(), careerId, contractId, personId, 'salary', addMonths(start, month), terms.monthlySalaryCents, 'scheduled')
  }
  if (terms.transferFeeCents > 0) {
    const first = Math.ceil(terms.transferFeeCents / 2)
    const second = terms.transferFeeCents - first
    insert.run(randomUUID(), careerId, contractId, personId, 'transfer_installment', start, first, 'scheduled')
    if (second > 0) insert.run(randomUUID(), careerId, contractId, personId, 'transfer_installment', addDays(start, 35), second, 'scheduled')
  }
  if (terms.performanceBonusCents > 0) {
    insert.run(randomUUID(), careerId, contractId, personId, 'performance_bonus', null, terms.performanceBonusCents, 'contingent')
  }
  if (terms.championshipBonusCents > 0) {
    insert.run(randomUUID(), careerId, contractId, personId, 'championship_bonus', null, terms.championshipBonusCents, 'contingent')
  }
}

function mapContract(row: {
  id: string
  career_id: string
  person_id: string
  person_name: string
  status: string
  negotiation_status: string
  start_on: string
  end_on: string
  months: number
  monthly_salary_cents: number
  signing_bonus_cents: number
  transfer_fee_cents: number
  performance_bonus_cents: number
  championship_bonus_cents: number
  counter_monthly_cents: number | null
  created_on: string
}): ContractRecord {
  return {
    id: row.id,
    careerId: row.career_id,
    personId: row.person_id,
    personName: row.person_name,
    status: row.status,
    negotiationStatus: row.negotiation_status,
    startOn: row.start_on,
    endOn: row.end_on,
    months: row.months,
    monthlySalaryCents: row.monthly_salary_cents,
    signingBonusCents: row.signing_bonus_cents,
    transferFeeCents: row.transfer_fee_cents,
    performanceBonusCents: row.performance_bonus_cents,
    championshipBonusCents: row.championship_bonus_cents,
    counterMonthlyCents: row.counter_monthly_cents,
    createdOn: row.created_on,
  }
}

const CONTRACT_SQL = `SELECT c.*, p.display_name AS person_name FROM contracts c JOIN people p ON p.id = c.person_id`

function readContract(db: DatabaseSync, careerId: string, contractId: string): ContractRecord {
  const row = db.prepare(`${CONTRACT_SQL} WHERE c.career_id = ? AND c.id = ?`).get(careerId, contractId) as
    | Parameters<typeof mapContract>[0]
    | undefined
  if (!row) throw new Error('Contract was not found.')
  return mapContract(row)
}

function validateTerms(terms: ContractTerms): void {
  if (!Number.isInteger(terms.months) || terms.months < 1 || terms.months > 36) {
    throw new Error('Contract length must be 1 to 36 months.')
  }
  wholeCents(terms.monthlySalaryCents, 'Monthly salary')
  if (terms.monthlySalaryCents < 1) throw new Error('Monthly salary must be at least one cent.')
  wholeCents(terms.signingBonusCents, 'Signing bonus')
  wholeCents(terms.transferFeeCents, 'Transfer fee')
  wholeCents(terms.performanceBonusCents, 'Performance bonus')
  wholeCents(terms.championshipBonusCents, 'Championship bonus')
}

function insertContractRow(
  db: DatabaseSync,
  career: CareerRecord,
  personId: string,
  terms: ContractTerms,
  status: string,
  negotiation: string,
  counter: number | null,
): string {
  const id = randomUUID()
  db.prepare(
    `INSERT INTO contracts (
      id, career_id, person_id, status, negotiation_status, start_on, end_on, months,
      monthly_salary_cents, signing_bonus_cents, transfer_fee_cents, performance_bonus_cents,
      championship_bonus_cents, counter_monthly_cents, created_on
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    career.id,
    personId,
    status,
    negotiation,
    career.currentDay,
    addMonths(career.currentDay, terms.months),
    terms.months,
    terms.monthlySalaryCents,
    terms.signingBonusCents,
    terms.transferFeeCents,
    terms.performanceBonusCents,
    terms.championshipBonusCents,
    counter,
    career.currentDay,
  )
  return id
}

function activateContract(db: DatabaseSync, career: CareerRecord, contractId: string, monthlyCents: number, terms: ContractTerms): void {
  assertWageRoom(db, career, monthlyCents)
  assertStartCash(db, career.id, immediateDue({ ...terms, monthlySalaryCents: monthlyCents }))
  db.prepare(
    `UPDATE contracts SET status = 'active', negotiation_status = 'accepted', monthly_salary_cents = ?, counter_monthly_cents = NULL WHERE id = ?`,
  ).run(monthlyCents, contractId)
  const contract = readContract(db, career.id, contractId)
  writeSchedule(db, career.id, contractId, contract.personId, { ...terms, monthlySalaryCents: monthlyCents }, career.currentDay)
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    career.id,
    `In-career contract: ${contract.personName} signed for ${career.teamName}. This is a simulated contract, not a real transfer announcement.`,
    career.currentDay,
    'in_universe_generated',
  )
}

export function listContracts(db: DatabaseSync, careerId: string): ContractRecord[] {
  const rows = db.prepare(`${CONTRACT_SQL} WHERE c.career_id = ? ORDER BY c.created_on, p.display_name`).all(careerId) as Array<
    Parameters<typeof mapContract>[0]
  >
  return rows.map(mapContract)
}

export function listPayments(db: DatabaseSync, careerId: string): PaymentRecord[] {
  const rows = db
    .prepare(
      `SELECT s.*, p.display_name AS person_name
       FROM scheduled_payments s JOIN people p ON p.id = s.person_id
       WHERE s.career_id = ?
       ORDER BY s.due_on IS NULL, s.due_on, s.kind`,
    )
    .all(careerId) as Array<{
    id: string
    career_id: string
    contract_id: string
    person_id: string
    person_name: string
    kind: string
    due_on: string | null
    amount_cents: number
    status: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    contractId: row.contract_id,
    personId: row.person_id,
    personName: row.person_name,
    kind: row.kind,
    dueOn: row.due_on,
    amountCents: row.amount_cents,
    status: row.status,
  }))
}

export function listStandings(db: DatabaseSync, careerId: string): StandingRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM standings WHERE career_id = ?
       ORDER BY points DESC, (goals_for - goals_against) DESC, team_name`,
    )
    .all(careerId) as Array<{
    id: string
    career_id: string
    team_id: string
    team_name: string
    played: number
    wins: number
    draws: number
    losses: number
    goals_for: number
    goals_against: number
    points: number
    provenance: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    teamId: row.team_id,
    teamName: row.team_name,
    played: row.played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    goalsFor: row.goals_for,
    goalsAgainst: row.goals_against,
    points: row.points,
    provenance: row.provenance,
  }))
}

export function listBoardDecisions(db: DatabaseSync, careerId: string): BoardDecision[] {
  const rows = db.prepare('SELECT * FROM board_decisions WHERE career_id = ? ORDER BY created_on, id').all(careerId) as Array<{
    id: string
    career_id: string
    kind: string
    status: string
    amount_cents: number
    note: string
    created_on: string
    decided_on: string | null
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    kind: row.kind,
    status: row.status,
    amountCents: row.amount_cents,
    note: row.note,
    createdOn: row.created_on,
    decidedOn: row.decided_on,
  }))
}

export function offerContract(db: DatabaseSync, careerId: string, personId: string, terms: ContractTerms): ContractRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canOfferContract(career.role)) throw new Error('This role can review a personal offer and cannot sign club contracts.')
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  validateTerms(terms)
  const active = db.prepare(`SELECT id FROM contracts WHERE person_id = ? AND status IN ('active', 'offered')`).get(personId)
  if (active) throw new Error('This person already has an open contract.')
  const ask = person.kind === 'staff' ? 800_000 : adjustedAsk(expectedMonthlyCents(person.ovr, person.potential), person)
  const personal = person.kind === 'created' && isPlayerRole(career.role)
  const decision = personal ? 'hold' : judgeOffer(ask, terms.monthlySalaryCents)
  db.exec('BEGIN')
  try {
    if (decision === 'reject') {
      const id = insertContractRow(db, career, personId, terms, 'rejected', 'rejected', null)
      db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
        randomUUID(),
        careerId,
        `${person.displayName} rejected the offer. No money moved.`,
        career.currentDay,
        'in_universe_generated',
      )
      db.exec('COMMIT')
      return readContract(db, careerId, id)
    }
    if (decision === 'counter') {
      const id = insertContractRow(db, career, personId, terms, 'offered', 'countered', ask)
      db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
        randomUUID(),
        careerId,
        `${person.displayName} countered at a higher monthly salary. Nothing is paid until the counter is accepted.`,
        career.currentDay,
        'in_universe_generated',
      )
      db.exec('COMMIT')
      return readContract(db, careerId, id)
    }
    if (decision === 'hold') {
      const id = insertContractRow(db, career, personId, terms, 'offered', 'offered', null)
      db.exec('COMMIT')
      return readContract(db, careerId, id)
    }
    const id = insertContractRow(db, career, personId, terms, 'offered', 'offered', null)
    activateContract(db, career, id, terms.monthlySalaryCents, terms)
    closeExpectation(db, career, personId, 'contract', true)
    db.exec('COMMIT')
    return readContract(db, careerId, id)
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function requestOwnContract(db: DatabaseSync, careerId: string): ContractRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!isPlayerRole(career.role)) throw new Error('Only a playing career can request a personal contract.')
  const person = listPeople(db, careerId).find((item) => item.kind === 'created')
  if (!person) throw new Error('This career has no created player.')
  const existing = db.prepare(`SELECT id FROM contracts WHERE person_id = ? AND status IN ('active', 'offered')`).get(person.id)
  if (existing) throw new Error('A personal contract is already open.')
  const ask = expectedMonthlyCents(person.ovr, person.potential)
  const id = insertContractRow(
    db,
    career,
    person.id,
    { months: 6, monthlySalaryCents: ask, signingBonusCents: 0, transferFeeCents: 0, performanceBonusCents: 0, championshipBonusCents: 0 },
    'offered',
    'offered',
    null,
  )
  return readContract(db, careerId, id)
}

export function respondToContract(
  db: DatabaseSync,
  careerId: string,
  contractId: string,
  action: 'accept' | 'reject' | 'counter',
  monthlyCents?: number,
): ContractRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const contract = readContract(db, careerId, contractId)
  const person = getPerson(db, careerId, contract.personId)
  if (!person) throw new Error('Player was not found.')
  if (contract.status === 'active' || contract.status === 'rejected' || contract.status === 'released' || contract.status === 'renewed') {
    throw new Error('This offer is already decided.')
  }
  if (action === 'reject') {
    db.prepare(`UPDATE contracts SET status = 'rejected', negotiation_status = 'rejected' WHERE id = ?`).run(contractId)
    return readContract(db, careerId, contractId)
  }
  if (action === 'counter') {
    if (!(isPlayerRole(career.role) && person.kind === 'created')) {
      throw new Error('Only the created player can counter a personal offer.')
    }
    if (monthlyCents === undefined || !Number.isInteger(monthlyCents) || monthlyCents < 1) {
      throw new Error('Counter with a monthly salary in cents.')
    }
    db.prepare(`UPDATE contracts SET negotiation_status = 'countered', counter_monthly_cents = ? WHERE id = ?`).run(monthlyCents, contractId)
    return readContract(db, careerId, contractId)
  }
  db.exec('BEGIN')
  try {
    if (contract.negotiationStatus === 'countered') {
      if (!canOfferContract(career.role)) throw new Error('A general manager accepts a counter. Club cash was not changed.')
      if (contract.counterMonthlyCents == null) throw new Error('The counter has no salary.')
      activateContract(db, career, contractId, contract.counterMonthlyCents, {
        months: contract.months,
        monthlySalaryCents: contract.counterMonthlyCents,
        signingBonusCents: contract.signingBonusCents,
        transferFeeCents: contract.transferFeeCents,
        performanceBonusCents: contract.performanceBonusCents,
        championshipBonusCents: contract.championshipBonusCents,
      })
    } else if (isPlayerRole(career.role) && person.kind === 'created') {
      activateContract(db, career, contractId, contract.monthlySalaryCents, {
        months: contract.months,
        monthlySalaryCents: contract.monthlySalaryCents,
        signingBonusCents: contract.signingBonusCents,
        transferFeeCents: contract.transferFeeCents,
        performanceBonusCents: contract.performanceBonusCents,
        championshipBonusCents: contract.championshipBonusCents,
      })
    } else {
      throw new Error('The created player reviews this offer.')
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  return readContract(db, careerId, contractId)
}

export function releaseContract(db: DatabaseSync, careerId: string, contractId: string): ContractRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canOfferContract(career.role)) throw new Error('This role cannot release a club contract.')
  const contract = readContract(db, careerId, contractId)
  if (contract.status !== 'active') throw new Error('Only an active contract can be released.')
  db.prepare(`UPDATE contracts SET status = 'released' WHERE id = ?`).run(contractId)
  db.prepare(`UPDATE scheduled_payments SET status = 'cancelled' WHERE contract_id = ? AND status IN ('scheduled', 'contingent')`).run(contractId)
  closeExpectation(db, career, contract.personId, 'contract', false)
  db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    careerId,
    `${contract.personName} was released. Future scheduled payments were cancelled. Completed payments stay on the ledger.`,
    career.currentDay,
    'in_universe_generated',
  )
  return readContract(db, careerId, contractId)
}

export function renewContract(db: DatabaseSync, careerId: string, contractId: string, terms: ContractTerms): ContractRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canOfferContract(career.role)) throw new Error('This role cannot renew a club contract.')
  const current = readContract(db, careerId, contractId)
  if (current.status !== 'active') throw new Error('Only an active contract can be renewed.')
  validateTerms(terms)
  db.exec('BEGIN')
  try {
    db.prepare(`UPDATE scheduled_payments SET status = 'cancelled' WHERE contract_id = ? AND status = 'scheduled' AND due_on > ?`).run(
      contractId,
      career.currentDay,
    )
    db.prepare(`UPDATE contracts SET status = 'renewed' WHERE id = ?`).run(contractId)
    const id = insertContractRow(db, career, current.personId, terms, 'offered', 'offered', null)
    activateContract(db, career, id, terms.monthlySalaryCents, terms)
    db.exec('COMMIT')
    return readContract(db, careerId, id)
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function hireStaff(db: DatabaseSync, careerId: string, name: string): PersonRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canOfferContract(career.role)) throw new Error('This role cannot hire staff.')
  const trimmed = name.trim()
  if (trimmed.length < 2 || trimmed.length > 32) throw new Error('Use a staff name of 2 to 32 characters. Do not enter a real coach who is not in the source snapshot.')
  const id = insertPerson(db, careerId, {
    kind: 'staff',
    displayName: trimmed,
    country: null,
    starterSlot: null,
    ovr: 60,
    potential: 70,
    playstyle: 'balanced',
    ratingProvenance: 'user_selected',
  })
  const person = getPerson(db, careerId, id)
  if (!person) throw new Error('Staff record was not saved.')
  return person
}

function settleDueUnlocked(db: DatabaseSync, careerId: string): void {
  repairFinanceAccounts(db)
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  const due = db
    .prepare(
      `SELECT s.id, s.kind, s.amount_cents, s.person_id, p.kind AS person_kind, p.display_name
       FROM scheduled_payments s JOIN people p ON p.id = s.person_id
       WHERE s.career_id = ? AND s.status = 'scheduled' AND s.due_on IS NOT NULL AND s.due_on <= ?`,
    )
    .all(careerId, career.currentDay) as Array<{
    id: string
    kind: string
    amount_cents: number
    person_id: string
    person_kind: string
    display_name: string
  }>
  for (const payment of due) {
    const key = `payment:${payment.id}`
    const posted = db.prepare('SELECT id FROM journal_entries WHERE idempotency_key = ?').get(key) as { id: string } | undefined
    if (posted) {
      db.prepare(`UPDATE scheduled_payments SET status = 'completed' WHERE id = ?`).run(payment.id)
      continue
    }
    const cash = accountBalances(db, careerId).find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
    if (cash < payment.amount_cents) {
      const noticeKind = `unpaid:${payment.id}`
      const already = db.prepare('SELECT id FROM notifications WHERE career_id = ? AND kind = ?').get(careerId, noticeKind)
      if (!already) {
        db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
          randomUUID(),
          careerId,
          `${payment.display_name} is owed a payment and the club cannot afford it. It stays scheduled.`,
          career.currentDay,
          noticeKind,
        )
      }
      continue
    }
    const entryId = randomUUID()
    db.prepare(`INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key) VALUES (?, ?, ?, ?, ?)`).run(
      entryId,
      careerId,
      career.currentDay,
      `${payment.kind.replaceAll('_', ' ')} for ${payment.display_name}`,
      key,
    )
    const destination =
      payment.kind === 'transfer_installment'
        ? accountId(db, careerId, 'transfer_expense')
        : ensurePersonAccount(db, careerId, payment.person_id, payment.display_name, payment.person_kind)
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
      randomUUID(),
      entryId,
      destination,
      payment.amount_cents,
      0,
    )
    db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
      randomUUID(),
      entryId,
      accountId(db, careerId, 'team_cash'),
      0,
      payment.amount_cents,
    )
    db.prepare(`UPDATE scheduled_payments SET status = 'completed' WHERE id = ?`).run(payment.id)
    db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
      randomUUID(),
      careerId,
      `Paid ${payment.kind.replaceAll('_', ' ')} to ${payment.display_name}. Posted once on the ledger.`,
      career.currentDay,
      'payroll',
    )
  }
  const expiring = db
    .prepare(`SELECT c.id, p.display_name FROM contracts c JOIN people p ON p.id = c.person_id WHERE c.career_id = ? AND c.status = 'active' AND c.end_on >= ? AND c.end_on <= ?`)
    .all(careerId, career.currentDay, addDays(career.currentDay, 14)) as Array<{ id: string; display_name: string }>
  for (const contract of expiring) {
    const kind = `contract_expiring:${contract.id}`
    const already = db.prepare('SELECT id FROM notifications WHERE career_id = ? AND kind = ?').get(careerId, kind)
    if (!already) {
      db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
        randomUUID(),
        careerId,
        `${contract.display_name} has a contract that expires within 14 days.`,
        career.currentDay,
        kind,
      )
    }
  }
}

export function settleDue(db: DatabaseSync, careerId: string): void {
  db.exec('BEGIN')
  try {
    settleDueUnlocked(db, careerId)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function askCeo(db: DatabaseSync, careerId: string, kind: 'budget' | 'cash_injection', amountCents: number): BoardDecision {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canSpendClubMoney(career.role)) throw new Error('This role cannot ask the CEO to move club money or budgets.')
  if (kind !== 'budget' && kind !== 'cash_injection') throw new Error('Choose a budget increase or a cash injection.')
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('The request amount must be a positive number of cents.')
  const id = randomUUID()
  let status = 'rejected'
  let note = 'The CEO rejected the request.'
  db.exec('BEGIN')
  try {
    if (kind === 'budget') {
      const cap = Math.floor(career.wageBudgetWeeklyCents * 0.2)
      if (amountCents <= cap) {
        status = 'approved'
        db.prepare('UPDATE careers SET wage_budget_weekly_cents = wage_budget_weekly_cents + ? WHERE id = ?').run(amountCents, careerId)
        note = 'The CEO approved a wage-budget increase. Club cash did not change.'
      } else {
        note = 'The CEO rejected a wage-budget increase above 20 percent. Club cash did not change.'
      }
    } else {
      const prior = db
        .prepare(`SELECT id FROM board_decisions WHERE career_id = ? AND kind = 'cash_injection' AND status = 'approved'`)
        .get(careerId)
      if (prior) note = 'The CEO already authorized one cash injection for this career. Cash was not added again.'
      else if (amountCents > 100_000_000) note = 'The CEO rejected a cash injection above $1,000,000.00.'
      else {
        status = 'approved'
        const entryId = randomUUID()
        db.prepare(`INSERT INTO journal_entries (id, career_id, posted_on, memo, idempotency_key) VALUES (?, ?, ?, ?, ?)`).run(
          entryId,
          careerId,
          career.currentDay,
          'CEO cash injection',
          `cash-injection:${id}`,
        )
        db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
          randomUUID(),
          entryId,
          accountId(db, careerId, 'team_cash'),
          amountCents,
          0,
        )
        db.prepare(`INSERT INTO journal_lines (id, entry_id, account_id, debit_cents, credit_cents) VALUES (?, ?, ?, ?, ?)`).run(
          randomUUID(),
          entryId,
          accountId(db, careerId, 'owner_equity'),
          0,
          amountCents,
        )
        note = 'The CEO authorized a cash injection. This is new cash, separate from the transfer budget.'
      }
    }
    db.prepare(
      `INSERT INTO board_decisions (id, career_id, kind, status, amount_cents, note, created_on, decided_on)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, careerId, kind, status, amountCents, note, career.currentDay, career.currentDay)
    recordEvent(db, {
      careerId,
      kind: 'board',
      subjectId: id,
      headline: status === 'approved' ? 'The CEO approved a request' : 'The CEO rejected a request',
      body: `${note} Simulated board decision.`,
      createdOn: career.currentDay,
      key: `board:${id}`,
    })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const decision = listBoardDecisions(db, careerId).find((item) => item.id === id)
  if (!decision) throw new Error('The CEO decision was not saved.')
  return decision
}

export type EditorClub = {
  id: string
  name: string
  abbreviation: string
  region: string
  league: string
  sheet: string
  sourceTeamId: string | null
  status: 'active' | 'archived'
  logoPath: string | null
  cashCents: number
  worthCents: number
  createdOn: string
}

export type EditorPlayer = {
  id: string
  clubId: string | null
  signedCareerId: string | null
  displayName: string
  country: string | null
  ovr: number
  potential: number
  playstyle: PlayStyle
  attributes: Record<AttributeKey, number>
  availability: 'active' | 'free_agent' | 'retired' | 'returning'
  portraitPath: string | null
  ratingProvenance: 'user_selected' | 'user_edited'
}

export type EditorNews = {
  id: string
  createdOn: string
  headline: string
  body: string
  kind: string
}

const AVAILABILITY = ['active', 'free_agent', 'retired', 'returning'] as const

function editorNews(db: DatabaseSync, headline: string, body: string): void {
  db.prepare('INSERT INTO editor_news (id, created_on, headline, body, kind) VALUES (?, ?, ?, ?, ?)').run(
    randomUUID(),
    CAREER_REFERENCE_DAY,
    headline,
    body,
    'in_universe_generated',
  )
}

function clubMoney(cents: number, label: string): number {
  if (!Number.isInteger(cents) || cents < 0 || cents > 5_000_000_000) {
    throw new Error(`${label} must be a non-negative integer number of cents.`)
  }
  return cents
}

function mapEditorClub(row: {
  id: string
  name: string
  abbreviation: string
  region: string
  league: string
  sheet: string
  source_team_id: string | null
  status: 'active' | 'archived'
  logo_path: string | null
  cash_cents: number
  worth_cents: number
  created_on: string
}): EditorClub {
  return {
    id: row.id,
    name: row.name,
    abbreviation: row.abbreviation,
    region: row.region,
    league: row.league,
    sheet: row.sheet,
    sourceTeamId: row.source_team_id,
    status: row.status,
    logoPath: row.logo_path,
    cashCents: row.cash_cents,
    worthCents: row.worth_cents,
    createdOn: row.created_on,
  }
}

function mapEditorPlayer(row: {
  id: string
  club_id: string | null
  signed_career_id: string | null
  display_name: string
  country: string | null
  ovr: number
  potential: number
  playstyle: PlayStyle
  attributes_json: string
  availability: EditorPlayer['availability']
  portrait_path: string | null
  rating_provenance: 'user_selected' | 'user_edited'
}): EditorPlayer {
  const parsed = JSON.parse(row.attributes_json) as Record<string, number>
  const attributes = {} as Record<AttributeKey, number>
  for (const key of ATTRIBUTE_KEYS) attributes[key] = clampRating(parsed[key] ?? 0)
  return {
    id: row.id,
    clubId: row.club_id,
    signedCareerId: row.signed_career_id,
    displayName: row.display_name,
    country: row.country,
    ovr: row.ovr,
    potential: row.potential,
    playstyle: row.playstyle,
    attributes,
    availability: row.availability,
    portraitPath: row.portrait_path,
    ratingProvenance: row.rating_provenance,
  }
}

export function listEditorClubs(db: DatabaseSync): EditorClub[] {
  const rows = db.prepare('SELECT * FROM editor_clubs ORDER BY status, name').all() as Parameters<typeof mapEditorClub>[0][]
  return rows.map((row) => mapEditorClub(row))
}

export function listEditorPlayers(db: DatabaseSync, clubId?: string | null): EditorPlayer[] {
  const rows = (
    clubId
      ? db.prepare('SELECT * FROM editor_players WHERE club_id = ? ORDER BY display_name').all(clubId)
      : db.prepare('SELECT * FROM editor_players ORDER BY display_name').all()
  ) as Parameters<typeof mapEditorPlayer>[0][]
  return rows.map((row) => mapEditorPlayer(row))
}

export function listEditorNews(db: DatabaseSync): EditorNews[] {
  const rows = db.prepare('SELECT * FROM editor_news ORDER BY created_on DESC, id DESC').all() as Array<{
    id: string
    created_on: string
    headline: string
    body: string
    kind: string
  }>
  return rows.map((row) => ({ id: row.id, createdOn: row.created_on, headline: row.headline, body: row.body, kind: row.kind }))
}

export function createEditorClub(
  db: DatabaseSync,
  input: {
    name: string
    abbreviation: string
    region: string
    league: string
    sheet: string
    cashCents: number
    worthCents: number
  },
): EditorClub {
  const name = input.name.trim()
  const abbreviation = input.abbreviation.trim().toUpperCase()
  const region = input.region.trim()
  const sheet = input.sheet.trim()
  if (name.length < 2 || name.length > 48) throw new Error('Club name must be 2 to 48 characters.')
  if (abbreviation.length < 2 || abbreviation.length > 4) throw new Error('Abbreviation must be 2 to 4 letters.')
  if (region.length < 2 || region.length > 32) throw new Error('Choose a region.')
  if (input.league !== 'RLCS' && input.league !== 'CRL') throw new Error('Choose RLCS or CRL.')
  if (!sheet) throw new Error('Choose which season snapshot this club belongs beside.')
  const id = randomUUID()
  db.prepare(
    `INSERT INTO editor_clubs (
      id, name, abbreviation, region, league, sheet, source_team_id, status, logo_path, cash_cents, worth_cents, created_on
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'active', NULL, ?, ?, ?)`,
  ).run(id, name, abbreviation, region, input.league, sheet, clubMoney(input.cashCents, 'Starting funds'), clubMoney(input.worthCents, 'Estimated worth'), CAREER_REFERENCE_DAY)
  editorNews(db, `${name} joins the career world`, `Simulated club ${name} was created. The 2026 and 2027 source snapshots were not changed.`)
  const club = listEditorClubs(db).find((item) => item.id === id)
  if (!club) throw new Error('The club was not saved.')
  return club
}

export function updateEditorClub(
  db: DatabaseSync,
  clubId: string,
  input: {
    name: string
    abbreviation: string
    region: string
    league: string
    sheet: string
    cashCents: number
    worthCents: number
  },
): EditorClub {
  const current = listEditorClubs(db).find((item) => item.id === clubId)
  if (!current) throw new Error('Club was not found.')
  if (current.status !== 'active') throw new Error('An archived club stays unchanged so its history remains searchable.')
  const created = createEditorClub(db, input)
  db.prepare('DELETE FROM editor_clubs WHERE id = ?').run(created.id)
  db.prepare('DELETE FROM editor_news WHERE headline = ? AND body LIKE ?').run(
    `${created.name} joins the career world`,
    `%${created.name} was created%`,
  )
  db.prepare(
    `UPDATE editor_clubs
     SET name = ?, abbreviation = ?, region = ?, league = ?, sheet = ?, cash_cents = ?, worth_cents = ?
     WHERE id = ?`,
  ).run(created.name, created.abbreviation, created.region, created.league, created.sheet, created.cashCents, created.worthCents, clubId)
  const club = listEditorClubs(db).find((item) => item.id === clubId)
  if (!club) throw new Error('The club was not saved.')
  return club
}

export function replaceEditorClub(
  db: DatabaseSync,
  original: { name: string; abbreviation: string; region: string; league: string; sheet: string; teamId: string },
  replacement: {
    name: string
    abbreviation: string
    region: string
    league: string
    sheet: string
    cashCents: number
    worthCents: number
  },
  confirmed: boolean,
): EditorClub {
  if (confirmed !== true) throw new Error('Replacing a club needs confirmation. The old identity is archived.')
  const sourceId = original.teamId.trim()
  const sourceName = original.name.trim()
  if (!sourceId || !sourceName) throw new Error('Choose the club identity to archive.')
  const already = listEditorClubs(db).find((club) => club.status === 'archived' && club.sourceTeamId === sourceId && club.name === sourceName)
  if (!already) {
    db.prepare(
      `INSERT INTO editor_clubs (
        id, name, abbreviation, region, league, sheet, source_team_id, status, logo_path, cash_cents, worth_cents, created_on
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'archived', NULL, 0, 0, ?)`,
    ).run(
      randomUUID(),
      sourceName,
      original.abbreviation.trim().toUpperCase().slice(0, 4) || 'OLD',
      original.region,
      original.league,
      original.sheet,
      sourceId,
      CAREER_REFERENCE_DAY,
    )
  }
  db.prepare(`UPDATE editor_clubs SET status = 'archived' WHERE source_team_id = ? AND status = 'active'`).run(sourceId)
  const next = createEditorClub(db, replacement)
  db.prepare('UPDATE editor_clubs SET source_team_id = ? WHERE id = ?').run(sourceId, next.id)
  editorNews(
    db,
    `${sourceName} archived`,
    `Simulated replacement: ${next.name} takes the active slot. ${sourceName} remains searchable as an archived identity. The source snapshot file was not edited.`,
  )
  const club = listEditorClubs(db).find((item) => item.id === next.id)
  if (!club) throw new Error('The replacement club was not saved.')
  return club
}

function readAttributesInput(raw: Record<string, number> | undefined, name: string, ovr: number): Record<AttributeKey, number> {
  const base = attributesAround(name, ovr)
  if (!raw) return base
  const attributes = {} as Record<AttributeKey, number>
  for (const key of ATTRIBUTE_KEYS) attributes[key] = clampRating(raw[key] ?? base[key])
  return attributes
}

export function createEditorPlayer(
  db: DatabaseSync,
  input: {
    clubId: string | null
    displayName: string
    country: string
    ovr: number
    potential: number
    playstyle: string
    availability: string
    attributes?: Record<string, number>
  },
): EditorPlayer {
  const name = input.displayName.trim()
  const country = input.country.trim()
  if (name.length < 1 || name.length > 32) throw new Error('Player name must be 1 to 32 characters.')
  if (country.length < 1 || country.length > 48) throw new Error('Choose a nationality.')
  if (!Number.isInteger(input.ovr) || input.ovr < 0 || input.ovr > 100) throw new Error('Rating must be an integer from 0 to 100.')
  if (!Number.isInteger(input.potential) || input.potential < input.ovr || input.potential > 100) {
    throw new Error('Potential must be an integer from the rating up to 100.')
  }
  if (!(PLAYSTYLES as readonly string[]).includes(input.playstyle)) throw new Error('Choose one of the seven playstyles.')
  if (!(AVAILABILITY as readonly string[]).includes(input.availability)) throw new Error('Choose active, free agent, retired, or returning.')
  let clubId = input.clubId
  if (input.availability === 'retired' || input.availability === 'free_agent') clubId = null
  if (clubId) {
    const club = listEditorClubs(db).find((item) => item.id === clubId && item.status === 'active')
    if (!club) throw new Error('Choose an active club.')
  }
  const attributes = readAttributesInput(input.attributes, name, input.ovr)
  const id = randomUUID()
  db.prepare(
    `INSERT INTO editor_players (
      id, club_id, signed_career_id, display_name, country, ovr, potential, playstyle, attributes_json, availability, portrait_path, rating_provenance
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL, 'user_selected')`,
  ).run(id, clubId, name, country, input.ovr, input.potential, input.playstyle, JSON.stringify(attributes), input.availability)
  editorNews(db, `${name} created`, `Simulated player ${name} was added with an RL center rating of ${input.ovr}. This is not an official Rocket League rating.`)
  const player = listEditorPlayers(db).find((item) => item.id === id)
  if (!player) throw new Error('The player was not saved.')
  return player
}

export function updateEditorPlayer(
  db: DatabaseSync,
  playerId: string,
  input: {
    displayName: string
    country: string
    ovr: number
    potential: number
    playstyle: string
    availability: string
    attributes?: Record<string, number>
  },
): EditorPlayer {
  const current = listEditorPlayers(db).find((item) => item.id === playerId)
  if (!current) throw new Error('Player was not found.')
  const draft = createEditorPlayer(db, { ...input, clubId: current.clubId })
  db.prepare('DELETE FROM editor_players WHERE id = ?').run(draft.id)
  db.prepare('DELETE FROM editor_news WHERE body = ?').run(
    `Simulated player ${draft.displayName} was added with an RL center rating of ${draft.ovr}. This is not an official Rocket League rating.`,
  )
  let clubId = current.clubId
  if (draft.availability === 'retired' || draft.availability === 'free_agent') clubId = null
  db.prepare(
    `UPDATE editor_players
     SET club_id = ?, display_name = ?, country = ?, ovr = ?, potential = ?, playstyle = ?, attributes_json = ?, availability = ?, rating_provenance = 'user_edited'
     WHERE id = ?`,
  ).run(clubId, draft.displayName, draft.country, draft.ovr, draft.potential, draft.playstyle, JSON.stringify(draft.attributes), draft.availability, playerId)
  const player = listEditorPlayers(db).find((item) => item.id === playerId)
  if (!player) throw new Error('The player was not saved.')
  return player
}

export function assignEditorPlayer(db: DatabaseSync, playerId: string, clubId: string | null): EditorPlayer {
  const player = listEditorPlayers(db).find((item) => item.id === playerId)
  if (!player) throw new Error('Player was not found.')
  if (player.availability === 'retired') throw new Error('Mark a retired player as returning before adding them to a roster.')
  if (clubId) {
    const club = listEditorClubs(db).find((item) => item.id === clubId && item.status === 'active')
    if (!club) throw new Error('Choose an active club.')
    db.prepare(`UPDATE editor_players SET club_id = ?, availability = 'active' WHERE id = ?`).run(clubId, playerId)
    editorNews(db, `${player.displayName} joins ${club.name}`, `Simulated roster move. ${player.displayName} is on ${club.name} only.`)
  } else {
    db.prepare(`UPDATE editor_players SET club_id = NULL, availability = 'free_agent' WHERE id = ?`).run(playerId)
    editorNews(db, `${player.displayName} is a free agent`, 'Simulated release. The player is not on an active club roster.')
  }
  const updated = listEditorPlayers(db).find((item) => item.id === playerId)
  if (!updated) throw new Error('The roster move was not saved.')
  return updated
}

export type MarketPlayer = EditorPlayer & {
  clubName: string | null
  minimumFeeCents: number
  askCents: number
}

export function searchMarket(
  db: DatabaseSync,
  careerId: string,
  filter: { query?: string; playstyle?: string; country?: string; minOvr?: number; maxOvr?: number } = {},
): MarketPlayer[] {
  if (!getCareer(db, careerId)) throw new Error('Career was not found.')
  const taken = new Set(
    (db.prepare('SELECT editor_player_id FROM people WHERE career_id = ? AND editor_player_id IS NOT NULL').all(careerId) as Array<{
      editor_player_id: string
    }>).map((row) => row.editor_player_id),
  )
  const clubs = listEditorClubs(db)
  const needle = filter.query?.trim().toLowerCase() ?? ''
  return listEditorPlayers(db)
    .filter((player) => {
      if (player.signedCareerId || taken.has(player.id) || player.availability === 'retired') return false
      if (needle && !player.displayName.toLowerCase().includes(needle) && !(player.country ?? '').toLowerCase().includes(needle)) return false
      if (filter.playstyle && player.playstyle !== filter.playstyle) return false
      if (filter.country && (player.country ?? '').toLowerCase() !== filter.country.trim().toLowerCase()) return false
      if (filter.minOvr !== undefined && player.ovr < filter.minOvr) return false
      if (filter.maxOvr !== undefined && player.ovr > filter.maxOvr) return false
      return true
    })
    .map((player) => ({
      ...player,
      clubName: clubs.find((club) => club.id === player.clubId)?.name ?? null,
      minimumFeeCents: player.clubId ? player.ovr * 20_000 : 0,
      askCents: expectedMonthlyCents(player.ovr, player.potential),
    }))
}

export function signTransfer(
  db: DatabaseSync,
  careerId: string,
  editorPlayerId: string,
  terms: ContractTerms,
): { status: 'rejected' | 'counter' | 'signed'; note: string; personId: string | null } {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canOfferContract(career.role)) throw new Error('This role cannot sign club contracts or spend club cash.')
  const player = listEditorPlayers(db).find((item) => item.id === editorPlayerId)
  if (!player) throw new Error('Player was not found.')
  if (player.availability === 'retired') throw new Error('Mark a retired player as returning before a club can sign them.')
  if (player.signedCareerId) throw new Error('This player already has an active club registration.')
  const duplicate = db.prepare('SELECT id FROM people WHERE career_id = ? AND editor_player_id = ?').get(careerId, player.id)
  if (duplicate) throw new Error('This player is already on the roster.')
  validateTerms(terms)
  const minimumFee = player.clubId ? player.ovr * 20_000 : 0
  if (terms.transferFeeCents < minimumFee) {
    return {
      status: 'counter',
      note: `The selling club wants ${minimumFee} cents. The player stayed put and no money moved.`,
      personId: null,
    }
  }
  const ask = adjustedAsk(expectedMonthlyCents(player.ovr, player.potential), fictionalTraits(player.displayName))
  const decision = judgeOffer(ask, terms.monthlySalaryCents)
  if (decision === 'reject') {
    return { status: 'rejected', note: `${player.displayName} rejected the offer. No money moved.`, personId: null }
  }
  if (decision === 'counter') {
    return {
      status: 'counter',
      note: `${player.displayName} countered at ${ask} cents per month. Nothing is paid until that salary is offered.`,
      personId: null,
    }
  }
  assertWageRoom(db, career, terms.monthlySalaryCents)
  assertStartCash(db, career.id, immediateDue(terms))
  db.exec('BEGIN')
  try {
    const personId = insertPerson(db, careerId, {
      kind: 'imported',
      displayName: player.displayName,
      country: player.country,
      starterSlot: null,
      ovr: player.ovr,
      potential: player.potential,
      playstyle: player.playstyle,
      ratingProvenance: 'user_selected',
    })
    writeAttributes(db, personId, player.attributes)
    if (player.portraitPath) {
      db.prepare(`UPDATE people SET portrait_path = ?, portrait_status = 'user_upload' WHERE id = ?`).run(player.portraitPath, personId)
    }
    db.prepare('UPDATE people SET editor_player_id = ? WHERE id = ?').run(player.id, personId)
    const homeClub = career.teamId.startsWith('editor:') ? career.teamId.slice('editor:'.length) : null
    db.prepare(`UPDATE editor_players SET signed_career_id = ?, club_id = ?, availability = 'active' WHERE id = ?`).run(
      careerId,
      homeClub,
      player.id,
    )
    const contractId = insertContractRow(db, career, personId, terms, 'offered', 'offered', null)
    activateContract(db, career, contractId, terms.monthlySalaryCents, terms)
    closeExpectation(db, career, personId, 'transfer', true)
    settleDueUnlocked(db, careerId)
    const openSlot = [0, 1, 2].find((slot) => !listPeople(db, careerId).some((person) => person.starterSlot === slot))
    const slot = openSlot ?? 2
    db.prepare('UPDATE people SET starter_slot = NULL WHERE career_id = ? AND starter_slot = ?').run(careerId, slot)
    db.prepare('UPDATE people SET starter_slot = ? WHERE id = ?').run(slot, personId)
    recordHistory(db, careerId, personId, 'signed', `Registered to ${career.teamName}. The first salary is due on ${career.currentDay}. Later salaries stay scheduled.`)
    recordEvent(db, {
      careerId,
      kind: 'transfer',
      subjectId: personId,
      headline: `${player.displayName} signed for ${career.teamName}`,
      body: `Simulated career story. The first salary was due on ${career.currentDay} and was posted once. Remaining months stay scheduled.`,
      createdOn: career.currentDay,
      key: `transfer:${careerId}:${player.id}`,
    })
    db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
      randomUUID(),
      careerId,
      `Simulated transfer: ${player.displayName} joined ${career.teamName}. The signing bonus and the first monthly salary were due on ${career.currentDay} and were posted once. Later salaries stay scheduled. This is not a real-world announcement.`,
      career.currentDay,
      'in_universe_generated',
    )
    db.exec('COMMIT')
    return { status: 'signed', note: `${player.displayName} is in the lineup. The due payments were posted once.`, personId }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function setEditorPortrait(db: DatabaseSync, playerId: string, relativePath: string): EditorPlayer {
  const result = db.prepare('UPDATE editor_players SET portrait_path = ? WHERE id = ?').run(relativePath, playerId)
  if (Number(result.changes) !== 1) throw new Error('Player was not found.')
  const player = listEditorPlayers(db).find((item) => item.id === playerId)
  if (!player) throw new Error('Player was not found.')
  return player
}

export function createCareerFromEditor(
  db: DatabaseSync,
  input: CreateCareerInput,
  clubId: string,
  nowIso = new Date().toISOString(),
  otherTeams: Array<{ team: string; teamId: string; hasPlayers?: boolean }> = [],
): CareerRecord {
  const club = listEditorClubs(db).find((item) => item.id === clubId && item.status === 'active')
  if (!club) throw new Error('Choose an active club.')
  const roster = listEditorPlayers(db, club.id).filter((player) => player.availability === 'active' || player.availability === 'returning')
  if (roster.length === 0) throw new Error('Add an active player before starting a career with this club.')
  const taken = roster.find((player) => player.signedCareerId)
  if (taken) throw new Error(`${taken.displayName} is already signed to another career.`)
  const season = club.sheet.includes('2026') ? '2026' : '2027'
  const team: RosterTeam = {
    sheet: club.sheet,
    league: club.league,
    season,
    event: 'Career editor club',
    region: club.region,
    team: club.name,
    teamId: `editor:${club.id}`,
    players: roster.map((player) => player.displayName),
    rosterStatus: 'editor',
    eventParticipation: 'simulated',
  }
  const career = createCareer(db, { ...input, sheet: club.sheet, teamId: team.teamId }, team, nowIso, otherTeams, {
    openingCashCents: club.cashCents,
    blueprints: roster.map((player) => ({
      editorPlayerId: player.id,
      displayName: player.displayName,
      country: player.country,
      ovr: player.ovr,
      potential: player.potential,
      playstyle: player.playstyle,
      attributes: player.attributes,
      portraitPath: player.portraitPath,
    })),
  })
  const mark = db.prepare('UPDATE editor_players SET signed_career_id = ? WHERE id = ? AND signed_career_id IS NULL')
  for (const player of roster) mark.run(career.id, player.id)
  return career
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

function recordEvent(
  db: DatabaseSync,
  event: { careerId: string; kind: string; subjectId: string | null; headline: string; body: string; createdOn: string; key: string },
): void {
  const existing = db.prepare('SELECT id FROM career_events WHERE idempotency_key = ?').get(event.key)
  if (existing) return
  db.prepare(
    `INSERT INTO career_events (id, career_id, kind, subject_id, headline, body, created_on, idempotency_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(randomUUID(), event.careerId, event.kind, event.subjectId, event.headline, event.body, event.createdOn, event.key)
}

function recordHistory(db: DatabaseSync, careerId: string, personId: string, kind: string, detail: string): void {
  const career = getCareer(db, careerId)
  db.prepare(
    `INSERT INTO person_history (id, career_id, person_id, kind, detail, recorded_on) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(randomUUID(), careerId, personId, kind, detail, career?.currentDay ?? CAREER_REFERENCE_DAY)
}

function applyMorale(db: DatabaseSync, person: PersonRecord, moraleDelta: number, relationshipDelta: number): void {
  db.prepare('UPDATE people SET morale = ?, relationship_management = ? WHERE id = ?').run(
    clampRating(person.morale + moraleDelta),
    clampRating(person.relationshipManagement + relationshipDelta),
    person.id,
  )
}

function shiftConfidence(db: DatabaseSync, careerId: string, delta: number): void {
  if (delta === 0) return
  db.prepare('UPDATE careers SET board_confidence = MAX(0, MIN(100, board_confidence + ?)) WHERE id = ?').run(delta, careerId)
}

function settleKind(db: DatabaseSync, career: CareerRecord, kind: string, keptFor: (person: PersonRecord) => boolean | null): void {
  const open = db
    .prepare(`SELECT id, person_id, conversation_id FROM expectations WHERE career_id = ? AND kind = ? AND status = 'open'`)
    .all(career.id, kind) as Array<{ id: string; person_id: string; conversation_id: string | null }>
  for (const row of open) {
    const person = getPerson(db, career.id, row.person_id)
    if (!person) continue
    const kept = keptFor(person)
    if (kept === null) continue
    const outcome = kind === 'playing_time'
      ? promiseOutcome(kept)
      : kept
        ? { moraleDelta: 4, relationshipDelta: 2, confidenceDelta: 1, note: 'The training promise was kept.' }
        : { moraleDelta: -4, relationshipDelta: -3, confidenceDelta: -1, note: 'The training promise was broken once.' }
    applyMorale(db, person, outcome.moraleDelta, outcome.relationshipDelta)
    db.prepare(`UPDATE expectations SET status = ?, note = ? WHERE id = ?`).run(kept ? 'kept' : 'broken', outcome.note, row.id)
    shiftConfidence(db, career.id, outcome.confidenceDelta)
    db.prepare(
      `INSERT INTO board_decisions (id, career_id, kind, status, amount_cents, note, created_on, decided_on)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
    ).run(randomUUID(), career.id, kind, kept ? 'kept' : 'broken', outcome.note, career.currentDay, career.currentDay)
    if (row.conversation_id) {
      db.prepare(
        `INSERT INTO messages (id, conversation_id, career_id, sender_kind, sender_name, body, created_on)
         VALUES (?, ?, ?, 'coach', 'Head coach', ?, ?)`,
      ).run(randomUUID(), row.conversation_id, career.id, outcome.note, career.currentDay)
    }
  }
}

function settlePlayingTime(db: DatabaseSync, career: CareerRecord): void {
  settleKind(db, career, 'playing_time', (person) => person.starterSlot !== null)
}

function closeExpectation(db: DatabaseSync, career: CareerRecord, personId: string, kind: string, kept: boolean): void {
  settleKind(db, career, kind, (person) => (person.id === personId ? kept : null))
}

export type CareerEvent = {
  id: string
  careerId: string
  kind: string
  subjectId: string | null
  headline: string
  body: string
  createdOn: string
}

export function listCareerEvents(db: DatabaseSync, careerId: string): CareerEvent[] {
  if (!getCareer(db, careerId)) throw new Error('Career was not found.')
  const rows = db
    .prepare('SELECT * FROM career_events WHERE career_id = ? ORDER BY created_on, headline')
    .all(careerId) as Array<{
    id: string
    career_id: string
    kind: string
    subject_id: string | null
    headline: string
    body: string
    created_on: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    kind: row.kind,
    subjectId: row.subject_id,
    headline: row.headline,
    body: row.body,
    createdOn: row.created_on,
  }))
}

export type PersonHistoryRecord = {
  id: string
  kind: string
  detail: string
  recordedOn: string
}

export function listPersonHistory(db: DatabaseSync, careerId: string, personId: string): PersonHistoryRecord[] {
  if (!getPerson(db, careerId, personId)) throw new Error('Player was not found.')
  const rows = db
    .prepare('SELECT id, kind, detail, recorded_on FROM person_history WHERE career_id = ? AND person_id = ? ORDER BY recorded_on, id')
    .all(careerId, personId) as Array<{ id: string; kind: string; detail: string; recorded_on: string }>
  return rows.map((row) => ({ id: row.id, kind: row.kind, detail: row.detail, recordedOn: row.recorded_on }))
}

export type ChatMessage = {
  id: string
  senderKind: string
  senderName: string
  body: string
  createdOn: string
}

export type ConversationRecord = {
  id: string
  careerId: string
  personId: string
  personName: string
  topic: string
  status: string
  createdOn: string
  messages: ChatMessage[]
}

function ensurePlayingTimeChat(db: DatabaseSync, careerId: string): void {
  const career = getCareer(db, careerId)
  if (!career) return
  for (const speaker of listPeople(db, careerId).filter((person) => person.kind !== 'staff')) {
    const topic = `playing_time:${speaker.id}`
    const existing = db.prepare('SELECT id FROM conversations WHERE career_id = ? AND topic = ?').get(careerId, topic)
    if (existing) continue
    const id = randomUUID()
    try {
      db.prepare(
        `INSERT INTO conversations (id, career_id, person_id, topic, status, created_on) VALUES (?, ?, ?, ?, 'open', ?)`,
      ).run(id, careerId, speaker.id, topic, career.currentDay)
    } catch {
      continue
    }
    db.prepare(
      `INSERT INTO messages (id, conversation_id, career_id, sender_kind, sender_name, body, created_on)
       VALUES (?, ?, ?, 'player', ?, ?, ?)`,
    ).run(
      randomUUID(),
      id,
      careerId,
      speaker.displayName,
      `${speaker.displayName} asks to start the next match. Can you keep me in the lineup?`,
      career.currentDay,
    )
  }
}

export function listConversations(db: DatabaseSync, careerId: string): ConversationRecord[] {
  if (!getCareer(db, careerId)) throw new Error('Career was not found.')
  ensurePlayingTimeChat(db, careerId)
  const rows = db
    .prepare(
      `SELECT c.id, c.career_id, c.person_id, c.topic, c.status, c.created_on, p.display_name
       FROM conversations c JOIN people p ON p.id = c.person_id
       WHERE c.career_id = ? ORDER BY c.created_on`,
    )
    .all(careerId) as Array<{
    id: string
    career_id: string
    person_id: string
    topic: string
    status: string
    created_on: string
    display_name: string
  }>
  return rows.map((row) => ({
    id: row.id,
    careerId: row.career_id,
    personId: row.person_id,
    personName: row.display_name,
    topic: row.topic,
    status: row.status,
    createdOn: row.created_on,
    messages: (
      db.prepare('SELECT id, sender_kind, sender_name, body, created_on FROM messages WHERE conversation_id = ? ORDER BY rowid').all(row.id) as Array<{
        id: string
        sender_kind: string
        sender_name: string
        body: string
        created_on: string
      }>
    ).map((message) => ({
      id: message.id,
      senderKind: message.sender_kind,
      senderName: message.sender_name,
      body: message.body,
      createdOn: message.created_on,
    })),
  }))
}

export function replyToChat(db: DatabaseSync, careerId: string, conversationId: string, choice: string): ConversationRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canEditLineup(career.role)) throw new Error('This role can read team chats and cannot set the lineup.')
  if (!(CHAT_CHOICES as readonly string[]).includes(choice)) throw new Error('Choose a saved response.')
  const conversation = listConversations(db, careerId).find((item) => item.id === conversationId)
  if (!conversation) throw new Error('Conversation was not found.')
  if (conversation.status !== 'open') throw new Error('This conversation is already saved.')
  const person = getPerson(db, careerId, conversation.personId)
  if (!person) throw new Error('Player was not found.')
  const effect = chatChoiceEffect(choice as (typeof CHAT_CHOICES)[number], person)
  const beforeCash = accountBalances(db, careerId).find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
  db.exec('BEGIN')
  try {
    applyMorale(db, person, effect.moraleDelta, effect.relationshipDelta)
    const userLine =
      choice === 'promise_start'
        ? 'You start the next match.'
        : choice === 'promise_training'
          ? 'We will train with you before the next match.'
          : choice === 'bench_this_week'
            ? 'You will stay on the bench this week.'
            : 'We will decide closer to the match.'
    db.prepare(
      `INSERT INTO messages (id, conversation_id, career_id, sender_kind, sender_name, body, created_on)
       VALUES (?, ?, ?, 'user', ?, ?, ?)`,
    ).run(randomUUID(), conversationId, careerId, career.characterName, userLine, career.currentDay)
    db.prepare(
      `INSERT INTO messages (id, conversation_id, career_id, sender_kind, sender_name, body, created_on)
       VALUES (?, ?, ?, 'coach', 'Head coach', ?, ?)`,
    ).run(randomUUID(), conversationId, careerId, effect.coachLine, career.currentDay)
    if (effect.expectation) {
      db.prepare(
        `INSERT INTO expectations (id, career_id, person_id, conversation_id, kind, status, promised_on, note)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      ).run(
        randomUUID(),
        careerId,
        person.id,
        conversationId,
        effect.expectation,
        career.currentDay,
        `Private promise for ${person.displayName}: ${effect.expectation}.`,
      )
      if (effect.expectation === 'playing_time' && person.starterSlot === null) {
        const openSlot = [0, 1, 2].find((slot) => !listPeople(db, careerId).some((item) => item.starterSlot === slot))
        const slot = openSlot ?? 2
        db.prepare('UPDATE people SET starter_slot = NULL WHERE career_id = ? AND starter_slot = ?').run(careerId, slot)
        db.prepare('UPDATE people SET starter_slot = ? WHERE id = ?').run(slot, person.id)
      }
    }
    if (choice === 'bench_this_week') {
      db.prepare('UPDATE people SET starter_slot = NULL WHERE id = ?').run(person.id)
    }
    shiftConfidence(db, careerId, effect.confidenceDelta)
    db.prepare(
      `INSERT INTO board_decisions (id, career_id, kind, status, amount_cents, note, created_on, decided_on)
       VALUES (?, ?, ?, 'noted', 0, ?, ?, ?)`,
    ).run(randomUUID(), careerId, effect.expectation ?? 'conversation', effect.boardNote, career.currentDay, career.currentDay)
    db.prepare(`UPDATE conversations SET status = 'resolved' WHERE id = ?`).run(conversationId)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const cash = accountBalances(db, careerId).find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
  if (cash !== beforeCash) throw new Error('A chat decision changed club cash.')
  const saved = listConversations(db, careerId).find((item) => item.id === conversationId)
  if (!saved) throw new Error('The conversation was not saved.')
  return saved
}

const PROMISE_KINDS = ['playing_time', 'training', 'contract', 'transfer', 'objective'] as const

export function recordExpectation(db: DatabaseSync, careerId: string, personId: string, kind: string): void {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canEditLineup(career.role)) throw new Error('This role can read promises and cannot make one.')
  if (!(PROMISE_KINDS as readonly string[]).includes(kind)) throw new Error('Choose a playing time, training, contract, transfer, or objective promise.')
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  const existing = db
    .prepare(`SELECT id FROM expectations WHERE career_id = ? AND person_id = ? AND kind = ? AND status = 'open'`)
    .get(careerId, personId, kind)
  if (existing) return
  db.prepare(
    `INSERT INTO expectations (id, career_id, person_id, conversation_id, kind, status, promised_on, note)
     VALUES (?, ?, ?, NULL, ?, 'open', ?, ?)`,
  ).run(randomUUID(), careerId, personId, kind, career.currentDay, `Private ${kind} promise for ${person.displayName}.`)
}

export type CarPreset = {
  body: string
  paint: string
  wheels: string
  boost: string
  trail: string
  goalExplosion: string
  decal: string
  forceTeamDecal: 0
  provenance: 'unknown' | 'user_selected'
}

export function getCarPreset(db: DatabaseSync, careerId: string, personId: string): CarPreset {
  if (!getPerson(db, careerId, personId)) throw new Error('Player was not found.')
  const row = db.prepare('SELECT * FROM car_presets WHERE person_id = ?').get(personId) as
    | { body: string; paint: string; wheels: string; boost: string; trail: string; goal_explosion: string; decal?: string; provenance: 'user_selected' }
    | undefined
  if (!row) {
    return { body: '', paint: '', wheels: '', boost: '', trail: '', goalExplosion: '', decal: '', forceTeamDecal: 0, provenance: 'unknown' }
  }
  return {
    body: row.body,
    paint: row.paint,
    wheels: row.wheels,
    boost: row.boost,
    trail: row.trail,
    goalExplosion: row.goal_explosion,
    decal: row.decal ?? '',
    forceTeamDecal: 0,
    provenance: row.provenance,
  }
}

export function setCarPreset(
  db: DatabaseSync,
  careerId: string,
  personId: string,
  input: { body: string; paint: string; wheels: string; boost: string; trail: string; goalExplosion: string; decal?: string; forceTeamDecal?: boolean },
): CarPreset {
  const person = getPerson(db, careerId, personId)
  if (!person) throw new Error('Player was not found.')
  if (person.kind !== 'created' && person.ratingProvenance !== 'user_selected') {
    throw new Error('No verified preset is on file for this player. This save will not invent one.')
  }
  if (input.forceTeamDecal) throw new Error('Team decals are not forced.')
  const decal = (input.decal ?? '').trim()
  const fields = [input.body, input.paint, input.wheels, input.boost, input.trail, input.goalExplosion, decal]
  if (fields.some((field) => field.trim().length > 40)) throw new Error('Each preset field must be 40 characters or fewer.')
  db.prepare(
    `INSERT INTO car_presets (person_id, body, paint, wheels, boost, trail, goal_explosion, decal, force_team_decal, provenance)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'user_selected')
     ON CONFLICT(person_id) DO UPDATE SET
       body = excluded.body, paint = excluded.paint, wheels = excluded.wheels, boost = excluded.boost,
       trail = excluded.trail, goal_explosion = excluded.goal_explosion, decal = excluded.decal, force_team_decal = 0, provenance = 'user_selected'`,
  ).run(personId, input.body.trim(), input.paint.trim(), input.wheels.trim(), input.boost.trim(), input.trail.trim(), input.goalExplosion.trim(), decal)
  return getCarPreset(db, careerId, personId)
}

const MOCK_BRIDGE_TOKEN = 'rlcentermocktoken1'

function applyMockSession(db: DatabaseSync, career: CareerRecord, fixture: FixtureRecord, messages: ReturnType<typeof mockMatchScript>, token: string): FixtureRecord {
  const outcome = reduceBridge(messages, token)
  if (outcome.status === 'rejected') throw new Error(outcome.reason)
  if (fixture.status !== 'scheduled') throw new Error('This match already has a saved result.')
  const starters = assertThreeStarters(db, career.id)
  db.exec('BEGIN')
  try {
    outcome.eventIds.forEach((eventId, index) => {
      db.prepare(
        `INSERT INTO plugin_events (id, career_id, fixture_id, event_id, sequence, kind, source) VALUES (?, ?, ?, ?, ?, ?, 'mock_bridge')`,
      ).run(randomUUID(), career.id, fixture.id, eventId, index + 1, outcome.status)
    })
    if (outcome.status === 'cancelled') {
      db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
        randomUUID(),
        career.id,
        'The mock bridge cancelled the match. No score was invented.',
        career.currentDay,
        'mock_bridge',
      )
      db.exec('COMMIT')
      const current = listFixtures(db, career.id).find((item) => item.id === fixture.id)
      if (!current) throw new Error('The match was not saved.')
      return current
    }
    if (outcome.status !== 'result') throw new Error('The bridge did not send a result.')
    const expected = new Set(starters.map((person) => person.displayName))
    const received = new Set(outcome.players.map((player) => player.name))
    if (expected.size !== received.size || [...expected].some((name) => !received.has(name))) {
      throw new Error('The result names a player who is not in the saved lineup. Nothing was written.')
    }
    db.prepare(`UPDATE fixtures SET status = 'simulated', your_score = ?, opponent_score = ?, result_source = 'mock_bridge' WHERE id = ?`).run(
      outcome.yourScore,
      outcome.opponentScore,
      fixture.id,
    )
    const won = outcome.yourScore > outcome.opponentScore
    for (const line of outcome.players) {
      const person = starters.find((item) => item.displayName === line.name)
      if (!person) continue
      db.prepare(
        'UPDATE people SET games = games + 1, wins = wins + ?, goals = goals + ?, assists = assists + ?, saves = saves + ?, shots = shots + ? WHERE id = ?',
      ).run(won ? 1 : 0, line.goals, line.assists, line.saves, line.shots, person.id)
    }
    recordMatch(db, career.id, career.teamId, career.teamName, fixture.opponentTeamId, fixture.opponentName, outcome.yourScore, outcome.opponentScore)
    settleKind(db, career, 'training', () => false)
    settlePlayingTime(db, career)
    recordEvent(db, {
      careerId: career.id,
      kind: 'mock_bridge',
      subjectId: fixture.id,
      headline: `Mock bridge ${outcome.yourScore}-${outcome.opponentScore} against ${fixture.opponentName}`,
      body: 'Mock bridge result. Not a Rocket League match. The BakkesMod plugin was not connected.',
      createdOn: career.currentDay,
      key: `mock:${fixture.id}`,
    })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const saved = listFixtures(db, career.id).find((item) => item.id === fixture.id)
  if (!saved) throw new Error('The match was not saved.')
  return saved
}

export function runMockBridge(db: DatabaseSync, careerId: string): FixtureRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canPlayMatch(career.role)) throw new Error('This role cannot file a played match. Simulate the fixture for a career-simulation result.')
  const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled' && (item.homeTeamId == null || item.homeTeamId === career.teamId || item.opponentTeamId === career.teamId))
  if (!fixture) throw new Error('No scheduled match is saved.')
  const starters = assertThreeStarters(db, careerId)
  const players = starters.map((person, index) => ({
    name: person.displayName,
    goals: 1,
    assists: index === 0 ? 1 : 0,
    saves: index === 0 ? 1 : 0,
    shots: 2,
  }))
  return applyMockSession(
    db,
    career,
    fixture,
    mockMatchScript({ token: MOCK_BRIDGE_TOKEN, fixtureId: fixture.id, yourScore: 3, opponentScore: 1, players, nonce: randomUUID() }),
    MOCK_BRIDGE_TOKEN,
  )
}

export function cancelMockBridge(db: DatabaseSync, careerId: string): FixtureRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canPlayMatch(career.role)) throw new Error('This role cannot file a played match. Simulate the fixture for a career-simulation result.')
  const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled' && (item.homeTeamId == null || item.homeTeamId === career.teamId || item.opponentTeamId === career.teamId))
  if (!fixture) throw new Error('No scheduled match is saved.')
  return applyMockSession(db, career, fixture, mockCancelScript(MOCK_BRIDGE_TOKEN, fixture.id, randomUUID()), MOCK_BRIDGE_TOKEN)
}

export function acceptPluginEvent(db: DatabaseSync, careerId: string, messages: BridgeMessage[], token: string, witnessId: string): FixtureRecord {
  const career = getCareer(db, careerId)
  if (!career) throw new Error('Career was not found.')
  if (!canPlayMatch(career.role)) throw new Error('This role cannot file a played match. Simulate the fixture for a career-simulation result.')
  const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled' && (item.homeTeamId == null || item.homeTeamId === career.teamId || item.opponentTeamId === career.teamId))
  if (!fixture) throw new Error('No scheduled match is saved.')
  const witness = consumeMatchWitness(witnessId)
  if (!witness?.connectionAuthenticated || !witness.matchArmed || !witness.sawMatchStart) {
    throw new Error('A genuine result needs an authenticated plugin, an armed match, and a match-start event. Nothing was written.')
  }
  const outcome = reduceBridge(messages, token, { matchToken: witness.matchToken })
  if (outcome.status === 'rejected') throw new Error(outcome.reason)
  if (outcome.status === 'pending') throw new Error('The bridge has not finished the match.')
  if (outcome.fixtureId !== fixture.id) throw new Error('The bridge named a different match. Nothing was written.')
  const starters = assertThreeStarters(db, career.id)
  if (!messages.some((message) => message.type === 'match-start')) {
    throw new Error('A result needs a match-start event. Nothing was written.')
  }
  if (outcome.status === 'result') {
    const expected = new Set(starters.map((person) => person.displayName))
    const received = new Set(outcome.players.map((player) => player.name))
    if (expected.size !== received.size || [...expected].some((name) => !received.has(name))) {
      throw new Error('The result names a player who is not in the saved lineup. Nothing was written.')
    }
    if (witness.platform !== 'win32' || process.platform !== 'win32') {
      throw new Error('This process is not Windows. The fixture stays scheduled. A DLL file cannot make this result genuine.')
    }
  }
  db.exec('BEGIN')
  try {
    outcome.eventIds.forEach((eventId, index) => {
      db.prepare(
        `INSERT INTO plugin_events (id, career_id, fixture_id, event_id, sequence, kind, source) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(randomUUID(), career.id, fixture.id, eventId, index + 1, outcome.status, outcome.status === 'result' ? 'rocket_league' : 'bridge_cancel')
    })
    if (outcome.status === 'cancelled') {
      db.prepare('INSERT INTO notifications (id, career_id, body, created_on, kind) VALUES (?, ?, ?, ?, ?)').run(
        randomUUID(),
        career.id,
        'The match was cancelled on the bridge. The scheduled fixture was kept.',
        career.currentDay,
        'bridge_cancel',
      )
      db.exec('COMMIT')
      const current = listFixtures(db, career.id).find((item) => item.id === fixture.id)
      if (!current) throw new Error('The match was not saved.')
      return current
    }
    const expected = new Set(starters.map((person) => person.displayName))
    const received = new Set(outcome.players.map((player) => player.name))
    if (expected.size !== received.size || [...expected].some((name) => !received.has(name))) {
      throw new Error('The result names a player who is not in the saved lineup. Nothing was written.')
    }
    matchDay(db,career,fixture)
    const series = addGame(db,fixture.id,{us:outcome.yourScore,them:outcome.opponentScore,source:'rocket_league'},fixture.bestOf)
    const won = outcome.yourScore > outcome.opponentScore
    for (const line of outcome.players) {
      const person = starters.find((item) => item.displayName === line.name)
      if (!person) continue
      db.prepare(
        'UPDATE people SET games = games + 1, wins = wins + ?, goals = goals + ?, assists = assists + ?, saves = saves + ?, shots = shots + ? WHERE id = ?',
      ).run(won ? 1 : 0, line.goals, line.assists, line.saves, line.shots, person.id)
    }
    if (series.finished) {
      finalizeSeries(db,career,fixture,series)
      advanceBracket(db,career)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const saved = listFixtures(db, career.id).find((item) => item.id === fixture.id)
  if (!saved) throw new Error('The match was not saved.')
  return saved
}
