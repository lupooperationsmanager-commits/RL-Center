export const PRODUCT_NAME = 'RL center'
export const APP_ID = 'com.rlcenter.app'

export const CAREER_ROLES = [
  'road_to_champion',
  'general_manager',
  'head_coach',
  'gm_player',
] as const

export type CareerRole = (typeof CAREER_ROLES)[number]

export const SERIES_LENGTHS = ['quick', 'shortened', 'authentic'] as const
export type SeriesLength = (typeof SERIES_LENGTHS)[number]

export const DIFFICULTIES = [
  'beginner',
  'amateur',
  'semi_pro',
  'professional',
  'world_class',
  'legendary',
  'ultimate',
] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** Career-start defaults. They are the same for every new club and are not official club valuations. */
export const STARTING_TEAM_CASH_CENTS = 250_000_000
export const STARTING_TRANSFER_BUDGET_CENTS = 250_000_000
export const STARTING_WAGE_BUDGET_WEEKLY_CENTS = 5_500_000
export const DEFAULT_STARTING_RATING = 60
export const CAREER_REFERENCE_DAY = '2026-12-01'

export const ROLE_LABEL: Record<CareerRole, string> = {
  road_to_champion: 'Road to Champion',
  general_manager: 'General Manager',
  head_coach: 'Head Coach',
  gm_player: 'GM + Player',
}

export const SERIES_LABEL: Record<SeriesLength, { title: string; detail: string }> = {
  quick: { title: 'Quick', detail: 'One game per group match, then best of 3' },
  shortened: { title: 'Shortened', detail: 'Best of 3 groups, best of 5 playoffs' },
  authentic: { title: 'Authentic', detail: 'Best of 5 groups, best of 7 playoffs' },
}

export const DIFFICULTY_LABEL: Record<Difficulty, { title: string; detail: string }> = {
  beginner: { title: 'Beginner', detail: 'The gentlest opposition.' },
  amateur: { title: 'Amateur', detail: 'Weak opposition.' },
  semi_pro: { title: 'Semi-Pro', detail: 'Slightly softer bots.' },
  professional: { title: 'Professional', detail: 'The intended balance.' },
  world_class: { title: 'World Class', detail: 'Tougher opposition.' },
  legendary: { title: 'Legendary', detail: 'Elite opposition throughout.' },
  ultimate: { title: 'Ultimate', detail: 'The toughest opposition.' },
}

export function isCareerRole(value: string): value is CareerRole {
  return (CAREER_ROLES as readonly string[]).includes(value)
}

export function isPlayerRole(role: CareerRole): boolean {
  return role === 'road_to_champion' || role === 'gm_player'
}

export type MenuFocus =
  | { zone: 'cards'; index: 0 | 1 | 2 }
  | { zone: 'tools'; index: 0 | 1 }

export type MenuAction = 'create' | 'join' | 'editor' | 'setup' | 'exit'

const CARD_ACTIONS: MenuAction[] = ['create', 'join', 'editor']
const TOOL_ACTIONS: MenuAction[] = ['setup', 'exit']

export function initialMenuFocus(): MenuFocus {
  return { zone: 'cards', index: 0 }
}

export function moveMenuFocus(focus: MenuFocus, key: string): MenuFocus {
  if (focus.zone === 'cards') {
    if (key === 'ArrowRight') {
      return { zone: 'cards', index: ((focus.index + 1) % 3) as 0 | 1 | 2 }
    }
    if (key === 'ArrowLeft') {
      return { zone: 'cards', index: ((focus.index + 2) % 3) as 0 | 1 | 2 }
    }
    if (key === 'ArrowDown') {
      return { zone: 'tools', index: 0 }
    }
    return focus
  }
  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    return { zone: 'tools', index: focus.index === 0 ? 1 : 0 }
  }
  if (key === 'ArrowUp') {
    return { zone: 'cards', index: 0 }
  }
  return focus
}

export function menuAction(focus: MenuFocus): MenuAction {
  return focus.zone === 'cards' ? CARD_ACTIONS[focus.index] : TOOL_ACTIONS[focus.index]
}

