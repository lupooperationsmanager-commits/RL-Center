import { PROTOCOL_VERSION } from './version'

export { MATCH_SESSION_MS, PROTOCOL_MARKER, PROTOCOL_VERSION } from './version'
export const BRIDGE_HOST = '127.0.0.1'
export const BRIDGE_PORT = 27401

export type BridgePlayerLine = {
  name: string
  goals: number
  assists: number
  saves: number
  shots: number
}

export type BridgeMessage =
  | { type: 'hello'; protocolVersion: number; token: string }
  | { type: 'heartbeat'; sequence: number }
  | { type: 'match-start'; eventId: string; sequence: number; fixtureId: string; sessionToken?: string }
  | { type: 'match-update'; eventId: string; sequence: number; fixtureId: string; yourScore: number; opponentScore: number; sessionToken?: string }
  | { type: 'match-result'; eventId: string; sequence: number; fixtureId: string; yourScore: number; opponentScore: number; players: BridgePlayerLine[]; sessionToken?: string }
  | { type: 'match-cancel'; eventId: string; sequence: number; fixtureId: string; reason: string; sessionToken?: string }

export type BridgeOutcome =
  | { status: 'pending'; fixtureId: string; eventIds: string[] }
  | { status: 'result'; fixtureId: string; yourScore: number; opponentScore: number; players: BridgePlayerLine[]; eventIds: string[] }
  | { status: 'cancelled'; fixtureId: string; reason: string; eventIds: string[] }
  | { status: 'rejected'; reason: string }

export type ConnectionProbe = {
  name: string
  status: 'missing' | 'not_checked' | 'mock' | 'found' | 'running' | 'not_running' | 'installed' | 'authenticated' | 'unloaded' | 'listening' | 'stopped' | 'unsigned'
  detail: string
}

const TOKEN = /^[A-Za-z0-9]{16,64}$/

function score(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 20
}

function linesAreConsistent(yourScore: number, players: BridgePlayerLine[]): string | null {
  if (players.length < 1 || players.length > 3) return 'A result needs one to three named players.'
  const names = new Set<string>()
  let goals = 0
  let assists = 0
  for (const player of players) {
    const name = player.name.trim()
    if (name.length < 1 || names.has(name)) return 'Each result player needs a unique name.'
    names.add(name)
    if (!score(player.goals) || !score(player.assists) || !score(player.saves) || !score(player.shots)) return 'Player statistics must be integers from 0 to 20.'
    if (player.shots < player.goals) return 'Shots cannot be lower than goals.'
    if (player.assists > yourScore) return 'Assists cannot exceed the team score.'
    goals += player.goals
    assists += player.assists
  }
  if (goals !== yourScore) return 'Player goals must add up to the team score.'
  if (assists > yourScore) return 'Assists cannot exceed the team score.'
  return null
}

