// Preserve layout so that the development and packaged paths agree.
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname,'../..')
const out = path.join(root,'release','RL center')
const app = path.join(out,'resources','app')
const dist = path.dirname(require.resolve('electron/package.json',{paths:[path.join(root,'apps/desktop')]}))
const runtime = process.env.WINDOWS_ELECTRON_DIST || path.dirname(require(path.join(dist,'index.js')))
if (process.arch !== 'x64' || !fs.existsSync(path.join(runtime,'electron.exe'))) {
  throw new Error('Build with 64-bit Node on Windows after npm ci and npm run build.')
}
if (require(path.join(dist,'package.json')).version !== fs.readFileSync(path.join(runtime,'version'),'utf8').trim()) throw new Error('Unexpected Electron runtime version.')
if (fs.existsSync(out)) throw new Error('Move the previous release/RL center folder before packaging.')
fs.mkdirSync(out,{recursive:true})
fs.cpSync(runtime,out,{recursive:true})
fs.renameSync(path.join(out,'electron.exe'),path.join(out,'RL center.exe'))
fs.rmSync(path.join(out,'resources','default_app.asar'),{force:true})
fs.mkdirSync(app,{recursive:true})
const copy = (from,to) => {
  fs.mkdirSync(path.dirname(to),{recursive:true})
  fs.cpSync(path.join(root,from),to,{recursive:true})
}
for (const rel of ['apps/desktop/dist','apps/desktop/dist-electron','data/seed/rosters.json','assets/branding/logo/RL_center_main_logo.png']) copy(rel,path.join(app,rel))
for (const rel of ['scripts/windows/launch_match.py','scripts/windows/setup-bots.cmd','docs/PLAYTEST.md']) {
  if (fs.existsSync(path.join(root,rel))) copy(rel,rel.endsWith('.py') ? path.join(app,rel) : path.join(out,path.basename(rel)))
}
const native = 'native/rlcenter_career/build/Release/rlcenter_career.dll'
if (fs.existsSync(path.join(root,native))) copy(native,path.join(out,'Optional plugin','rlcenter_career.dll'))
const info={name:'rl-center',productName:'RL center',version:'0.2.0',main:'apps/desktop/dist-electron/main.js'}
fs.writeFileSync(path.join(app,'package.json'),JSON.stringify(info,null,2))
for (const rel of [info.main,'apps/desktop/dist-electron/preload.js','apps/desktop/dist/index.html','data/seed/rosters.json']) fs.accessSync(path.join(app,rel))
const ico = path.join(root,'assets/branding/apps/RL_center_windows.ico')
if (fs.existsSync(ico)) fs.copyFileSync(ico,path.join(out,'RL center.ico'))
// Delete only the files distributed with this build on uninstall.
const removal = []
function addDir(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,entry.name)
    const rel = path.relative(out,file).split(path.sep).join('\\')
    if (/[$"\r\n]/.test(rel)) throw new Error('Bad package filename')
    if (entry.isDirectory()) addDir(file)
    removal.push((entry.isDirectory()?'RMDir ':'Delete ')+'"$INSTDIR\\'+rel+'"')
  }
}
addDir(out)
fs.writeFileSync(path.join(root,'installer','remove-package.nsh'),removal.join('\r\n'))
console.log('Windows folder ready at',out)
