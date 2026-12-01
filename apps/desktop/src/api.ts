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
  createdAt: string
  updatedAt: string
}

export type Finance = {
  accounts: Array<{ id: string; kind: string; name: string; balanceCents: number }>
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
  getSettings: () => Promise<{ launcher: string }>
  setLauncher: (launcher: string) => Promise<{ launcher: string }>
  quit: () => Promise<void>
}

export type TestHook = {
  go: (screen: 'welcome' | 'menu' | 'create' | 'join' | 'editor' | 'setup') => void
  createSampleCareer: () => Promise<string>
  openCareer: (careerId: string) => void
  openApp: (app: string) => void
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
