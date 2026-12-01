import { useEffect, useState } from 'react'
import { ROLE_LABEL } from '@rl-center/domain'
import type { Career } from '../api'
import { api } from '../api'
import { formatTimestamp } from '../format'

export function JoinCareerScreen({
  careers,
  onBack,
  onOpen,
  onDeleted,
}: {
  careers: Career[]
  onBack: () => void
  onOpen: (career: Career) => void
  onDeleted: () => void
}) {
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const selected = careers[index] ?? null

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
      }
      if (event.key === 'ArrowDown') setIndex((value) => Math.min(careers.length - 1, value + 1))
      if (event.key === 'ArrowUp') setIndex((value) => Math.max(0, value - 1))
      if (event.key === 'Enter' && selected) {
        event.preventDefault()
        onOpen(selected)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function remove(career: Career) {
    if (!window.confirm(`Delete ${career.name}? This removes the save from RL center.`)) return
    try {
      await api().deleteCareer(career.id)
      onDeleted()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Delete failed.')
    }
  }

  return (
    <div className="stage">
      <div className="wide-panel">
        <h1>LOAD</h1>
        {selected ? (
          <p>
            {ROLE_LABEL[selected.role]} · {selected.teamName} · {selected.season} {selected.league} · Day{' '}
            {selected.currentDay}
          </p>
        ) : (
          <p>No saves on this machine.</p>
        )}
        {error ? <p className="error">{error}</p> : null}
        {careers.length === 0 ? (
          <p className="empty">Create a career from the main menu. Nothing is stored until you do.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Mode</th>
                <th>Team</th>
                <th>Last modified</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {careers.map((career, careerIndex) => (
                <tr key={career.id} className={careerIndex === index ? 'is-selected' : undefined}>
                  <td>{career.name}</td>
                  <td>{ROLE_LABEL[career.role]}</td>
                  <td>{career.teamName}</td>
                  <td>{formatTimestamp(career.updatedAt)} UTC</td>
                  <td>
                    <button type="button" onClick={() => onOpen(career)}>
                      Open
                    </button>
                    <button type="button" onClick={() => void remove(career)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back <kbd>ENTER</kbd> Load
      </div>
    </div>
  )
}
