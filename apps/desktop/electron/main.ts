import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { inspectPluginFile, installCareerPlugin, pluginInstallPlan, probeConnections, PROTOCOL_VERSION, refusePlayUnlessReady, removeSecretFile, rlbotMatchPlan, startCareerBridge, writeSecretFile, type CareerBridge } from '@rl-center/bridge-protocol'
import { APP_ID, PRODUCT_NAME, canPlayMatch, sniffImage, type CreateCareerInput } from '@rl-center/domain'
import {
  accountBalances,
  advanceCareerDay,
  createCareer,
  createCareerFromEditor,
  createEditorClub,
  createEditorPlayer,
  deleteCareer,
  askCeo,
  ensureCompetition,
  ensureSquad,
  getCareer,
  hireStaff,
  listBoardDecisions,
  listContracts,
  listPayments,
  listSeasons,
  listStandingHistory,
  listStandings,
  listTrophies,
  offerContract,
  releaseContract,
  renewContract,
  requestOwnContract,
  respondToContract,
  getCarPreset,
  getSetting,
  journalLines,
  listCareers,
  listEditorClubs,
  listEditorNews,
  listEditorPlayers,
  listFixtures,
  listNotifications,
  listCareerEvents,
  listConversations,
  listPeople,
  listPersonHistory,
  runTraining,
  searchMarket,
  setDevelopmentSpeed,
  setTactic,
  signTransfer,
  openDatabase,
  renameCareer,
  replyToChat,
  replaceEditorClub,
  setCarPreset,
  setEditorPortrait,
  runMockBridge,
  acceptPluginEvent,
  recordBridgeAudit,
  rolloverSeason,
  setPersonOvr,
  setPortraitPath,
  setSetting,
  setStarter,
  updateEditorClub,
  updateEditorPlayer,
  assignEditorPlayer,
  simulateNextFixture,
  touchCareer,
  type CareerRecord,
  type ContractTerms,
  type PersonRecord,
  type RosterTeam,
} from '@rl-center/database'

if (process.env.RL_CENTER_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
}

const userData = process.env.RL_CENTER_USER_DATA ?? path.join(app.getPath('appData'), PRODUCT_NAME)
app.setPath('userData', userData)
app.setName(PRODUCT_NAME)
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID)
}

const repoRoot = path.resolve(__dirname, '../../..')
const databaseFile = path.join(userData, 'rl-center.sqlite')
const BETA_VERSION = '0.2.0-beta.1'

function careerLog(line: string): void {
  const redacted = line.replace(/[A-Fa-f0-9]{32,}/g, '[redacted]')
  const directory = path.join(userData, 'logs')
  mkdirSync(directory, { recursive: true })
  appendFileSync(path.join(directory, 'rl-center.log'), `${new Date().toISOString()} ${redacted}\n`)
}

function bakkesRoot(): string | null {
  if (process.platform !== 'win32' || !process.env.APPDATA) return null
  return path.join(process.env.APPDATA, 'bakkesmod')
}

function connectionFile(): string | null {
  const root = bakkesRoot()
  return root ? path.join(root, 'rlcenter_connection.json') : null
}

function sessionFile(): string | null {
  const root = bakkesRoot()
  return root ? path.join(root, 'rlcenter_session.json') : null
}

function bundledDll(): string | null {
  const candidates = [
    path.join(process.resourcesPath, 'beta', 'rlcenter_career.dll'),
    path.join(__dirname, '..', 'resources', 'beta', 'rlcenter_career.dll'),
  ]
  return candidates.find((item) => existsSync(item)) ?? null
}

function pluginDestination(): string {
  return process.platform === 'win32' && process.env.APPDATA
    ? path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'plugins', 'rlcenter_career.dll')
    : ''
}

type SeedFile = {
  sourceWorkbook: string
  referenceDate: string
  logoNote: string
  entries: RosterTeam[]
}

function outsideFile(packagedParts: string[], repoParts: string[]): string {
  try {
    if (process.resourcesPath) {
      const packaged = path.join(process.resourcesPath, ...packagedParts)
      if (existsSync(packaged)) return packaged
    }
  } catch {
    // process.resourcesPath is not available before the app is ready
  }
  return path.join(repoRoot, ...repoParts)
}

function loadSeed(): SeedFile {
  const file = outsideFile(['seed', 'rosters.json'], ['data', 'seed', 'rosters.json'])
  return JSON.parse(readFileSync(file, 'utf8')) as SeedFile
}

