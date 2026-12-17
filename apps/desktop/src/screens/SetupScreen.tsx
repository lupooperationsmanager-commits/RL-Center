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
  const [preview, setPreview] = useState<{ fileName: string; source: string; bytes: number; detail: string; destination: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      <div className="screen-pad">
        <div className="crumb">SETUP</div>
        <div className="grid-2">
          <section className="panel">
            <h2>Rocket League launcher</h2>
            <p>Choose your installed launcher for offline play. Simulations work without Rocket League.</p>
            <button type="button" className="option" aria-pressed={launcher === 'steam'} onClick={() => void choose('steam')}>
              Steam
            </button>
            <button type="button" className="option" aria-pressed={launcher === 'epic'} onClick={() => void choose('epic')}>
              Epic Games
            </button>
            <p className="money-note">Saved launcher: {launcher}</p>
            <p className="money-note">Career files · {userData}</p>
            <h3>Offline 3v3 setup</h3>
            <ol className="setup-steps">
              <li>Install Rocket League, RLBot v5, BakkesMod and Python 3.12. Run setup-bots.cmd from the RL center folder.</li>
              <li>Choose the DLL in Optional plugin. Check its location before approving the copy.</li>
              <li>Use the official offline launch option without EAC. Start BakkesMod and use Match Center → Offline practice.</li>
              <li>Load the plugin in the BakkesMod console with <code>plugin load rlcenter_career</code>. Wait for authentication, then start your game from Match Center.</li>
            </ol>
            <p className="money-note">Never use this setup for online play. Restart with EAC before matchmaking.</p>
            {error ? <p className="error">{error}</p> : null}
          </section>
          <section className="panel">
            <h2>Connections</h2>
            <p>
              {bridge?.listening
                ? `Local bridge listening on 127.0.0.1:${bridge.port}.`
                : 'Local bridge is not listening.'}{' '}
              {bridge?.authenticated ? 'Plugin authenticated.' : 'Plugin not authenticated.'}
            </p>
            {bridge?.matchSessionReady ? ' Match session is armed.' : ' Match session is not armed.'}
            {bridge?.lastError ? <p className="error">{bridge.lastError}</p> : null}
            {plugin ? (
              <p className="money-note">
                Plugin install: {plugin.detail} Destination {plugin.destination}. Files copied: {plugin.copiesFiles ? 'yes' : 'no'}.
              </p>
            ) : null}
            {preview ? (
              <p className="money-note">
                Selected {preview.fileName} ({preview.bytes} bytes) from {preview.source}. Destination {preview.destination || 'none on this process'}. {preview.detail}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setError(null)
                void api()
                  .previewPlugin()
                  .then(setPreview)
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The DLL was not selected.'))
              }}
            >
              Choose plugin DLL
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null)
                void api()
                  .installPlugin()
                  .then((result) => setError(result.detail))
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The plugin was not copied.'))
              }}
            >
              Approve install
            </button>
            {probes.map((probe) => (
              <div className="roster-person" key={probe.name}>
                <span>{probe.name} · {probe.status}</span>
                <span>{probe.detail}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back
      </div>
    </div>
  )
}
