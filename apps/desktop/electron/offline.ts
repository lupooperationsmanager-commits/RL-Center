import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import path from 'node:path'

// Only launch the fixed private Python environment and our bundled helper.
// Match plans come from roster records in the main process, never the renderer.
export function offlineController(repo: string, profile: string, failed: (reason:string)=>void) {
  const local = process.env.LOCALAPPDATA
  const python = path.join(local ?? '', 'RL center', 'bots','Scripts','python.exe')
  const script = path.join(repo,'scripts','windows','launch_match.py')
  const dir = path.join(profile,'offline')
  let proc: ChildProcessWithoutNullStreams | null = null
  let waiting = false
  let note = 'Ready to prepare an offline practice game.'
  let timeout: NodeJS.Timeout | undefined
  function installed() {
    return process.platform==='win32' && Boolean(local) && existsSync(python) && existsSync(script)
  }
  function stop() {
    clearTimeout(timeout)
    waiting = false
    const child = proc
    proc = null
    if (child && !child.killed) {
      child.stdin.end('quit\n')
      setTimeout(()=>{ if (child.exitCode === null) child.kill() },3500).unref()
    }
    note = 'Helper closed. Exit the game separately if needed.'
  }
  function launch(mode: 'practice'|'play', toml:string) {
    if (!installed()) throw new Error('Run setup-bots.cmd and install RLBot v5 first.')
    if (!toml || waiting) throw new Error('Wait for the current match request to finish.')
    mkdirSync(dir,{recursive:true})
    writeFileSync(path.join(dir,mode+'.toml'),toml,'utf8')
    if (!proc) {
      const child = spawn(python,['-I','-u',script],{cwd:dir,windowsHide:true,shell:false})
      proc = child
      function fail() {
        if (child !== proc) return
        stop()
        note = 'RLBot stopped. Check the v5 server and restart offline practice. No pending score was submitted.'
        failed(note)
      }
      child.once('error',fail)
      child.stdin.on('error', fail)
      child.once('exit',fail)
      child.stderr.resume()
      createInterface({input:child.stdout}).on('line',(line)=>{
        if(proc === child && line.trim()==='RLC_READY') {
          clearTimeout(timeout)
          waiting=false
          note='RLBot reported a game packet. Only a validated plugin result counts.'
        }
      })
    }
    waiting = true
    note = mode==='practice' ? 'Opening offline practice. Practice cannot change your career.' : 'Request sent. Waiting for Rocket League.'
    timeout = setTimeout(()=>{
      if (waiting) {
        stop()
        note = 'No game packet within three minutes. Check RLBot and try again.'
        failed(note)
      }
    },180000)
    proc.stdin.write(mode+'\n')
    return note
  }
  return { launch, stop, installed, status:()=>({installed:installed(),running:!!proc,waiting,note}) }
}