/** Accept a localhost plugin session. A rejected session changes nothing by itself. */
export function reduceBridge(
  messages: BridgeMessage[],
  expectedToken: string,
  options?: { matchToken?: string },
): BridgeOutcome {
  if (!TOKEN.test(expectedToken)) return { status: 'rejected', reason: 'The session token is missing.' }
  const hello = messages[0]
  if (!hello || hello.type !== 'hello') return { status: 'rejected', reason: 'The session did not start with hello.' }
  if (hello.protocolVersion !== PROTOCOL_VERSION) return { status: 'rejected', reason: 'The plugin protocol version is not supported.' }
  if (hello.token !== expectedToken) return { status: 'rejected', reason: 'The plugin token was rejected.' }
  let sequence = 0
  let fixtureId: string | null = null
  let phase: 'idle' | 'live' | 'done' = 'idle'
  const seen = new Set<string>()
  const eventIds: string[] = []
  let outcome: BridgeOutcome = { status: 'pending', fixtureId: '', eventIds }
  for (const message of messages.slice(1)) {
    if (phase === 'done') return { status: 'rejected', reason: 'The session already finished.' }
    if (message.type === 'hello') return { status: 'rejected', reason: 'Hello was repeated.' }
    if (!Number.isInteger(message.sequence) || message.sequence !== sequence + 1) {
      return { status: 'rejected', reason: 'The event sequence is out of order.' }
    }
    sequence = message.sequence
    if (message.type === 'heartbeat') continue
    if (options?.matchToken && message.sessionToken !== options.matchToken) {
      return { status: 'rejected', reason: 'The match session token was rejected.' }
    }
    if (!message.eventId || seen.has(message.eventId)) return { status: 'rejected', reason: 'The event id was already used.' }
    seen.add(message.eventId)
    eventIds.push(message.eventId)
    if (message.type === 'match-start') {
      if (phase !== 'idle') return { status: 'rejected', reason: 'The match already started.' }
      if (!message.fixtureId) return { status: 'rejected', reason: 'The fixture id is missing.' }
      phase = 'live'
      fixtureId = message.fixtureId
      outcome = { status: 'pending', fixtureId, eventIds: [...eventIds] }
      continue
    }
    if (phase !== 'live' || !fixtureId || message.fixtureId !== fixtureId) {
      return { status: 'rejected', reason: 'The event does not belong to the open match.' }
    }
    if (message.type === 'match-update') {
      if (!score(message.yourScore) || !score(message.opponentScore)) return { status: 'rejected', reason: 'The score is not valid.' }
      continue
    }
    if (message.type === 'match-cancel') {
      phase = 'done'
      outcome = { status: 'cancelled', fixtureId, reason: message.reason.slice(0, 160) || 'Cancelled', eventIds: [...eventIds] }
      continue
    }
    if (message.type === 'match-result') {
      if (!score(message.yourScore) || !score(message.opponentScore)) return { status: 'rejected', reason: 'The score is not valid.' }
      const stats = linesAreConsistent(message.yourScore, message.players)
      if (stats) return { status: 'rejected', reason: stats }
      phase = 'done'
      outcome = {
        status: 'result',
        fixtureId,
        yourScore: message.yourScore,
        opponentScore: message.opponentScore,
        players: message.players.map((player) => ({ ...player, name: player.name.trim() })),
        eventIds: [...eventIds],
      }
    }
  }
  return outcome.status === 'pending' ? { ...outcome, eventIds: [...eventIds] } : outcome
}

export function mockMatchScript(input: {
  token: string
  fixtureId: string
  yourScore: number
  opponentScore: number
  players: BridgePlayerLine[]
  nonce?: string
}): BridgeMessage[] {
  const nonce = input.nonce ?? 'once'
  return [
    { type: 'hello', protocolVersion: PROTOCOL_VERSION, token: input.token },
    { type: 'match-start', eventId: `${input.fixtureId}:${nonce}:start`, sequence: 1, fixtureId: input.fixtureId },
    { type: 'heartbeat', sequence: 2 },
    {
      type: 'match-result',
      eventId: `${input.fixtureId}:${nonce}:result`,
      sequence: 3,
      fixtureId: input.fixtureId,
      yourScore: input.yourScore,
      opponentScore: input.opponentScore,
      players: input.players,
    },
  ]
}

export function mockCancelScript(token: string, fixtureId: string, nonce = 'cancel'): BridgeMessage[] {
  return [
    { type: 'hello', protocolVersion: PROTOCOL_VERSION, token },
    { type: 'match-start', eventId: `${fixtureId}:${nonce}:start`, sequence: 1, fixtureId },
    { type: 'match-cancel', eventId: `${fixtureId}:${nonce}:cancel`, sequence: 2, fixtureId, reason: 'The plugin disconnected.' },
  ]
}

/**
 * Play Match stays off unless a Windows machine reports a live plugin handshake.
 * A mock handshake never counts as that live handshake.
 */
