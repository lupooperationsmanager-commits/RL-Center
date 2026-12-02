import { useEffect, useState } from 'react'
import { api } from '../api'

export function SetupScreen({
  userData,
  onBack,
}: {
  userData: string
  onBack: () => void
}) {
  const [launcher, setLauncher] = useState('unset')
  const [probes, setProbes] = useState<Array<{ name: string; status: string; detail: string }>>([])
  const [plugin, setPlugin] = useState<{ built: boolean; copiesFiles: boolean; destination: string; detail: string } | null>(null)
  const [bridge, setBridge] = useState<{ listening: boolean; authenticated: boolean; port: number; lastError: string | null; matchSessionReady?: boolean } | null>(null)
  const [preview, setPreview] = useState<{ fileName: string; source: string; bytes: number; detail: string; destination: string; bundled?: boolean } | null>(null)
  const [logFile, setLogFile] = useState('')
  const [betaVersion, setBetaVersion] = useState('development beta')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = () => {
      void api()
        .getSettings()
        .then((settings) => {
          if (alive) setLauncher(settings.launcher)
        })
        .catch((caught: unknown) => {
          if (alive) setError(caught instanceof Error ? caught.message : 'Settings could not be read.')
        })
      void api()
        .connectionStatus()
        .then((status) => {
          if (!alive) return
          setProbes(status.probes)
          setPlugin(status.plugin)
          setBridge(status.bridge)
          setLogFile(status.logFile ?? '')
          setBetaVersion(status.betaVersion ?? 'development beta')
        })
        .catch((caught: unknown) => {
          if (alive) setError(caught instanceof Error ? caught.message : 'The connection check failed.')
        })
    }
    load()
    const timer = window.setInterval(load, 2000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  async function choose(next: 'steam' | 'epic') {
    setError(null)
    try {
      const saved = await api().setLauncher(next)
      setLauncher(saved.launcher)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The launcher choice was not saved.')
    }
  }

  return (
    <div className="stage">
      <div className="setup-pad">
        <div className="crumb">SETUP</div>
        <div className="grid-2">
          <section className="panel">
            <h2>Rocket League launcher</h2>
            <p>Development beta {betaVersion}. The choice is saved. This screen does not launch Steam or Epic.</p>
            <button type="button" className="option" aria-pressed={launcher === 'steam'} onClick={() => void choose('steam')}>
              Steam
            </button>
            <button type="button" className="option" aria-pressed={launcher === 'epic'} onClick={() => void choose('epic')}>
              Epic Games
            </button>
            <p className="money-note">Saved launcher: {launcher}</p>
            <p className="money-note">Career files: {userData}</p>
            {error ? <p className="error">{error}</p> : null}
          </section>
          <section className="panel">
            <h2>Connections</h2>
            <p className="connection-pill" data-testid="plugin-connected">
              {bridge?.authenticated ? 'Plugin Connected' : 'Plugin not connected'}
            </p>
            <p className="connection-pill" data-testid="match-ready">
              {bridge?.matchSessionReady ? 'Match Ready' : 'Match not ready'}
            </p>
            <p>
              {bridge?.listening
                ? `Local bridge listening on 127.0.0.1:${bridge.port}.`
                : 'Local bridge is not listening.'}{' '}
              Plugin Connected is the hello handshake. Match Ready is a separate armed fixture. Neither one files a score.
            </p>
            {bridge?.lastError ? <p className="error">{bridge.lastError}</p> : null}
            <div className="probe-list">
              {probes.map((probe) => (
                <div className="roster-person" key={probe.name}>
                  <span>{probe.name} · {probe.status}</span>
                  <span>{probe.detail}</span>
                </div>
              ))}
            </div>
            {plugin ? (
              <p className="money-note">
                Plugin install: {plugin.detail} Destination {plugin.destination}. Files copied: {plugin.copiesFiles ? 'yes' : 'no'}.
              </p>
            ) : null}
            {preview ? (
              <p className="money-note">
                Ready to copy {preview.fileName} ({preview.bytes} bytes) from {preview.source}. Destination {preview.destination || 'none on this process'}. Other plugins stay in place. An older rlcenter_career.dll is kept as rlcenter_career.dll.bak. {preview.detail}
              </p>
            ) : null}
            {notice ? <p className="money-note">{notice}</p> : null}
            <button
              type="button"
              onClick={() => {
                setError(null)
                setNotice(null)
                void api()
                  .previewBundledPlugin()
                  .then((result) => setPreview({ ...result, bundled: true }))
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The packaged DLL was not found.'))
              }}
            >
              Install / Repair Plugin
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null)
                setNotice(null)
                void api()
                  .previewPlugin()
                  .then((result) => setPreview({ ...result, bundled: false }))
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The DLL was not selected.'))
              }}
            >
              Choose a different DLL
            </button>
            <button
              type="button"
              disabled={!preview}
              onClick={() => {
                if (!preview) return
                setError(null)
                void (preview.bundled ? api().installBundledPlugin() : api().installPlugin())
                  .then((result) => {
                    setNotice(result.detail)
                    setPreview(null)
                  })
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The plugin was not copied.'))
              }}
            >
              Approve copy
            </button>
            {logFile ? <p className="money-note">Log: {logFile}. Tokens are not written there.</p> : null}
          </section>
        </div>
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back
      </div>
    </div>
  )
}
