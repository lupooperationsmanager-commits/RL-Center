import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { APP_ID, PRODUCT_NAME, type CreateCareerInput } from '@rl-center/domain'
import {
  accountBalances,
  advanceCareerDay,
  createCareer,
  deleteCareer,
  getCareer,
  getSetting,
  journalLines,
  listCareers,
  openDatabase,
  renameCareer,
  setSetting,
  touchCareer,
  type CareerRecord,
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
    await waitForText('Lupo')
    await settle()
    await shot('04-career-desktop.png')
    await win.webContents.executeJavaScript(`window.__rlCenterTest.openApp('squad')`)
    await waitForText('Squad list')
    await settle()
    await shot('05-squad.png')
    app.exit(0)
  } catch (error) {
    console.error(error)
    app.exit(1)
  }
}

app.whenReady().then(() => {
  mkdirSync(userData, { recursive: true })
  mkdirSync(path.join(userData, 'careers'), { recursive: true })
  const db = openDatabase(databaseFile)
  const seed = loadSeed()

  const findTeam = (sheet: string, teamId: string): RosterTeam => {
    const team = seed.entries.find((entry) => entry.sheet === sheet && entry.teamId === teamId)
    if (!team) throw new Error('That team is not in the selected roster snapshot.')
    return team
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
    const career = createCareer(db, input, team)
    careerFile(career)
    return career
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

app.on('window-all-closed', () => {
  app.quit()
})
