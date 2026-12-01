import { useEffect, useState, type FormEvent } from 'react'
import { ROLE_LABEL } from '@rl-center/domain'
import type { Career } from '../api'
import { api } from '../api'

export function EditorScreen({
  careers,
  onBack,
  onChanged,
}: {
  careers: Career[]
  onBack: () => void
  onChanged: () => void
}) {
  const [index, setIndex] = useState(0)
  const selected = careers[index] ?? null
  const [name, setName] = useState(selected?.name ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setName(selected?.name ?? '')
  }, [selected?.id, selected?.name])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
        return
      }
      if (target.tagName === 'INPUT') return
      if (event.key === 'ArrowDown') setIndex((value) => Math.min(careers.length - 1, value + 1))
      if (event.key === 'ArrowUp') setIndex((value) => Math.max(0, value - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function rename(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    setError(null)
    try {
      await api().renameCareer(selected.id, name)
      setMessage(`Saved “${name.trim()}”.`)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Rename failed.')
    }
  }

  return (
    <div className="stage">
      <div className="screen-pad">
        <div className="crumb">CAREER EDITOR</div>
        <div className="grid-2">
          <section className="panel">
            <h2>Saved careers</h2>
            {careers.length === 0 ? <p className="empty">No careers yet.</p> : null}
            {careers.map((career, careerIndex) => (
              <button
                key={career.id}
                type="button"
                className="option"
                aria-pressed={careerIndex === index}
                onClick={() => setIndex(careerIndex)}
              >
                {career.name}
                <small>
                  {ROLE_LABEL[career.role]} · {career.teamName} · {career.sheet}
                </small>
              </button>
            ))}
            <p className="money-note">
              Creating a new club, editing history, and replacing a club with an archived identity are later editor
              steps. This screen renames a save and shows the roster that was copied into it.
            </p>
          </section>
          {selected ? (
            <section className="panel">
              <h2>{selected.teamName}</h2>
              <p>
                {selected.region} · {selected.event}
              </p>
              <p>
                {selected.rosterStatus} / {selected.eventParticipation}
              </p>
              {selected.players.length === 0 ? (
                <p>No confirmed players are stored for this snapshot.</p>
              ) : (
                selected.players.map((player) => (
                  <div className="roster-person" key={player}>
                    <span>{player}</span>
                    <span>Imported</span>
                  </div>
                ))
              )}
              {selected.startingRating !== null ? (
                <p>Your player {selected.characterName}: rating {selected.startingRating}</p>
              ) : null}
              <form className="rename-row" onSubmit={(event) => void rename(event)}>
                <label htmlFor="rename">Save name</label>
                <input id="rename" value={name} onChange={(event) => setName(event.target.value)} />
                <button className="primary" type="submit" style={{ marginTop: 12 }}>
                  Save name
                </button>
              </form>
              {message ? <p className="banner">{message}</p> : null}
              {error ? <p className="error">{error}</p> : null}
            </section>
          ) : null}
        </div>
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back
      </div>
    </div>
  )
}