function careerFile(career: CareerRecord): void {
  const dir = path.join(userData, 'careers')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, `${career.id}.json`), JSON.stringify(career, null, 2))
}

function removeCareerFile(id: string): void {
  rmSync(path.join(userData, 'careers', `${id}.json`), { force: true })
}

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  const sandbox = process.env.RL_CENTER_DISABLE_SANDBOX !== '1'
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    title: `${PRODUCT_NAME} (development beta)`,
    backgroundColor: '#12151c',
    autoHideMenuBar: true,
    show: false,
    icon: outsideFile(['branding', 'RL_center_main_logo.png'], ['assets', 'branding', 'logo', 'RL_center_main_logo.png']),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox,
      webSecurity: true,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    const allowed = devUrl ? url.startsWith(devUrl) : url.startsWith('file:')
    if (!allowed) event.preventDefault()
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))

  if (process.env.RL_CENTER_CAPTURE_DIR) {
    void captureScreens(mainWindow, process.env.RL_CENTER_CAPTURE_DIR)
  }
}

async function captureScreens(win: BrowserWindow, directory: string): Promise<void> {
  mkdirSync(directory, { recursive: true })
  const shot = async (name: string) => {
    const image = await win.webContents.capturePage()
    writeFileSync(path.join(directory, name), image.toPNG())
  }
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Window did not finish loading.')), 20000)
      win.webContents.once('did-finish-load', () => {
        clearTimeout(timer)
        resolve()
      })
    })
    await win.webContents.executeJavaScript(
      `new Promise((resolve) => { const tick = () => window.__rlCenterTest ? resolve(true) : setTimeout(tick, 30); tick(); })`,
    )
    const waitForText = (text: string) =>
      win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
        const start = Date.now()
        const needle = ${JSON.stringify(text)}
        const tick = () => {
          const body = document.body ? document.body.textContent || '' : ''
          if (body.toLowerCase().includes(needle.toLowerCase())) {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
          } else if (Date.now() - start > 8000) {
            reject(new Error('Missing ' + needle))
          } else {
            setTimeout(tick, 40)
          }
        }
        tick()
      })`)
    const settle = async () => {
      await delay(350)
    }
    await delay(400)
    await shot('01-welcome.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.go('menu')`)
    await waitForText('Create a New Career')
    await settle()
    await shot('02-main-menu.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.go('create')`)
    await waitForText('Road to Champion')
    await settle()
    await shot('03-create-career.png')
    const careerId = await win.webContents.executeJavaScript(`window.__rlCenterTest.createSampleCareer()`)
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openCareer(${JSON.stringify(careerId)})`)
    await waitForText('Next match')
    await settle()
    await shot('04-career-desktop.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('squad')`)
    await waitForText('Squad list')
    await settle()
    await shot('05-squad.png')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="player-zen"]')?.click()`)
    await waitForText('Shooting accuracy')
    await settle()
    await shot('06-player-profile.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('home')`)
    await waitForText('Simulate this match')
    await settle()
    await shot('07-home.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openBankDemo()`)
    await waitForText('Signing bonus')
    await waitForText('zen personal bank')
    await waitForText('Completed')
    await settle()
    await shot('08-bank.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('home')`)
    await waitForText('Standings')
    await settle()
    await shot('09-standings.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('squad')`)
    await waitForText('Squad list')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="player-zen"]')?.click()`)
    await waitForText('Shooting accuracy')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="contract-tab"]')?.click()`)
    await waitForText('Monthly salary')
    await settle()
    await shot('10-contract.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.finishSeason()`)
    await waitForText('Champion')
    await waitForText('Season 2')
    await settle()
    await shot('11-champion.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openEditorDemo()`)
    await waitForText('Northline')
    await waitForText('Kite')
    await waitForText('Rating 88')
    await settle()
    await shot('12-editor.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openEditorCareer()`)
    await waitForText('Squad list')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="player-kite"]')?.click()`)
    await waitForText('created in the Career Editor')
    await settle()
    await shot('13-player-progress.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openTransferDemo()`)
    await waitForText('Squad list')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="open-scouting"]')?.click()`)
    await waitForText('Sable')
    await waitForText('Free agent')
    await settle()
    await shot('14-market.png')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="send-offer"]')?.click()`)
    await waitForText('in the lineup')
    await settle()
    await shot('15-lineup.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('bank')`)
    await waitForText('Sable')
    await waitForText('Completed')
    await settle()
    await shot('16-transfer-bank.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openChatDemo()`)
    await waitForText('start the next match')
    await settle()
    await shot('17-chats.png')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="chat-promise"]')?.click()`)
    await waitForText('Morale 78')
    await waitForText('saved the promise')
    await settle()
    await shot('18-chat-saved.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('news')`)
    await waitForText('No simulated stories')
    await settle()
    await shot('19-news.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('board')`)
    await waitForText('playing-time promise')
    await settle()
    await shot('20-board.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('squad')`)
    await waitForText('Squad list')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="player-zen"]')?.click()`)
    await waitForText('Fictional career-simulation')
    await waitForText('Morale 78')
    await settle()
    await shot('21-profile.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openPlayDemo()`)
    await waitForText('Open match center')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="open-match"]')?.click()`)
    await waitForText('Play Match in Rocket League')
    await waitForText('Play Match stays off')
    await settle()
    await shot('22-match-center.png')
    await win.webContents.executeJavaScript(`document.querySelector('[data-testid="mock-bridge"]')?.click()`)
    await waitForText('Not a Rocket League match')
    await waitForText('3')
    await settle()
    await shot('23-mock-result.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('setup')`)
    await waitForText('Local bridge')
    await waitForText('Electron is listening on 127.0.0.1:27401.')
    await settle()
    await shot('24-setup.png')
    app.exit(0)
  } catch (error) {
    console.error(error)
    app.exit(1)
  }
}

let activeBridge: CareerBridge | null = null

app.whenReady().then(() => {
  mkdirSync(userData, { recursive: true })
  mkdirSync(path.join(userData, 'careers'), { recursive: true })
  const db = openDatabase(databaseFile)
  let careerBridge: CareerBridge | null = null
  let bridgeError: string | null = null
  const bridgeReady = startCareerBridge({
    port: 27401,
    onAudit: (event) => {
      try {
        recordBridgeAudit(db, event.careerId, event.fixtureId, event.kind, event.detail)
        careerLog(`bridge ${event.kind}: ${event.detail}`)
      } catch (error) {
        bridgeError = error instanceof Error ? error.message : 'The bridge note was not saved.'
        careerLog(bridgeError)
      }
    },
    onTerminal: (event) => {
      try {
        if (!careerBridge) throw new Error('The local bridge is not listening.')
        acceptPluginEvent(db, event.session.careerId, event.messages, careerBridge.connectionToken(), event.witnessId)
        careerLog(`bridge ${event.outcome.status} for fixture ${event.session.fixtureId}`)
      } catch (error) {
        bridgeError = error instanceof Error ? error.message : 'The bridge event was not saved.'
        careerLog(bridgeError)
      } finally {
        removeSecretFile(sessionFile())
      }
    },
  })
    .then((bridge) => {
      careerBridge = bridge
      activeBridge = bridge
      const file = connectionFile()
      if (file) {
        removeSecretFile(sessionFile())
        writeSecretFile(file, JSON.stringify({ protocolVersion: PROTOCOL_VERSION, port: bridge.port, token: bridge.connectionToken() }))
        careerLog('The connection file was replaced for this launch. The token was not logged.')
      }
    })
    .catch((error: unknown) => {
      bridgeError = error instanceof Error ? error.message : 'The local bridge did not start.'
    })
  const windowsCommand = (command: string, args: string[]) => {
    if (process.platform !== 'win32') return ''
    try {
      return execFileSync(command, args, { encoding: 'utf8', timeout: 3000, windowsHide: true })
    } catch {
      return ''
    }
  }
  const installState = () => {
    const launcher = getSetting(db, 'launcher') ?? 'unset'
    if (process.platform !== 'win32') {
      return {
        launcher,
        launcherInstalled: false,
        rocketLeagueFound: false,
        rocketLeagueRunning: false,
        bakkesModFound: false,
        pluginDllFound: false,
        rlbotFound: false,
        replayFound: false,
      }
    }
    const root = process.env.APPDATA ?? ''
    const profile = process.env.USERPROFILE ?? ''
    const steam = existsSync('C:\\Program Files (x86)\\Steam\\steam.exe')
    const epic = existsSync('C:\\Program Files\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe')
    const candidates = [
      'C:\\Program Files\\Epic Games\\rocketleague\\Binaries\\Win64\\RocketLeague.exe',
      'C:\\Program Files (x86)\\Steam\\steamapps\\common\\rocketleague\\Binaries\\Win64\\RocketLeague.exe',
    ]
    return {
      launcher,
      launcherInstalled: launcher === 'steam' ? steam : launcher === 'epic' ? epic : steam || epic,
      rocketLeagueFound: candidates.some((item) => existsSync(item)),
      rocketLeagueRunning: windowsCommand('tasklist', ['/FI', 'IMAGENAME eq RocketLeague.exe', '/NH']).toLowerCase().includes('rocketleague.exe'),
      bakkesModFound: existsSync(path.join(root, 'bakkesmod', 'bakkesmod', 'bakkesmod.exe')),
      pluginDllFound: existsSync(path.join(root, 'bakkesmod', 'bakkesmod', 'plugins', 'rlcenter_career.dll')),
      rlbotFound: windowsCommand('where.exe', ['rlbot']).toLowerCase().includes('rlbot'),
      replayFound: existsSync(path.join(profile, 'Documents', 'My Games', 'Rocket League', 'TAGame', 'Demos')),
    }
  }
  const connectionSnapshot = () => {
    const health = careerBridge?.health()
    const found = installState()
    return {
      ...probeConnections({
        platform: process.platform,
        launcher: found.launcher,
        launcherInstalled: found.launcherInstalled,
        rocketLeagueFound: found.rocketLeagueFound,
        rocketLeagueRunning: found.rocketLeagueRunning,
        bakkesModFound: found.bakkesModFound,
        pluginDllFound: found.pluginDllFound,
        pluginLoaded: health?.pluginLoaded === true,
        bridgeListening: Boolean(health && health.phase !== 'stopped'),
        pluginAuthenticated: health?.authenticated === true && health.pluginLoaded === true,
        matchSessionReady: health?.matchSessionReady === true,
        rlbotFound: found.rlbotFound,
        replayFound: found.replayFound,
        packaged: app.isPackaged,
      }),
      plugin: pluginInstallPlan({ packaged: Boolean(bundledDll()) }),
      logFile: path.join(userData, 'logs', 'rl-center.log'),
      betaVersion: BETA_VERSION,
      bridge: health ?? {
        listening: false,
        address: '127.0.0.1' as const,
        port: 27401,
        phase: 'stopped' as const,
        authenticated: false,
        pluginLoaded: false,
        matchSessionReady: false,
        sessionId: null,
        careerId: null,
        fixtureId: null,
        lastError: bridgeError,
      },
    }
  }
  let selectedPlugin: string | null = null
  const seed = loadSeed()

  const findTeam = (sheet: string, teamId: string): RosterTeam => {
    const team = seed.entries.find((entry) => entry.sheet === sheet && entry.teamId === teamId)
    if (!team) throw new Error('That team is not in the selected roster snapshot.')
    return team
  }

  const peersFor = (sheet: string, region: string, teamId: string) => {
    const peers = seed.entries.filter((entry) => entry.sheet === sheet && entry.region === region && entry.teamId !== teamId)
    return [
      ...peers.filter((entry) => entry.players.length > 0),
      ...peers.filter((entry) => entry.players.length === 0),
    ].map((entry) => ({ team: entry.team, teamId: entry.teamId, hasPlayers: entry.players.length > 0 }))
  }

  const portraitUrl = (person: { portraitPath: string | null }): string | null => {
    if (!person.portraitPath || person.portraitPath.includes('..') || path.isAbsolute(person.portraitPath)) return null
    const full = path.resolve(userData, person.portraitPath)
    const root = path.resolve(userData, 'portraits')
    if (!full.startsWith(`${root}${path.sep}`)) return null
    try {
      const bytes = readFileSync(full)
      const kind = sniffImage(bytes)
      if (!kind) return null
      const mime = kind === 'jpg' ? 'image/jpeg' : kind === 'webp' ? 'image/webp' : 'image/png'
      return `data:${mime};base64,${bytes.toString('base64')}`
    } catch {
      return null
    }
  }

  const peopleFor = (careerId: string) => {
    const career = getCareer(db, careerId)
    if (!career) throw new Error('Career was not found.')
    const peers = peersFor(career.sheet, career.region, career.teamId)
    ensureSquad(db, careerId, peers)
    ensureCompetition(db, careerId, peers)
    return listPeople(db, careerId).map((person) => ({ ...person, portraitDataUrl: portraitUrl(person) }))
  }

  ipcMain.handle('bootstrap', () => ({
    productName: PRODUCT_NAME,
    appId: APP_ID,
    userData,
    databaseFile,
    referenceDate: seed.referenceDate,
    logoNote: seed.logoNote,
    rosters: seed.entries,
  }))

  ipcMain.handle('careers:list', () => listCareers(db))
  ipcMain.handle('careers:get', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return getCareer(db, id)
  })
  ipcMain.handle('careers:create', (_event, input: CreateCareerInput) => {
    const team = findTeam(String(input?.sheet ?? ''), String(input?.teamId ?? ''))
    const career = createCareer(db, input, team, new Date().toISOString(), peersFor(team.sheet, team.region, team.teamId))
    careerFile(career)
    return career
  })
  const editorPlayerView = (player: ReturnType<typeof listEditorPlayers>[number]) => ({
    ...player,
    portraitDataUrl: portraitUrl(player),
  })
  ipcMain.handle('editor:clubs', () => listEditorClubs(db))
  ipcMain.handle('editor:players', () => listEditorPlayers(db).map((player) => editorPlayerView(player)))
  ipcMain.handle('editor:news', () => listEditorNews(db))
  ipcMain.handle('editor:createClub', (_event, input: unknown) => createEditorClub(db, input as Parameters<typeof createEditorClub>[1]))
  ipcMain.handle('editor:updateClub', (_event, id: string, input: unknown) => updateEditorClub(db, String(id), input as Parameters<typeof updateEditorClub>[2]))
  ipcMain.handle('editor:replaceClub', (_event, original: unknown, replacement: unknown, confirmed: boolean) =>
    replaceEditorClub(db, original as Parameters<typeof replaceEditorClub>[1], replacement as Parameters<typeof replaceEditorClub>[2], confirmed === true),
  )
  ipcMain.handle('editor:createPlayer', (_event, input: unknown) => editorPlayerView(createEditorPlayer(db, input as Parameters<typeof createEditorPlayer>[1])))
  ipcMain.handle('editor:updatePlayer', (_event, id: string, input: unknown) =>
    editorPlayerView(updateEditorPlayer(db, String(id), input as Parameters<typeof updateEditorPlayer>[2])),
  )
  ipcMain.handle('editor:assign', (_event, playerId: string, clubId: string | null) =>
    editorPlayerView(assignEditorPlayer(db, String(playerId), clubId ? String(clubId) : null)),
  )
  ipcMain.handle('editor:portrait', (_event, playerId: string, encoded: string) => {
    if (typeof encoded !== 'string') throw new Error('Choose a PNG, JPG, or WEBP image.')
    const raw = encoded.includes(',') ? encoded.slice(encoded.indexOf(',') + 1) : encoded
    const bytes = Uint8Array.from(Buffer.from(raw, 'base64'))
    const kind = sniffImage(bytes)
    if (!kind) throw new Error('Choose a PNG, JPG, or WEBP image under 2 MB.')
    const relative = path.join('portraits', `editor-${String(playerId)}.${kind === 'jpg' ? 'jpg' : kind}`)
    mkdirSync(path.join(userData, 'portraits'), { recursive: true })
    writeFileSync(path.join(userData, relative), bytes)
    return editorPlayerView(setEditorPortrait(db, String(playerId), relative.split(path.sep).join('/')))
  })
  ipcMain.handle('market:search', (_event, careerId: string, filter: unknown) => searchMarket(db, String(careerId), (filter ?? {}) as Parameters<typeof searchMarket>[2]))
  ipcMain.handle('market:sign', (_event, careerId: string, editorPlayerId: string, terms: unknown) => {
    if (!terms || typeof terms !== 'object') throw new Error('Contract terms are missing.')
    return signTransfer(db, String(careerId), String(editorPlayerId), terms as ContractTerms)
  })
  ipcMain.handle('career:tactic', (_event, careerId: string, tactic: string) => setTactic(db, String(careerId), String(tactic)))
  ipcMain.handle('career:development', (_event, careerId: string, speed: string) => setDevelopmentSpeed(db, String(careerId), String(speed)))
  ipcMain.handle('career:training', (_event, careerId: string) => runTraining(db, String(careerId)))
  ipcMain.handle('editor:start', (_event, clubId: string) => {
    const club = listEditorClubs(db).find((item) => item.id === String(clubId) && item.status === 'active')
    if (!club) throw new Error('Choose an active club.')
    const career = createCareerFromEditor(
      db,
      {
        name: `${club.name} career`,
        role: 'general_manager',
        characterName: 'Lupo',
        country: 'France',
        sheet: club.sheet,
        teamId: `editor:${club.id}`,
        seriesLength: 'shortened',
        difficulty: 'professional',
        startingRating: null,
      },
      club.id,
      new Date().toISOString(),
      peersFor(club.sheet, club.region, `editor:${club.id}`),
    )
    careerFile(career)
    return career
  })
  ipcMain.handle('people:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return peopleFor(id)
  })
  ipcMain.handle('people:setStarter', (_event, careerId: string, personId: string, slot: number) => {
    if (slot !== 0 && slot !== 1 && slot !== 2) throw new Error('Choose a starter slot.')
    const person = setStarter(db, String(careerId), String(personId), slot)
    return { ...person, portraitDataUrl: portraitUrl(person) }
  })
  ipcMain.handle('people:setOvr', (_event, careerId: string, personId: string, ovr: number) => {
    const person = setPersonOvr(db, String(careerId), String(personId), Number(ovr))
    return { ...person, portraitDataUrl: portraitUrl(person) }
  })
  ipcMain.handle('people:portrait', (_event, careerId: string, personId: string, encoded: string) => {
    if (typeof encoded !== 'string') throw new Error('Choose a PNG, JPG, or WEBP image.')
    const raw = encoded.includes(',') ? encoded.slice(encoded.indexOf(',') + 1) : encoded
    const bytes = Uint8Array.from(Buffer.from(raw, 'base64'))
    const kind = sniffImage(bytes)
    if (!kind) throw new Error('Choose a PNG, JPG, or WEBP image under 2 MB.')
    const relative = path.join('portraits', `${String(personId)}.${kind === 'jpg' ? 'jpg' : kind}`)
    const directory = path.join(userData, 'portraits')
    mkdirSync(directory, { recursive: true })
    writeFileSync(path.join(userData, relative), bytes)
    const person = setPortraitPath(db, String(careerId), String(personId), relative.split(path.sep).join('/'))
    return { ...person, portraitDataUrl: portraitUrl(person) }
  })
  ipcMain.handle('fixtures:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    const career = getCareer(db, id)
    if (!career) throw new Error('Career was not found.')
    peopleFor(id)
    return listFixtures(db, id).map((fixture) => ({
      ...fixture,
      opponentPlayers: seed.entries.find((entry) => entry.sheet === career.sheet && entry.teamId === fixture.opponentTeamId)?.players ?? [],
    }))
  })
  ipcMain.handle('contracts:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listContracts(db, id)
  })
  ipcMain.handle('contracts:offer', (_event, careerId: string, personId: string, terms: unknown) => {
    if (!terms || typeof terms !== 'object') throw new Error('Contract terms are missing.')
    return offerContract(db, String(careerId), String(personId), terms as ContractTerms)
  })
  ipcMain.handle('contracts:request', (_event, id: string) => requestOwnContract(db, String(id)))
  ipcMain.handle('contracts:respond', (_event, careerId: string, contractId: string, action: 'accept' | 'reject' | 'counter', monthlyCents?: number) =>
    respondToContract(db, String(careerId), String(contractId), action, monthlyCents),
  )
  ipcMain.handle('contracts:release', (_event, careerId: string, contractId: string) => releaseContract(db, String(careerId), String(contractId)))
  ipcMain.handle('contracts:renew', (_event, careerId: string, contractId: string, terms: unknown) => {
    if (!terms || typeof terms !== 'object') throw new Error('Contract terms are missing.')
    return renewContract(db, String(careerId), String(contractId), terms as ContractTerms)
  })
  ipcMain.handle('staff:hire', (_event, careerId: string, name: string) => {
    const person = hireStaff(db, String(careerId), String(name))
    return { ...person, portraitDataUrl: portraitUrl(person) }
  })
  ipcMain.handle('payments:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listPayments(db, id)
  })
  ipcMain.handle('standings:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    peopleFor(id)
    return listStandings(db, id)
  })
  ipcMain.handle('seasons:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listSeasons(db, id)
  })
  ipcMain.handle('trophies:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listTrophies(db, id)
  })
  ipcMain.handle('history:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listStandingHistory(db, id)
  })
  ipcMain.handle('seasons:rollover', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return rolloverSeason(db, id)
  })
  ipcMain.handle('board:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listBoardDecisions(db, id)
  })
  ipcMain.handle('board:ask', (_event, id: string, kind: 'budget' | 'cash_injection', amountCents: number) => askCeo(db, String(id), kind, Number(amountCents)))
  ipcMain.handle('fixtures:simulate', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return simulateNextFixture(db, id)
  })
  ipcMain.handle('chats:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listConversations(db, id)
  })
  ipcMain.handle('chats:reply', (_event, careerId: string, conversationId: string, choice: string) =>
    replyToChat(db, String(careerId), String(conversationId), String(choice)),
  )
  ipcMain.handle('news:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listCareerEvents(db, id)
  })
  ipcMain.handle('people:history', (_event, careerId: string, personId: string) => listPersonHistory(db, String(careerId), String(personId)))
  ipcMain.handle('notices:list', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    return listNotifications(db, id)
  })
  ipcMain.handle('careers:delete', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('Career was not found.')
    deleteCareer(db, id)
    removeCareerFile(id)
    return true
  })
  ipcMain.handle('careers:rename', (_event, id: string, name: string) => {
    const career = renameCareer(db, id, name)
    careerFile(career)
    return career
  })
  ipcMain.handle('careers:save', (_event, id: string) => {
    const career = touchCareer(db, id)
    careerFile(career)
    return career
  })
  ipcMain.handle('careers:advance', (_event, id: string) => {
    const career = advanceCareerDay(db, id)
    careerFile(career)
    return career
  })
  ipcMain.handle('finance:get', (_event, id: string) => {
    if (!getCareer(db, id)) throw new Error('Career was not found.')
    return { accounts: accountBalances(db, id), lines: journalLines(db, id) }
  })
  ipcMain.handle('connection:status', async () => {
    await bridgeReady
    return connectionSnapshot()
  })
  ipcMain.handle('plugin:preview', async () => {
    const choice = await dialog.showOpenDialog({
      title: 'Choose rlcenter_career.dll',
      properties: ['openFile'],
      filters: [{ name: 'BakkesMod plugin', extensions: ['dll'] }],
    })
    if (choice.canceled || choice.filePaths.length === 0) {
      throw new Error('No DLL was selected. Nothing was copied.')
    }
    const source = choice.filePaths[0]
    const bytes = readFileSync(source)
    const inspected = inspectPluginFile(bytes)
    selectedPlugin = inspected.pe && inspected.marked && inspected.protocol ? source : null
    return {
      fileName: path.basename(source),
      source,
      bytes: bytes.length,
      detail: inspected.detail,
      destination: pluginDestination(),
      copiesFiles: false as const,
    }
  })
  const installApprovedPlugin = (source: string) => {
    if (process.platform !== 'win32' || !process.env.APPDATA) {
      throw new Error('This process has no BakkesMod plugins folder. Nothing was copied.')
    }
    const installed = installCareerPlugin({
      sourcePath: source,
      pluginsDir: path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'plugins'),
      approved: true,
    })
    careerLog(installed.detail)
    return installed
  }
  ipcMain.handle('plugin:previewBundled', () => {
    const source = bundledDll()
    if (!source) throw new Error('This build does not include rlcenter_career.dll. Nothing was copied.')
    const bytes = readFileSync(source)
    const inspected = inspectPluginFile(bytes)
    return {
      fileName: path.basename(source),
      source,
      bytes: bytes.length,
      detail: inspected.detail,
      destination: pluginDestination(),
      copiesFiles: false as const,
    }
  })
  ipcMain.handle('plugin:installBundled', (_event, approved: boolean) => {
    if (approved !== true) throw new Error('The copy was not approved. Nothing was written.')
    const source = bundledDll()
    if (!source) throw new Error('This build does not include rlcenter_career.dll. Nothing was copied.')
    return installApprovedPlugin(source)
  })
  ipcMain.handle('plugin:install', (_event, approved: boolean) => {
    if (approved !== true) throw new Error('The copy was not approved. Nothing was written.')
    if (!selectedPlugin) throw new Error('Choose a valid rlcenter_career.dll before approving the copy. Nothing was written.')
    return installApprovedPlugin(selectedPlugin)
  })
  const offlinePlan = (careerId: string) => {
    const career = getCareer(db, careerId)
    if (!career) throw new Error('Career was not found.')
    const launcher = getSetting(db, 'launcher')
    const starters = listPeople(db, careerId)
      .filter((person) => person.starterSlot !== null && person.kind !== 'staff')
      .sort((left, right) => (left.starterSlot ?? 0) - (right.starterSlot ?? 0))
    const human = starters.find((person) => person.kind === 'created')
    const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled')
    const opponents = seed.entries.find((entry) => entry.sheet === career.sheet && entry.teamId === fixture?.opponentTeamId)?.players ?? []
    if (launcher !== 'steam' && launcher !== 'epic') {
      return { launched: false as const, decalForced: false as const, skill: '', toml: '', note: 'Choose Steam or Epic in Setup before an offline match can be prepared.' }
    }
    if (!human) {
      return { launched: false as const, decalForced: false as const, skill: '', toml: '', note: 'The created career player is not in the starting three, so an offline match was not prepared.' }
    }
    const teammates = starters.filter((person) => person.id !== human.id).map((person) => person.displayName)
    if (teammates.length !== 2 || opponents.length < 3 || !fixture) {
      return {
        launched: false as const,
        decalForced: false as const,
        skill: '',
        toml: '',
        note: 'The saved lineup does not have two teammates and three named opponents, so the offline match was not prepared.',
      }
    }
    return rlbotMatchPlan({
      difficulty: career.difficulty,
      launcher,
      playerName: human.displayName,
      teammates,
      opponents: opponents.slice(0, 3),
    })
  }
  ipcMain.handle('bridge:plan', (_event, careerId: string) => {
    if (typeof careerId !== 'string') throw new Error('No career was selected.')
    return offlinePlan(careerId)
  })
  ipcMain.handle('bridge:play', async (_event, careerId: string) => {
    await bridgeReady
    if (typeof careerId !== 'string') throw new Error('No career was selected.')
    const career = getCareer(db, careerId)
    if (!career) throw new Error('Career was not found.')
    if (!canPlayMatch(career.role)) throw new Error('This role cannot file a played match.')
    refusePlayUnlessReady(connectionSnapshot().playReady)
    if (!careerBridge) throw new Error('The local bridge is not listening.')
    const plan = offlinePlan(careerId)
    if (!plan.toml) throw new Error(plan.note)
    const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled')
    if (!fixture) throw new Error('No scheduled match is saved.')
    const human = listPeople(db, careerId).find((person) => person.kind === 'created' && person.starterSlot !== null)
    if (!human) throw new Error('The created career player is not in the starting three.')
    const session = careerBridge.arm({ careerId, fixtureId: fixture.id, playerName: human.displayName })
    const file = sessionFile()
    if (!file) {
      careerBridge.disarm()
      throw new Error('APPDATA is not set, so the plugin session was not written.')
    }
    try {
      writeSecretFile(
        file,
        JSON.stringify({
          token: session.token,
          sessionId: session.sessionId,
          fixtureId: session.fixtureId,
          playerName: human.displayName,
          expiresAt: session.expiresAt,
        }),
      )
    } catch (error) {
      careerBridge.disarm()
      removeSecretFile(file)
      careerLog(error instanceof Error ? error.message : 'The match session file could not be protected.')
      throw new Error('The match session file could not be protected. The match was not armed.')
    }
    careerLog(`Match session armed for fixture ${fixture.id}. The token was not logged.`)
    return {
      armed: true,
      launched: false as const,
      fixtureId: fixture.id,
      detail:
        'Match Ready. The plugin can pick up this session on the open connection. This build does not launch Rocket League or RLBot. Finish the offline match, then return here. A score is saved only after match-start and match-result.',
    }
  })
  ipcMain.handle('bridge:mock', (_event, id: string) => runMockBridge(db, String(id)))
  ipcMain.handle('preset:get', (_event, careerId: string, personId: string) => getCarPreset(db, String(careerId), String(personId)))
  ipcMain.handle('preset:set', (_event, careerId: string, personId: string, input: unknown) => {
    if (!input || typeof input !== 'object') throw new Error('The preset is missing.')
    return setCarPreset(db, String(careerId), String(personId), input as Parameters<typeof setCarPreset>[3])
  })
  ipcMain.handle('settings:get', () => ({
    launcher: getSetting(db, 'launcher') ?? 'unset',
  }))
  ipcMain.handle('settings:launcher', (_event, launcher: string) => {
    if (launcher !== 'steam' && launcher !== 'epic' && launcher !== 'unset') {
      throw new Error('Choose Steam or Epic.')
    }
    setSetting(db, 'launcher', launcher)
    return { launcher }
  })
  ipcMain.handle('app:quit', () => {
    app.quit()
  })

  createWindow()
})

app.on('before-quit', () => {
  removeSecretFile(connectionFile())
  removeSecretFile(sessionFile())
  careerLog('Connection and match files were removed on exit.')
  void activeBridge?.stop()
})

app.on('window-all-closed', () => {
  app.quit()
})
