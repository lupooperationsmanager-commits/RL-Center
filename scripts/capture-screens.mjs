import { createRequire } from 'node:module'
import { mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const require = createRequire(import.meta.url)
const electronPath = require('electron')
const directory = path.resolve('docs/screenshots/squad-upgrade')
const userData = path.resolve('.user-data/capture')
rmSync(userData, { recursive: true, force: true })
mkdirSync(directory, { recursive: true })
mkdirSync(userData, { recursive: true })

const child = spawn(electronPath, [path.resolve('apps/desktop')], {
  env: {
    ...process.env,
    RL_CENTER_CAPTURE_DIR: directory,
    RL_CENTER_USER_DATA: path.resolve('.user-data/capture'),
    RL_CENTER_DISABLE_GPU: '1',
  },
  stdio: 'inherit',
})

child.on('exit', (code) => {
  process.exit(code ?? 1)
})