export type CreateCareerInput = {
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

export type ParsedCareerInput = {
  name: string
  role: CareerRole
  characterName: string
  country: string
  sheet: string
  teamId: string
  seriesLength: SeriesLength
  difficulty: Difficulty
  startingRating: number | null
}

export function parseCreateCareer(input: CreateCareerInput): ParsedCareerInput {
  if (!isCareerRole(input.role)) {
    throw new Error('That role cannot be selected. The CEO is AI-only.')
  }
  const name = input.name.trim()
  const characterName = input.characterName.trim()
  const country = input.country.trim()
  if (name.length < 1 || name.length > 48) {
    throw new Error('Save name must be 1 to 48 characters.')
  }
  if (characterName.length < 1 || characterName.length > 32) {
    throw new Error('Player name must be 1 to 32 characters.')
  }
  if (country.length < 1 || country.length > 48) {
    throw new Error('Choose a country.')
  }
  if (!input.sheet.trim() || !input.teamId.trim()) {
    throw new Error('Choose a team.')
  }
  if (!(SERIES_LENGTHS as readonly string[]).includes(input.seriesLength)) {
    throw new Error('Choose a series length.')
  }
  if (!(DIFFICULTIES as readonly string[]).includes(input.difficulty)) {
    throw new Error('Choose a difficulty.')
  }
  const player = isPlayerRole(input.role)
  let startingRating: number | null = null
  if (player) {
    const rating = input.startingRating
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 0 || rating > 100) {
      throw new Error('Starting rating must be an integer from 0 to 100.')
    }
    startingRating = rating
  }
  return {
    name,
    role: input.role,
    characterName,
    country,
    sheet: input.sheet,
    teamId: input.teamId,
    seriesLength: input.seriesLength as SeriesLength,
    difficulty: input.difficulty as Difficulty,
    startingRating,
  }
}

export function addDays(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) throw new Error('Date must be YYYY-MM-DD.')
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  const dollars = Math.floor(absolute / 100)
  const remainder = absolute % 100
  return `${sign}$${dollars.toLocaleString('en-US')}.${String(remainder).padStart(2, '0')}`
}

export const ATTRIBUTE_KEYS = [
  'shooting_accuracy',
  'shot_power',
  'aerial_control',
  'aerial_accuracy',
  'ground_control',
  'dribbling',
  'flicks',
  'first_touch',
  'passing',
  'vision',
  'positioning',
  'rotations',
  'challenge_timing',
  'fifty_fifties',
  'defense',
  'saves',
  'backboard_defense',
  'boost_efficiency',
  'boost_pathing',
  'recoveries',
  'speed',
  'consistency',
  'decision_making',
  'clutch',
] as const

export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number]

export const ATTRIBUTE_LABEL: Record<AttributeKey, string> = {
  shooting_accuracy: 'Shooting accuracy',
  shot_power: 'Shot power',
  aerial_control: 'Aerial control',
  aerial_accuracy: 'Aerial accuracy',
  ground_control: 'Ground control',
  dribbling: 'Dribbling',
  flicks: 'Flicks',
  first_touch: 'First touch',
  passing: 'Passing',
  vision: 'Vision',
  positioning: 'Positioning',
  rotations: 'Rotations',
  challenge_timing: 'Challenge timing',
  fifty_fifties: '50/50s',
  defense: 'Defense',
  saves: 'Saves',
  backboard_defense: 'Backboard defense',
  boost_efficiency: 'Boost efficiency',
  boost_pathing: 'Boost pathing',
  recoveries: 'Recoveries',
  speed: 'Speed',
  consistency: 'Consistency',
  decision_making: 'Decision-making',
  clutch: 'Clutch',
}

export const PLAYSTYLES = [
  'striker',
  'playmaker',
  'mechanical',
  'defensive_anchor',
  'support',
  'balanced',
  'aggressive_challenger',
] as const

export type PlayStyle = (typeof PLAYSTYLES)[number]

export const PLAYSTYLE_LABEL: Record<PlayStyle, string> = {
  striker: 'Striker',
  playmaker: 'Playmaker',
  mechanical: 'Mechanical',
  defensive_anchor: 'Defensive Anchor',
  support: 'Support',
  balanced: 'Balanced',
  aggressive_challenger: 'Aggressive Challenger',
}

export const RATING_PROVENANCE_LABEL = 'RL center estimate — not an official Rocket League rating'

const COMPLEMENT: Record<PlayStyle, PlayStyle[]> = {
  striker: ['playmaker', 'support'],
  playmaker: ['striker', 'defensive_anchor'],
  mechanical: ['support', 'balanced'],
  defensive_anchor: ['striker', 'playmaker'],
  support: ['striker', 'mechanical'],
  balanced: ['support', 'mechanical'],
  aggressive_challenger: ['defensive_anchor', 'playmaker'],
}

