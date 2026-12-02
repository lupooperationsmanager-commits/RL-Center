import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Writes a local token file for the current user.
 * The contents are not returned in errors and must not be logged.
 */
export function writeSecretFile(filePath: string, contents: string): void {
  mkdirSync(path.dirname(filePath), { recursive: true })
  writeFileSync(filePath, contents, { encoding: 'utf8', mode: 0o600 })
  if (process.platform === 'win32') {
    restrictWindowsFile(filePath)
    return
  }
  chmodSync(filePath, 0o600)
}

export function removeSecretFile(filePath: string | null): void {
  if (!filePath) return
  rmSync(filePath, { force: true })
}

function restrictWindowsFile(filePath: string): void {
  const account = process.env.USERNAME || process.env.USER
  if (!account) throw new Error('The token file could not be limited to the current user.')
  try {
    execFileSync('icacls', [filePath, '/inheritance:r', '/grant:r', `${account}:(R,W)`], {
      windowsHide: true,
      stdio: 'pipe',
    })
  } catch {
    throw new Error('The token file could not be limited to the current user.')
  }
}
