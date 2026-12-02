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
  const [bridge, setBridge] = useState<{ listening: boolean; authenticated: boolean; port: number; lastError: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void api()
      .getSettings()
      .then((settings) => setLauncher(settings.launcher))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Settings could not be read.'))
    void api()
      .connectionStatus()
      .then((status) => {
        setProbes(status.probes)
        setPlugin(status.plugin)
        setBridge(status.bridge)
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The connection check failed.'))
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
            <p>The choice is saved. This Linux session does not launch Steam or Epic.</p>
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
            <p>
              {bridge?.listening
                ? `Local bridge listening on 127.0.0.1:${bridge.port}.`
                : 'Local bridge is not listening.'}{' '}
              {bridge?.authenticated ? 'Plugin authenticated.' : 'Plugin not authenticated.'}
            </p>
            {bridge?.lastError ? <p className="error">{bridge.lastError}</p> : null}
            {plugin ? (
              <p className="money-note">
                Plugin install: {plugin.detail} Destination {plugin.destination}. Files copied: {plugin.copiesFiles ? 'yes' : 'no'}.
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setError(null)
                void api().repairPlugin().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Repair did not run.'))
              }}
            >
              Install or repair plugin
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