export function probeConnections(input: {
  platform: string
  launcher: string
  launcherInstalled: boolean
  rocketLeagueFound: boolean
  rocketLeagueRunning: boolean
  bakkesModFound: boolean
  pluginDllFound: boolean
  pluginLoaded: boolean
  bridgeListening: boolean
  pluginAuthenticated: boolean
  matchSessionReady: boolean
  rlbotFound: boolean
  replayFound: boolean
  packaged?: boolean
}): { probes: ConnectionProbe[]; playReady: boolean } {
  const windows = input.platform === 'win32'
  const playReady =
    windows &&
    (input.launcher === 'steam' || input.launcher === 'epic') &&
    input.launcherInstalled &&
    input.rocketLeagueFound &&
    input.rocketLeagueRunning &&
    input.bakkesModFound &&
    input.pluginDllFound &&
    input.pluginLoaded &&
    input.bridgeListening &&
    input.pluginAuthenticated
  return {
    playReady,
    probes: [
      {
        name: 'Windows',
        status: windows ? 'found' : 'missing',
        detail: windows ? 'This process is Windows.' : 'This process is not Windows. A live Rocket League match cannot be verified here.',
      },
      {
        name: 'Launcher installation',
        status: input.launcherInstalled ? 'found' : windows ? 'missing' : 'not_checked',
        detail: input.launcher === 'steam' || input.launcher === 'epic'
          ? `Saved launcher: ${input.launcher}. ${input.launcherInstalled ? 'The launcher file was found.' : 'The launcher file was not found.'}`
          : 'Choose Steam or Epic in Setup. The choice is saved and does not launch the game.',
      },
      {
        name: 'Rocket League executable',
        status: input.rocketLeagueFound ? 'found' : windows ? 'missing' : 'not_checked',
        detail: windows
          ? input.rocketLeagueFound
            ? 'An executable path was found. Launch has not been verified from this process.'
            : 'No Rocket League executable was confirmed.'
          : 'This process is not Windows. Rocket League was not searched or launched.',
      },
      {
        name: 'Rocket League process',
        status: input.rocketLeagueRunning ? 'running' : 'not_running',
        detail: input.rocketLeagueRunning ? 'A Rocket League process was reported by this machine.' : 'Rocket League is not running in this session.',
      },
      {
        name: 'BakkesMod',
        status: input.bakkesModFound ? 'found' : windows ? 'missing' : 'not_checked',
        detail: input.bakkesModFound ? 'BakkesMod was found. The plugin handshake is separate.' : 'BakkesMod was not confirmed.',
      },
      {
        name: 'Career DLL',
        status: input.pluginDllFound ? 'installed' : 'missing',
        detail: input.pluginDllFound
          ? 'rlcenter_career.dll is in the BakkesMod plugins folder. The file alone cannot authorize a result.'
          : 'rlcenter_career.dll is not installed. Choose the compiled DLL in Setup and approve the copy.',
      },
      {
        name: 'DLL loaded',
        status: input.pluginLoaded ? 'authenticated' : 'unloaded',
        detail: input.pluginLoaded
          ? 'The plugin socket is open after hello.'
          : 'The plugin has not connected. A DLL sitting in a folder is not loaded.',
      },
      {
        name: 'Local bridge',
        status: input.bridgeListening ? 'listening' : 'stopped',
        detail: input.bridgeListening
          ? 'Electron is listening on 127.0.0.1:27401.'
          : 'The local bridge is not listening.',
      },
      {
        name: 'Plugin authenticated',
        status: input.pluginAuthenticated ? 'authenticated' : 'unloaded',
        detail: input.pluginAuthenticated
          ? 'The plugin hello was accepted. A match session is a separate step.'
          : 'The plugin has not authenticated. Play Match is not required for this step.',
      },
      {
        name: 'Match session',
        status: input.matchSessionReady ? 'found' : 'not_checked',
        detail: input.matchSessionReady
          ? 'Play Match armed a match session. A result still needs match-start and match-result.'
          : 'Match session is not armed. Authentication does not require Play Match.',
      },
      {
        name: 'RLBot',
        status: input.rlbotFound ? 'found' : 'not_checked',
        detail: input.rlbotFound
          ? 'RLBot was found. It has not been started. Online matchmaking is not used.'
          : 'RLBot v5 is the offline target and was not found. It was not started.',
      },
      {
        name: 'Replay folder',
        status: input.replayFound ? 'found' : 'not_checked',
        detail: input.replayFound ? 'A Rocket League demos folder was found. No replay has been parsed.' : 'No replay directory has been found.',
      },
      {
        name: 'Windows installer',
        status: input.packaged ? 'found' : 'unsigned',
        detail: input.packaged
          ? 'This window is the packaged development beta. Installing it is not a gameplay test.'
          : 'The Windows workflow builds RL-center-beta-setup.exe. This process is not that packaged app.',
      },
      {
        name: 'LAN',
        status: 'not_checked',
        detail: 'Two computers have not joined a session. A shared public IP is not a connection.',
      },
    ],
  }
}

export type SessionPhase = 'disconnected' | 'connecting' | 'authenticated' | 'match_ready' | 'match_active' | 'completed' | 'error'