export function hashName(name: string): number {
  let hash = 2166136261
  for (const char of name) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function clampRating(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

/** Unofficial game seed. Same name always returns the same estimate. */
export function estimateOvr(name: string): number {
  return 78 + (hashName(name) % 15)
}

export function estimatePotential(name: string, ovr: number): number {
  return clampRating(Math.max(ovr, ovr + 2 + (hashName(`${name}:pot`) % 5)))
}

export function estimatePlaystyle(name: string): PlayStyle {
  return PLAYSTYLES[hashName(`${name}:style`) % PLAYSTYLES.length]
}

export function attributesAround(name: string, ovr: number): Record<AttributeKey, number> {
  const hash = hashName(name)
  const attributes = {} as Record<AttributeKey, number>
  ATTRIBUTE_KEYS.forEach((key, index) => {
    const swing = ((hash >> (index % 24)) & 7) - 3
    attributes[key] = clampRating(ovr + swing)
  })
  return attributes
}

export function shiftAttributes(
  attributes: Record<AttributeKey, number>,
  delta: number,
): Record<AttributeKey, number> {
  const next = {} as Record<AttributeKey, number>
  for (const key of ATTRIBUTE_KEYS) next[key] = clampRating(attributes[key] + delta)
  return next
}

export function pairChemistry(left: PlayStyle, right: PlayStyle): number {
  if (left === right) return 74
  if (COMPLEMENT[left].includes(right) || COMPLEMENT[right].includes(left)) return 86
  return 61
}

export function teamChemistry(styles: PlayStyle[]): number | null {
  if (styles.length < 2) return null
  const scores: number[] = []
  for (let index = 0; index < styles.length; index += 1) {
    for (let other = index + 1; other < styles.length; other += 1) {
      scores.push(pairChemistry(styles[index], styles[other]))
    }
  }
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
}

export function canEditLineup(role: CareerRole): boolean {
  return role === 'general_manager' || role === 'head_coach' || role === 'gm_player'
}

export function canSpendClubMoney(role: CareerRole): boolean {
  return role === 'general_manager' || role === 'gm_player'
}

export function canOfferContract(role: CareerRole): boolean {
  return role === 'general_manager' || role === 'gm_player'
}

/** A played Rocket League match is for the person controlling the car. Managers simulate or coach. */
export function canPlayMatch(role: CareerRole): boolean {
  return role === 'road_to_champion' || role === 'gm_player'
}

export function lanStatus(sharedPublicIp: boolean): { status: 'not_verified'; detail: string } {
  return {
    status: 'not_verified',
    detail: sharedPublicIp
      ? 'A shared public IP does not show that two computers can connect. LAN is not verified.'
      : 'LAN host and join have not been tested on two machines.',
  }
}

export const TACTICS = ['aggressive', 'defensive', 'possession', 'mechanical', 'balanced'] as const
export type Tactic = (typeof TACTICS)[number]

export const TACTIC_LABEL: Record<Tactic, string> = {
  aggressive: 'Aggressive',
  defensive: 'Defensive',
  possession: 'Possession',
  mechanical: 'Mechanical',
  balanced: 'Balanced',
}

export const DEVELOPMENT_SPEEDS = ['slow', 'normal', 'fast'] as const
export type DevelopmentSpeed = (typeof DEVELOPMENT_SPEEDS)[number]

export function canSetTactic(role: CareerRole): boolean {
  return role === 'head_coach' || role === 'general_manager' || role === 'gm_player'
}

/** Wins or training sessions needed before a normal rating gain. Fast is a custom-career option. */
export function developmentSteps(speed: string): number {
  if (speed === 'fast') return 2
  if (speed === 'slow') return 8
  return 4
}

export const PERSONALITY_KEYS = ['ambition', 'loyalty', 'professionalism', 'confidence', 'adaptability', 'consistency'] as const
export type PersonalityKey = (typeof PERSONALITY_KEYS)[number]

export const PERSONALITY_LABEL: Record<PersonalityKey, string> = {
  ambition: 'Ambition',
  loyalty: 'Loyalty',
  professionalism: 'Professionalism',
  confidence: 'Confidence',
  adaptability: 'Adaptability',
  consistency: 'Consistency',
}

/** These numbers are generated for the save. They are not a report about a real person. */
export const SIMULATION_TRAIT_LABEL = 'Fictional career-simulation attributes. They are not a claim about a real person.'

export function fictionalTraits(seed: string): Record<PersonalityKey, number> {
  const traits = {} as Record<PersonalityKey, number>
  for (const key of PERSONALITY_KEYS) traits[key] = 40 + (hashName(`${seed}:${key}`) % 46)
  return traits
}

/** One result is worth two development points only when fictional consistency is 80 or higher. */
export function developmentGain(consistency: number): number {
  return consistency >= 80 ? 2 : 1
}

/**
 * Ambition at 75 or higher raises the ask by 6 percent.
 * Loyalty at 75 or higher lowers it by 6 percent.
 * A full ask still accepts, and an 80 percent offer still counters.
 */
export function adjustedAsk(askCents: number, traits: { loyalty: number; ambition: number }): number {
  let ratio = 1
  if (traits.ambition >= 75) ratio += 0.06
  if (traits.loyalty >= 75) ratio -= 0.06
  return Math.max(1, Math.round(askCents * ratio))
}

/** Morale of 70 leaves chemistry unchanged. Each 10 points above or below moves it by 1. */
export function moraleAdjustedChemistry(base: number | null, morales: number[]): number | null {
  if (base === null || morales.length === 0) return base
  const average = morales.reduce((sum, value) => sum + value, 0) / morales.length
  return clampRating(base + Math.round((average - 70) / 10))
}

export const CHAT_CHOICES = ['promise_start', 'promise_training', 'bench_this_week', 'decide_later'] as const
export type ChatChoice = (typeof CHAT_CHOICES)[number]

export type ChoiceEffect = {
  moraleDelta: number
  relationshipDelta: number
  expectation: 'playing_time' | 'training' | null
  coachLine: string
  boardNote: string
  confidenceDelta: number
}

export function chatChoiceEffect(choice: ChatChoice, traits: { professionalism: number }): ChoiceEffect {
  if (choice === 'promise_start') {
    return {
      moraleDelta: 8,
      relationshipDelta: 6,
      expectation: 'playing_time',
      coachLine: 'The coach saved the promise and will keep that player in mind for the next starting three.',
      boardNote: 'The board noted a playing-time promise. Confidence depends on whether the next match keeps it.',
      confidenceDelta: 0,
    }
  }
  if (choice === 'promise_training') {
    return {
      moraleDelta: 4,
      relationshipDelta: 3,
      expectation: 'training',
      coachLine: 'The coach saved a training promise for this week.',
      boardNote: 'The board noted a private training promise. It was not published as news.',
      confidenceDelta: 0,
    }
  }
  if (choice === 'bench_this_week') {
    const steady = traits.professionalism >= 70
    return {
      moraleDelta: steady ? -2 : -6,
      relationshipDelta: steady ? 2 : -3,
      expectation: null,
      coachLine: 'The coach saved the bench decision for this week.',
      boardNote: 'The board recorded a bench decision. Club cash did not change.',
      confidenceDelta: -1,
    }
  }
  return {
    moraleDelta: -6,
    relationshipDelta: -8,
    expectation: null,
    coachLine: 'The coach noted that the answer was delayed.',
    boardNote: 'The board recorded an unanswered playing-time request. Club cash did not change.',
    confidenceDelta: -2,
  }
}

export function promiseOutcome(kept: boolean): { moraleDelta: number; relationshipDelta: number; confidenceDelta: number; note: string } {
  if (kept) {
    return {
      moraleDelta: 6,
      relationshipDelta: 4,
      confidenceDelta: 2,
      note: 'The playing-time promise was kept because the player started the match.',
    }
  }
  return {
    moraleDelta: -10,
    relationshipDelta: -8,
    confidenceDelta: -4,
    note: 'The playing-time promise was broken because the player did not start the match.',
  }
}

/** Monthly ask in USD cents. It is an RL center negotiation figure, not a published salary. */
export function expectedMonthlyCents(ovr: number, potential: number): number {
  return Math.max(0, Math.round(ovr) * 15_000 + Math.round(potential) * 5_000)
}

export function judgeOffer(askCents: number, offerCents: number): 'accept' | 'counter' | 'reject' {
  if (offerCents >= Math.round(askCents * 0.92)) return 'accept'
  if (offerCents >= Math.round(askCents * 0.75)) return 'counter'
  return 'reject'
}

export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate()
  const clamped = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), Math.min(day, lastDay)))
  return clamped.toISOString().slice(0, 10)
}

