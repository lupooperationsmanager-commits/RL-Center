import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { removeSecretFile, writeSecretFile } from './secrets'

function expectOwnerOnly(file: string): void {
  if (process.platform !== 'win32') {
    expect(statSync(file).mode & 0o777).toBe(0o600)
    return
  }
  const account = process.env.USERNAME ?? ''
  expect(account.length).toBeGreaterThan(0)
  const listing = execFileSync('icacls', [file], { encoding: 'utf8' }).toLowerCase()
  expect(listing).toContain(account.toLowerCase())
  expect(listing).not.toMatch(/\\everyone:/)
  expect(listing).not.toMatch(/\\users:/)
}

describe('secret files', () => {
  it('limits a token file to the owner and removes it without echoing the token', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'rlcenter-secret-'))
    const file = path.join(root, 'bakkesmod', 'rlcenter_connection.json')
    const token = 'abc123tokenvalue99'
    writeSecretFile(file, JSON.stringify({ token }))
    expectOwnerOnly(file)
    expect(readFileSync(file, 'utf8')).toContain(token)
    removeSecretFile(file)
    expect(() => statSync(file)).toThrow()
    expect(() => writeSecretFile(path.join(root, 'again.json'), token)).not.toThrow()
  })
})