import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { inspectPluginFile, installCareerPlugin } from './install'

function fakeDll(): Buffer {
  const bytes = Buffer.alloc(160)
  bytes.write('MZ', 0, 'ascii')
  bytes.writeUInt32LE(0x40, 0x3c)
  bytes.write('PE\0\0', 0x40, 'ascii')
  bytes.write('RL Center Career', 0x50, 'ascii')
  bytes.write('RLCENTER_PROTOCOL_1', 0x70, 'ascii')
  return bytes
}

describe('plugin install', () => {
  it('refuses an unapproved copy and leaves other plugins alone', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'rlcenter-plugin-'))
    const sourceDir = path.join(root, 'source')
    const pluginsDir = path.join(root, 'bakkesmod', 'bakkesmod', 'plugins')
    mkdirSync(sourceDir, { recursive: true })
    mkdirSync(pluginsDir, { recursive: true })
    const source = path.join(sourceDir, 'rlcenter_career.dll')
    writeFileSync(source, fakeDll())
    writeFileSync(path.join(pluginsDir, 'other.dll'), Buffer.from('leave-me'))
    writeFileSync(path.join(pluginsDir, 'rlcenter_career.dll'), Buffer.from('MZ old plugin bytes'))
    expect(() => installCareerPlugin({ sourcePath: source, pluginsDir, approved: false })).toThrow(/not approved/)
    expect(readFileSync(path.join(pluginsDir, 'other.dll'), 'utf8')).toBe('leave-me')
    const installed = installCareerPlugin({ sourcePath: source, pluginsDir, approved: true })
    expect(installed.copied).toBe(true)
    expect(installed.backupPath).toMatch(/\.bak$/)
    expect(readFileSync(installed.destination).includes(Buffer.from('RL Center Career'))).toBe(true)
    expect(readFileSync(path.join(pluginsDir, 'other.dll'), 'utf8')).toBe('leave-me')
    expect(inspectPluginFile(Buffer.from('not a dll')).pe).toBe(false)
    expect(() => installCareerPlugin({ sourcePath: path.join(sourceDir, 'other.dll'), pluginsDir, approved: true })).toThrow(/Only rlcenter_career.dll/)
    const stale = Buffer.from(fakeDll())
    stale.fill(0, 0x70, 0x70 + 'RLCENTER_PROTOCOL_1'.length)
    writeFileSync(source, stale)
    expect(() => installCareerPlugin({ sourcePath: source, pluginsDir, approved: true })).toThrow(/protocol/)
    expect(readFileSync(path.join(pluginsDir, 'other.dll'), 'utf8')).toBe('leave-me')
  })
})
