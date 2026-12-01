import { useEffect, useState } from 'react'
import { api } from '../api'

const CHECKS = [
  ['Rocket League', 'Not checked. Path detection runs on Windows and has not been tested here.'],
  ['BakkesMod', 'Not checked. The companion plugin is not installed by this build.'],
  ['RL center plugin', 'Not connected. No live match events are accepted yet.'],
  ['RLBot', 'Not checked. Career matches are not being played by bots.'],
  ['Replay folder', 'Not scanned.'],
  ['LAN', 'Not hosting. Two-client careers are not available in this build.'],
] as const

export function SetupScreen({
  userData,
  onBack,
}: {
  userData: string
  onBack: () => void
}) {
  const [launcher, setLauncher] = useState('unset')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void api()
      .getSettings()
      .then((settings) => setLauncher(settings.launcher))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Settings could not be read.'))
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
            {CHECKS.map(([name, detail]) => (
              <div className="roster-person" key={name}>
                <span>{name}</span>
                <span>{detail}</span>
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