export function canEditPersonRating(role: CareerRole, isCreated: boolean): boolean {
  if (role === 'road_to_champion') return isCreated
  return canEditLineup(role)
}

export function canUploadPortrait(role: CareerRole, isCreated: boolean): boolean {
  if (role === 'road_to_champion') return isCreated
  return role === 'general_manager' || role === 'head_coach' || role === 'gm_player'
}

export function sniffImage(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (bytes.length < 12 || bytes.length > 2_000_000) return null
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

export function simulateScore(yourOvr: number, opponentOvr: number, seed: string): { yours: number; opponent: number } {
  const hash = hashName(seed)
  const margin = Math.round((yourOvr - opponentOvr) / 12)
  const yours = clampRating(2 + margin + (hash % 3))
  const opponent = clampRating(2 - margin + ((hash >> 3) % 3))
  return { yours: Math.min(7, yours), opponent: Math.min(7, opponent) }
}

export const COUNTRIES = [
  'Argentina',
  'Australia',
  'Belgium',
  'Brazil',
  'Canada',
  'Chile',
  'Denmark',
  'Finland',
  'France',
  'Germany',
  'Italy',
  'Japan',
  'Mexico',
  'Morocco',
  'Netherlands',
  'New Zealand',
  'Norway',
  'Poland',
  'Portugal',
  'Saudi Arabia',
  'South Korea',
  'Spain',
  'Sweden',
  'United Arab Emirates',
  'United Kingdom',
  'United States',
] as const
