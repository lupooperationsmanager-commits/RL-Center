import type { CareerRole, Difficulty, SeriesLength } from '@rl-center/domain'

export type RosterEntry = {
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

export type Career = {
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
  developmentSpeed?: string
  tactic?: string
  boardConfidence?: number
  createdAt: string
  updatedAt: string
}

export type Person = {
  id: string
  careerId: string
  kind: 'imported' | 'created' | 'staff'
  displayName: string
  country: string | null
  starterSlot: number | null
  ovr: number
  potential: number
  playstyle: string
  ratingProvenance: 'rl_center_estimate' | 'user_selected' | 'user_edited'
  portraitStatus: 'missing' | 'user_upload'
  portraitPath: string | null
  portraitDataUrl: string | null
  games: number
  wins: number
  goals: number
  assists: number
  saves: number
  shots: number
  morale?: number
  relationshipManagement?: number
  ambition?: number
  loyalty?: number
  professionalism?: number
  confidence?: number
  adaptability?: number
  traitConsistency?: number
  attributes: Record<string, number>
}

export type Conversation = {
  id: string
  careerId: string
  personId: string
  personName: string
  topic: string
  status: string
  createdOn: string
  messages: Array<{ id: string; senderKind: string; senderName: string; body: string; createdOn: string }>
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

export type PersonHistoryRecord = {
  id: string
  kind: string
  detail: string
  recordedOn: string
}

export type Fixture = {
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
  resultSource?: string | null
  opponentPlayers?: string[]
}

export type SeasonRecord = {
  id: string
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
  seasonId: string
  competition: string
  teamId: string
  teamName: string
  wonOn: string
  prizeCents: number
  provenance: string
}

export type StandingHistoryRecord = StandingRecord & {
  seasonId: string
  seasonNumber: number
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
  contractId: string
  personId: string
  personName: string
  kind: string
  dueOn: string | null
  amountCents: number
  status: string
}

export type StandingRecord = {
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
  kind: string
  status: string
  amountCents: number
  note: string
  createdOn: string
  decidedOn: string | null
}

export type Notice = {
  id: string
  careerId: string
  body: string
  createdOn: string
  kind: string
}

export type Finance = {
  accounts: Array<{ id: string; kind: string; name: string; personId?: string | null; balanceCents: number }>
  lines: Array<{
    entryId: string
    postedOn: string
    memo: string
    accountName: string
    debitCents: number
    creditCents: number
  }>
}

export type CreateCareerPayload = {
  name: string
  role: string
  characterName: string
  country: string
  sheet: string
  teamId: string
  seriesLength: string
  difficulty: string
  startingRating: number | null
}

export type Bootstrap = {
  productName: string
  appId: string
  userData: string
  databaseFile: string
  referenceDate: string
  logoNote: string
  rosters: RosterEntry[]
}

export type RlCenterApi = {
  bootstrap: () => Promise<Bootstrap>
  listCareers: () => Promise<Career[]>
  createCareer: (input: CreateCareerPayload) => Promise<Career>
  deleteCareer: (id: string) => Promise<boolean>
  getCareer: (id: string) => Promise<Career | null>
  advanceDay: (id: string) => Promise<Career>
  renameCareer: (id: string, name: string) => Promise<Career>
  saveCareer: (id: string) => Promise<Career>
  getFinance: (id: string) => Promise<Finance>
  listPeople: (id: string) => Promise<Person[]>
  setStarter: (careerId: string, personId: string, slot: number) => Promise<Person>
  setOvr: (careerId: string, personId: string, ovr: number) => Promise<Person>
  setPortrait: (careerId: string, personId: string, encoded: string) => Promise<Person>
  listFixtures: (id: string) => Promise<Fixture[]>
  simulateFixture: (id: string) => Promise<Fixture>
  listNotices: (id: string) => Promise<Notice[]>
  listContracts: (id: string) => Promise<ContractRecord[]>
  offerContract: (careerId: string, personId: string, terms: ContractTerms) => Promise<ContractRecord>
  requestOwnContract: (id: string) => Promise<ContractRecord>
  respondToContract: (careerId: string, contractId: string, action: 'accept' | 'reject' | 'counter', monthlyCents?: number) => Promise<ContractRecord>
  releaseContract: (careerId: string, contractId: string) => Promise<ContractRecord>
  renewContract: (careerId: string, contractId: string, terms: ContractTerms) => Promise<ContractRecord>
  hireStaff: (careerId: string, name: string) => Promise<Person>
  listPayments: (id: string) => Promise<PaymentRecord[]>
  listStandings: (id: string) => Promise<StandingRecord[]>
  listSeasons: (id: string) => Promise<SeasonRecord[]>
  listTrophies: (id: string) => Promise<TrophyRecord[]>
  listHistory: (id: string) => Promise<StandingHistoryRecord[]>
  rolloverSeason: (id: string) => Promise<SeasonRecord>
  listDecisions: (id: string) => Promise<BoardDecision[]>
  askCeo: (id: string, kind: 'budget' | 'cash_injection', amountCents: number) => Promise<BoardDecision>
  getSettings: () => Promise<{ launcher: string }>
  setLauncher: (launcher: string) => Promise<{ launcher: string }>
  quit: () => Promise<void>
  listEditorClubs: () => Promise<EditorClub[]>
  listEditorPlayers: () => Promise<EditorPlayer[]>
  listEditorNews: () => Promise<EditorNews[]>
  createEditorClub: (input: EditorClubInput) => Promise<EditorClub>
  updateEditorClub: (id: string, input: EditorClubInput) => Promise<EditorClub>
  replaceEditorClub: (original: EditorSourceClub, replacement: EditorClubInput, confirmed: boolean) => Promise<EditorClub>
  createEditorPlayer: (input: EditorPlayerInput) => Promise<EditorPlayer>
  updateEditorPlayer: (id: string, input: Omit<EditorPlayerInput, 'clubId'>) => Promise<EditorPlayer>
  assignEditorPlayer: (playerId: string, clubId: string | null) => Promise<EditorPlayer>
  setEditorPortrait: (playerId: string, encoded: string) => Promise<EditorPlayer>
  startEditorCareer: (clubId: string) => Promise<Career>
  searchMarket: (careerId: string, filter: { query?: string; playstyle?: string; country?: string; minOvr?: number; maxOvr?: number }) => Promise<MarketPlayer[]>
  signTransfer: (careerId: string, editorPlayerId: string, terms: ContractTerms) => Promise<{ status: 'rejected' | 'counter' | 'signed'; note: string; personId: string | null }>
  setTactic: (careerId: string, tactic: string) => Promise<Career>
  setDevelopmentSpeed: (careerId: string, speed: string) => Promise<Career>
  runTraining: (careerId: string) => Promise<Career>
  listConversations: (careerId: string) => Promise<Conversation[]>
  replyToChat: (careerId: string, conversationId: string, choice: string) => Promise<Conversation>
  listEvents: (careerId: string) => Promise<CareerEvent[]>
  listPersonHistory: (careerId: string, personId: string) => Promise<PersonHistoryRecord[]>
  playMatch: (careerId: string) => Promise<{ armed: boolean; launched: false; fixtureId: string; detail: string }>
  matchPlan: (careerId: string) => Promise<{ launched: false; decalForced: false; skill: string; note: string }>
  previewPlugin: () => Promise<{ fileName: string; source: string; bytes: number; detail: string; destination: string; copiesFiles: false }>
  installPlugin: () => Promise<{ copied: boolean; destination: string; backupPath: string | null; detail: string }>
  previewBundledPlugin: () => Promise<{ fileName: string; source: string; bytes: number; detail: string; destination: string; copiesFiles: false }>
  installBundledPlugin: () => Promise<{ copied: boolean; destination: string; backupPath: string | null; detail: string }>
  connectionStatus: () => Promise<{
    playReady: boolean
    probes: Array<{ name: string; status: string; detail: string }>
    plugin: { built: boolean; copiesFiles: boolean; destination: string; detail: string; protocolVersion?: number }
    logFile?: string
    betaVersion?: string
    bridge: {
      listening: boolean
      address: '127.0.0.1'
      port: number
      phase: string
      authenticated: boolean
      pluginLoaded: boolean
      matchSessionReady: boolean
      lastError: string | null
    }
  }>
  runMockBridge: (careerId: string) => Promise<Fixture>
  getCarPreset: (careerId: string, personId: string) => Promise<CarPreset>
  setCarPreset: (careerId: string, personId: string, input: CarPresetInput) => Promise<CarPreset>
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

export type CarPresetInput = {
  body: string
  paint: string
  wheels: string
  boost: string
  trail: string
  goalExplosion: string
  decal?: string
}

export type MarketPlayer = EditorPlayer & {
  clubName: string | null
  minimumFeeCents: number
  askCents: number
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
  cashCents: number
  worthCents: number
}

export type EditorPlayer = {
  id: string
  clubId: string | null
  displayName: string
  country: string | null
  ovr: number
  potential: number
  playstyle: string
  attributes: Record<string, number>
  availability: 'active' | 'free_agent' | 'retired' | 'returning'
  portraitDataUrl: string | null
  ratingProvenance: string
}

export type EditorNews = {
  id: string
  headline: string
  body: string
  kind: string
}

export type EditorClubInput = {
  name: string
  abbreviation: string
  region: string
  league: string
  sheet: string
  cashCents: number
  worthCents: number
}

export type EditorSourceClub = {
  name: string
  abbreviation: string
  region: string
  league: string
  sheet: string
  teamId: string
}

export type EditorPlayerInput = {
  clubId: string | null
  displayName: string
  country: string
  ovr: number
  potential: number
  playstyle: string
  availability: string
  attributes?: Record<string, number>
}

export type TestHook = {
  go: (screen: 'welcome' | 'menu' | 'create' | 'join' | 'editor' | 'setup') => void
  createSampleCareer: () => Promise<string>
  openCareer: (careerId: string) => void
  openApp: (app: string) => void
  openBankDemo: () => Promise<void>
  finishSeason: () => Promise<void>
  openEditorDemo: () => Promise<void>
  openEditorCareer: () => Promise<void>
  openTransferDemo: () => Promise<void>
  openChatDemo: () => Promise<void>
  openPlayDemo: () => Promise<void>
}

declare global {
  interface Window {
    rlCenter?: RlCenterApi
    __rlCenterTest?: TestHook
  }
}

export function api(): RlCenterApi {
  if (!window.rlCenter) {
    throw new Error('RL center database is available in the Electron window.')
  }
  return window.rlCenter
}
