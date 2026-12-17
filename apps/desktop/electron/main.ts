import { offlineController } from './offline'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { inspectPluginFile, installCareerPlugin, pluginInstallPlan, probeConnections, refusePlayUnlessReady, rlbotMatchPlan, startCareerBridge, type CareerBridge } from '@rl-center/bridge-protocol'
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

type SeedFile = {
  sourceWorkbook: string
  referenceDate: string
  logoNote: string
  entries: RosterTeam[]
}

function loadSeed(): SeedFile {
  const file = path.join(repoRoot, 'data/seed/rosters.json')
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
    title: PRODUCT_NAME,
    backgroundColor: '#12151c',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(repoRoot, 'assets/branding/logo/RL_center_main_logo.png'),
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
    if (process.env.RL_CENTER_SMOKE === '1' && mainWindow) {
      const window = mainWindow
      void window.webContents.executeJavaScript(`new Promise((resolve,reject)=>{
        let ticks=0
        const timer=setInterval(()=>{
          if (++ticks>100) {clearInterval(timer);reject(new Error('Menu timeout'));return}
          const start=document.querySelector('.welcome')
          if (start && start.querySelector('img')?.naturalWidth) start.click()
          if (document.querySelector('.menu-row') && document.body.innerText.toLowerCase().includes('create a new career')) {
            clearInterval(timer); resolve('Menu and logo loaded')
          }
        },150)
      })`).then(async (result) => {
        const image = await window.webContents.capturePage()
        writeFileSync(path.join(userData,'menu.png'),image.toPNG())
        writeFileSync(path.join(userData,'ready.txt'),String(result))
        if (process.env.RUNNER_TEMP) writeFileSync(path.join(process.env.RUNNER_TEMP,'rl-center-menu.png'),image.toPNG())
        app.quit()
      }).catch(() => app.exit(2))
    }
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
    await win.webContents.executeJavaScript(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Simulate Match')?.click()`)
    await waitForText('Saved · Simulation')
    await settle()
    await shot('23-simulation.png')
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
  const sessionPath = process.platform === 'win32' && process.env.APPDATA
    ? path.join(process.env.APPDATA, 'bakkesmod', 'rlcenter_session.json') : null
  const clearSession = () => {
    if (sessionPath && careerBridge) rmSync(sessionPath,{force:true})
  }
  const offline = offlineController(repoRoot,userData,(reason)=>{
    if (careerBridge?.health().matchSessionReady) careerBridge.disarm()
    clearSession()
    bridgeError = reason
  })
  app.once('before-quit',()=>{ offline.stop(); clearSession() })
  const bridgeReady = process.env.RL_CENTER_SMOKE === '1' ? Promise.resolve() : startCareerBridge({
    port: 27401,
    onTerminal: (event) => {
      try {
        if (!careerBridge) throw new Error('The local bridge is not listening.')
        bridgeError = null
        acceptPluginEvent(db, event.session.careerId, event.messages, careerBridge.connectionToken(), event.witnessId)
      } catch (error) {
        bridgeError = error instanceof Error ? error.message : 'The bridge event was not saved.'
      } finally {
        clearSession()
        mainWindow?.webContents.send('career:changed',event.session.careerId)
      }
    },
  })
    .then((bridge) => {
      careerBridge = bridge
      activeBridge = bridge
      clearSession()
      if (process.platform === 'win32' && process.env.APPDATA) {
        const directory = path.join(process.env.APPDATA, 'bakkesmod')
        mkdirSync(directory, { recursive: true })
        writeFileSync(
          path.join(directory, 'rlcenter_connection.json'),
          JSON.stringify({ protocolVersion: 1, port: bridge.port, token: bridge.connectionToken() }),
        )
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
    const running = windowsCommand('tasklist', ['/FI', 'IMAGENAME eq RocketLeague.exe', '/NH']).toLowerCase().includes('rocketleague.exe')
    const steam = existsSync('C:\\Program Files (x86)\\Steam\\steam.exe')
    const epic = existsSync('C:\\Program Files\\Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe')
    const candidates = [
      'C:\\Program Files\\Epic Games\\rocketleague\\Binaries\\Win64\\RocketLeague.exe',
      'C:\\Program Files (x86)\\Steam\\steamapps\\common\\rocketleague\\Binaries\\Win64\\RocketLeague.exe',
    ]
    return {
      launcher,
      launcherInstalled: launcher === 'steam' ? steam : launcher === 'epic' ? epic : steam || epic,
      rocketLeagueFound: running || candidates.some((item) => existsSync(item)),
      rocketLeagueRunning: running,
      bakkesModFound: Boolean(careerBridge?.health().pluginLoaded) || existsSync(path.join(root, 'bakkesmod', 'bakkesmod', 'plugins')),
      pluginDllFound: existsSync(path.join(root, 'bakkesmod', 'bakkesmod', 'plugins', 'rlcenter_career.dll')),
      rlbotFound: offline.installed(),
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
      }),
      plugin: pluginInstallPlan(),
      offline: offline.status(),
      bridge: health ? {...health,lastError:bridgeError ?? health.lastError} : {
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
    const career = createCareer(db, input, team, new Date().toISOString(), peersFor(team.sheet, team.region, team.teamId), {tour:true})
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
    if (careerBridge?.health().matchSessionReady) throw new Error('Cancel the armed game in Match Center first.')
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
    selectedPlugin = inspected.pe && inspected.marked ? source : null
    const destination =
      process.platform === 'win32' && process.env.APPDATA
        ? path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'plugins', 'rlcenter_career.dll')
        : ''
    return {
      fileName: path.basename(source),
      source,
      bytes: bytes.length,
      detail: inspected.detail,
      destination,
      copiesFiles: false,
    }
  })
  ipcMain.handle('plugin:install', () => {
    if (!selectedPlugin) throw new Error('Choose a valid rlcenter_career.dll before approving the copy. Nothing was written.')
    if (process.platform !== 'win32' || !process.env.APPDATA) {
      throw new Error('This process has no BakkesMod plugins folder. Nothing was copied.')
    }
    return installCareerPlugin({
      sourcePath: selectedPlugin,
      pluginsDir: path.join(process.env.APPDATA, 'bakkesmod', 'bakkesmod', 'plugins'),
      approved: true,
    })
  })
  const offlinePlan = (careerId: string) => {
    const career = getCareer(db, careerId)
    if (!career) throw new Error('Career was not found.')
    const launcher = getSetting(db, 'launcher')
    const starters = listPeople(db, careerId)
      .filter((person) => person.starterSlot !== null && person.kind !== 'staff')
      .sort((left, right) => (left.starterSlot ?? 0) - (right.starterSlot ?? 0))
    const human = starters.find((person) => person.kind === 'created')
    const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled' && (item.homeTeamId ?? career.teamId) === career.teamId)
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
  ipcMain.handle('bridge:stop', async () => {
    await bridgeReady
    careerBridge?.disarm()
    clearSession()
    offline.stop()
    bridgeError = null
    return 'Session cleared. Any unfinished game stays on the schedule.'
  })
  ipcMain.handle('bridge:practice',async (_event,careerId:string)=>{
    await bridgeReady
    const career = getCareer(db,careerId)
    if (!career || !canPlayMatch(career.role)) throw new Error('Choose a player career.')
    if (careerBridge?.health().matchSessionReady) throw new Error('A match is already armed.')
    const plan = offlinePlan(careerId)
    if (!plan.toml) throw new Error(plan.note)
    bridgeError = null
    // Practice is intentionally distinct from the career roster.
    const launcher = getSetting(db,'launcher') === 'steam' ? 'steam' : 'epic'
    const warmup = rlbotMatchPlan({launcher,difficulty:career.difficulty,playerName:'Warmup',teammates:['Blue One','Blue Two'],opponents:['Orange One','Orange Two','Orange Three']})
    return offline.launch('practice',warmup.toml)
  })
  ipcMain.handle('bridge:play', async (_event, careerId: string, expectedId:string) => {
    await bridgeReady
    if (typeof careerId !== 'string') throw new Error('No career was selected.')
    const career = getCareer(db, careerId)
    if (!career) throw new Error('Career was not found.')
    if (!canPlayMatch(career.role)) throw new Error('This role cannot file a played match.')
    refusePlayUnlessReady(connectionSnapshot().playReady)
    if (!careerBridge) throw new Error('The local bridge is not listening.')
    const plan = offlinePlan(careerId)
    if (!plan.toml) throw new Error(plan.note)
    const fixture = listFixtures(db, careerId).find((item) => item.status === 'scheduled' && (item.homeTeamId ?? career.teamId) === career.teamId)
    if (!fixture) throw new Error('No scheduled match is saved.')
    const human = listPeople(db, careerId).find((person) => person.kind === 'created' && person.starterSlot !== null)
    if (!human) throw new Error('The created career player is not in the starting three.')
    if (fixture.id !== expectedId) throw new Error('The fixture changed. Reopen Match Center.')
    if (careerBridge.health().matchSessionReady) throw new Error('A match is already armed.')
    if (!sessionPath || !offline.installed()) throw new Error('Run setup-bots.cmd and check your RLBot v5 installation.')
    const rivals = seed.entries.find(e=>e.sheet===career.sheet && e.teamId===fixture.opponentTeamId)!.players
    const mates = listPeople(db,careerId).filter(p=>p.starterSlot!==null && p.id!==human.id && p.kind!=='staff')
    const session = careerBridge.arm({careerId,fixtureId:fixture.id})
    bridgeError = null
    try {
      writeFileSync(sessionPath, JSON.stringify({
        token:session.token, sessionId:session.sessionId,fixtureId:session.fixtureId,playerName:human.displayName,
        mate0:mates[0].displayName,mate1:mates[1].displayName,opponent0:rivals[0],opponent1:rivals[1],opponent2:rivals[2],
      }))
      return offline.launch('play',plan.toml)
    } catch(error) {
      careerBridge.disarm()
      clearSession()
      throw error
    }
  })
  if (process.env.RL_CENTER_CAPTURE_DIR) ipcMain.handle('bridge:mock', (_event, id: string) => runMockBridge(db, String(id)))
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
  void activeBridge?.stop()
})

app.on('window-all-closed', () => {
  app.quit()
})
