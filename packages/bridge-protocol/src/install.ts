import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const PLUGIN_NAME = 'rlcenter_career.dll'
const MARKER = 'RL Center Career'

export function inspectPluginFile(bytes: Buffer): { pe: boolean; marked: boolean; detail: string } {
  const pe = bytes.length > 0x44 && bytes[0] === 0x4d && bytes[1] === 0x5a
  const offset = pe ? bytes.readUInt32LE(0x3c) : 0
  const peSignature = pe && offset > 0 && offset + 4 < bytes.length && bytes.toString('ascii', offset, offset + 4) === 'PE\0\0'
  const marked = bytes.includes(Buffer.from(MARKER, 'ascii'))
  if (!pe || !peSignature) {
    return { pe: false, marked, detail: 'The file is not a Windows PE DLL. Nothing was copied.' }
  }
  if (!marked) {
    return { pe: true, marked: false, detail: 'The DLL does not contain the RL Center Career marker. Nothing was copied.' }
  }
  return { pe: true, marked: true, detail: 'The file is a PE DLL and contains the RL Center Career marker.' }
}

function isBakkesPluginsDir(directory: string): boolean {
  const normalized = directory.replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase()
  return normalized.endsWith('\\bakkesmod\\bakkesmod\\plugins')
}

/**
 * Copies only rlcenter_career.dll into a BakkesMod plugins directory after approval.
 * An older copy of this plugin is renamed beside it. Other files are left in place.
 */
export function installCareerPlugin(input: { sourcePath: string; pluginsDir: string; approved: boolean }): {
  copied: boolean
  destination: string
  backupPath: string | null
  detail: string
} {
  const destination = path.join(input.pluginsDir, PLUGIN_NAME)
  if (!input.approved) {
    throw new Error('The copy was not approved. Nothing was written.')
  }
  if (path.basename(input.sourcePath).toLowerCase() !== PLUGIN_NAME) {
    throw new Error('Only rlcenter_career.dll can be installed. Nothing was written.')
  }
  if (!isBakkesPluginsDir(input.pluginsDir)) {
    throw new Error('The destination is not the BakkesMod plugins folder. Nothing was written.')
  }
  if (!existsSync(input.sourcePath)) throw new Error('The selected DLL was not found. Nothing was written.')
  const bytes = readFileSync(input.sourcePath)
  const inspected = inspectPluginFile(bytes)
  if (!inspected.pe || !inspected.marked) throw new Error(inspected.detail)
  mkdirSync(input.pluginsDir, { recursive: true })
  let backupPath: string | null = null
  if (existsSync(destination)) {
    backupPath = `${destination}.bak`
    copyFileSync(destination, backupPath)
  }
  copyFileSync(input.sourcePath, destination)
  if (!existsSync(destination) || statSync(destination).size !== bytes.length) {
    throw new Error('The DLL copy did not finish. Check the plugins folder before loading it.')
  }
  return {
    copied: true,
    destination,
    backupPath,
    detail: backupPath
      ? 'The previous rlcenter_career.dll was backed up and the selected file was copied.'
      : 'rlcenter_career.dll was copied into the BakkesMod plugins folder.',
  }
}