/** Map a bridge transcript onto the connection states used by Match Center. */
export function sessionPhase(messages: BridgeMessage[], expectedToken: string, lineupReady: boolean): { phase: SessionPhase; detail: string } {
  if (!lineupReady) return { phase: 'disconnected', detail: 'The saved lineup is not ready for a played match.' }
  if (messages.length === 0) return { phase: 'match_ready', detail: 'The lineup is saved. No plugin message has arrived.' }
  const outcome = reduceBridge(messages, expectedToken)
  if (outcome.status === 'rejected') return { phase: 'error', detail: outcome.reason }
  if (outcome.status === 'cancelled') return { phase: 'error', detail: outcome.reason }
  if (outcome.status === 'result') return { phase: 'completed', detail: 'The bridge validated a result.' }
  if (messages[0]?.type !== 'hello') return { phase: 'connecting', detail: 'The first message was not hello.' }
  if (!messages.some((message) => message.type === 'match-start')) {
    return { phase: 'authenticated', detail: 'The token was accepted. The match has not started.' }
  }
  return { phase: 'match_active', detail: 'A match is open on the local bridge.' }
}

export function refusePlayUnlessReady(playReady: boolean): void {
  if (!playReady) {
    throw new Error('Play Match stays off until Windows, the game, BakkesMod, and an authenticated plugin are all ready.')
  }
}

/** RLBot v5 is pre-release. Psyonix skill names are the four values its match file documents. */
export const RLBOT_TARGET = {
  name: 'RLBot v5',
  maturity: 'pre-release',
  reference: 'https://wiki.rlbot.org/v5/framework/v5/',
  skills: ['Beginner', 'Rookie', 'Pro', 'Allstar'] as const,
}

const PSYONIX_SKILL: Record<string, (typeof RLBOT_TARGET.skills)[number]> = {
  beginner: 'Beginner',
  amateur: 'Beginner',
  semi_pro: 'Rookie',
  professional: 'Rookie',
  world_class: 'Pro',
  legendary: 'Allstar',
  ultimate: 'Allstar',
}

export function rlbotMatchPlan(input: {
  difficulty: string
  launcher: 'steam' | 'epic'
  playerName: string
  teammates: string[]
  opponents: string[]
}): { toml: string; launched: false; decalForced: false; skill: string; note: string } {
  const skill = PSYONIX_SKILL[input.difficulty] ?? 'Rookie'
  const launcher = input.launcher === 'epic' ? 'Epic' : 'Steam'
  const cars = [
    `[[cars]]\nteam = 0\ntype = "Human"\nname = "${input.playerName.replaceAll('"', '')}"`,
    ...input.teammates.map((name) => `[[cars]]\nteam = 0\ntype = "Psyonix"\nskill = "${skill}"\nname = "${name.replaceAll('"', '')}"`),
    ...input.opponents.map((name) => `[[cars]]\nteam = 1\ntype = "Psyonix"\nskill = "${skill}"\nname = "${name.replaceAll('"', '')}"`),
  ]
  const toml = [
    '#:schema https://rlbot.org/schemas/match.json',
    '[rlbot]',
    `launcher = "${launcher}"`,
    'auto_start_agents = true',
    '',
    '[match]',
    'game_mode = "Soccar"',
    'game_map_upk = "Stadium_P"',
    'existing_match_behavior = "Restart"',
    '',
    ...cars,
    '',
    '[mutators]',
    'match_length = "FiveMinutes"',
    '',
  ].join('\n')
  return {
    toml,
    launched: false,
    decalForced: false,
    skill,
    note: 'RLBot v5 is still pre-release. This plan was not sent to RLBot, and Rocket League was not launched. No team decal was written. After Match Ready, start the offline match yourself.',
  }
}

export function pluginInstallPlan(input?: { packaged?: boolean }): {
  dllName: 'rlcenter_career.dll'
  built: boolean
  protocolVersion: number
  destination: string
  copiesFiles: false
  detail: string
} {
  const packaged = input?.packaged === true
  return {
    dllName: 'rlcenter_career.dll',
    built: packaged,
    protocolVersion: PROTOCOL_VERSION,
    destination: '%APPDATA%\\bakkesmod\\bakkesmod\\plugins\\rlcenter_career.dll',
    copiesFiles: false,
    detail: packaged
      ? `The development beta includes rlcenter_career.dll for protocol ${PROTOCOL_VERSION}. Install / Repair shows the copy and waits for approval.`
      : `This window does not include the Windows DLL. Use the rlcenter_career artifact from the same run as the installer. Nothing is copied until you approve it.`,
  }
}

export { sealMatchWitness, consumeMatchWitness, type SealedWitness } from './witness'
export { inspectPluginFile, installCareerPlugin } from './install'
export { removeSecretFile, writeSecretFile } from './secrets'
export { startCareerBridge, type CareerBridge, type BridgeAudit, type BridgeHealth } from './server'
