import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_LABEL,
  PLAYSTYLE_LABEL,
  PLAYSTYLES,
  attributesAround,
  formatMoney,
  type PlayStyle,
} from '@rl-center/domain'
import type { Career, EditorClub, EditorClubInput, EditorNews, EditorPlayer, RosterEntry } from '../api'
import { api } from '../api'
import { Portrait } from './SquadScreen'

const SHEETS = ['2026 RLCS Worlds', '2026 CRL', '2027 RLCS Kickoff', '2027 CRL Pending']

export function EditorScreen({
  careers,
  rosters,
  focusClubId,
  onBack,
  onChanged,
  onStartCareer,
}: {
  careers: Career[]
  rosters: RosterEntry[]
  focusClubId?: string
  onBack: () => void
  onChanged: () => void
  onStartCareer: (clubId: string) => Promise<void>
}) {
  const [clubs, setClubs] = useState<EditorClub[]>([])
  const [players, setPlayers] = useState<EditorPlayer[]>([])
  const [news, setNews] = useState<EditorNews[]>([])
  const [clubId, setClubId] = useState<string | null>(focusClubId ?? null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [clubForm, setClubForm] = useState<EditorClubInput>({
    name: '',
    abbreviation: '',
    region: 'EU',
    league: 'RLCS',
    sheet: '2027 RLCS Kickoff',
    cashCents: 250_000_000,
    worthCents: 250_000_000,
  })
  const [replaceId, setReplaceId] = useState(rosters[0]?.teamId ?? '')
  const [confirmed, setConfirmed] = useState(false)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState('')
  const [country, setCountry] = useState('France')
  const [ovr, setOvr] = useState(75)
  const [potential, setPotential] = useState(85)
  const [playstyle, setPlaystyle] = useState<PlayStyle>('balanced')
  const [availability, setAvailability] = useState('active')
  const [attributes, setAttributes] = useState<Record<string, number>>(() => attributesAround('Player', 75))

  const selected = clubs.find((club) => club.id === clubId) ?? null
  const roster = players.filter((player) => player.clubId === selected?.id)
  const chosen = players.find((player) => player.id === playerId) ?? null
  const source = rosters.find((entry) => entry.teamId === replaceId && entry.sheet === clubForm.sheet) ?? rosters.find((entry) => entry.teamId === replaceId)

  async function reload() {
    const [nextClubs, nextPlayers, nextNews] = await Promise.all([
      api().listEditorClubs(),
      api().listEditorPlayers(),
      api().listEditorNews(),
    ])
    setClubs(nextClubs)
    setPlayers(nextPlayers)
    setNews(nextNews)
    return nextClubs
  }

  useEffect(() => {
    void reload().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The editor could not be opened.'))
  }, [])

  useEffect(() => {
    if (focusClubId) setClubId(focusClubId)
  }, [focusClubId])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function fillAttributes(name: string, rating: number) {
    setAttributes(attributesAround(name || 'Player', rating))
  }

  async function run(action: () => Promise<void>) {
    setError(null)
    setMessage(null)
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The editor did not save that change.')
    }
  }

  const activeClubs = useMemo(() => clubs.filter((club) => club.status === 'active'), [clubs])
  const archived = useMemo(() => clubs.filter((club) => club.status === 'archived'), [clubs])

  return (
    <div className="stage">
      <div className="screen-pad editor-screen">
        <div className="crumb">CAREER EDITOR</div>
        <div className="grid-2">
          <section className="panel">
            <h2>Clubs</h2>
            <p className="money-note">
              {rosters.length} source clubs stay read-only. Creating a club does not remove another club.
            </p>
            {activeClubs.length === 0 ? <p>No custom club is saved yet.</p> : null}
            {activeClubs.map((club) => (
              <button key={club.id} type="button" className="option" aria-pressed={club.id === clubId} onClick={() => setClubId(club.id)}>
                {club.name}
                <small>
                  {club.abbreviation} · {club.league} · {club.region} · {club.sheet}
                </small>
              </button>
            ))}
            {archived.length > 0 ? <h3>Archived identities</h3> : null}
            {archived.map((club) => (
              <div className="roster-person" key={club.id}>
                <span>{club.name}</span>
                <span>Archived</span>
              </div>
            ))}
            <h3>Create a club</h3>
            <form
              className="editor-form"
              onSubmit={(event) => {
                event.preventDefault()
                void run(async () => {
                  const club = await api().createEditorClub(clubForm)
                  await reload()
                  setClubId(club.id)
                  setMessage(`${club.name} was added. The source snapshots were not changed.`)
                  onChanged()
                })
              }}
            >
              <ClubFields form={clubForm} onChange={setClubForm} />
              <button className="primary" type="submit">
                Create club
              </button>
            </form>
            <h3>Replace a snapshot club</h3>
            <form
              className="editor-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (!source) return
                void run(async () => {
                  const club = await api().replaceEditorClub(
                    {
                      name: source.team,
                      abbreviation: source.team.slice(0, 3).toUpperCase(),
                      region: source.region,
                      league: source.league,
                      sheet: source.sheet,
                      teamId: source.teamId,
                    },
                    clubForm,
                    confirmed,
                  )
                  await reload()
                  setClubId(club.id)
                  setConfirmed(false)
                  setMessage(`${source.team} was archived. ${club.name} is the active club.`)
                })
              }}
            >
              <label>
                Snapshot club
                <select value={replaceId} onChange={(event) => setReplaceId(event.target.value)}>
                  {rosters.map((entry) => (
                    <option key={`${entry.sheet}:${entry.teamId}`} value={entry.teamId}>
                      {entry.sheet} · {entry.team}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                Archive the current identity and replace it
              </label>
              <button className="primary" type="submit" disabled={!confirmed || !clubForm.name.trim()}>
                Replace club
              </button>
            </form>
            {careers[0] ? (
              <p className="money-note">
                Latest save: {careers[0].name}. Renaming a save does not change its roster.
              </p>
            ) : null}
          </section>
          <section className="panel">
            {selected ? (
              <>
                <h2>{selected.name}</h2>
                <p>
                  {selected.abbreviation} · {selected.league} · {selected.region}
                </p>
                <p>Starting funds {formatMoney(selected.cashCents)}</p>
                <p className="money-note">Estimated team worth {formatMoney(selected.worthCents)}. Worth is not cash in the bank.</p>
                <h3>Roster</h3>
                {roster.length === 0 ? <p>No player is on this roster yet.</p> : null}
                {roster.map((player) => (
                  <button key={player.id} type="button" className="option player-option" onClick={() => openPlayer(player)}>
                    <Portrait name={player.displayName} src={player.portraitDataUrl} size={72} />
                    <span>
                      <strong>{player.displayName}</strong>
                      <small>
                        Rating {player.ovr} · Potential {player.potential} · {PLAYSTYLE_LABEL[player.playstyle as PlayStyle] ?? player.playstyle} ·{' '}
                        {player.country}
                      </small>
                    </span>
                  </button>
                ))}
                <h3>{chosen ? `Edit ${chosen.displayName}` : 'Create a player'}</h3>
                <form
                  className="editor-form"
                  onSubmit={(event: FormEvent) => {
                    event.preventDefault()
                    void run(async () => {
                      const input = {
                        displayName: playerName,
                        country,
                        ovr,
                        potential,
                        playstyle,
                        availability,
                        attributes,
                      }
                      const saved = chosen
                        ? await api().updateEditorPlayer(chosen.id, input)
                        : await api().createEditorPlayer({ ...input, clubId: availability === 'active' || availability === 'returning' ? selected.id : null })
                      await reload()
                      setPlayerId(saved.id)
                      setMessage(`${saved.displayName} saved at rating ${saved.ovr}. This is an RL center rating, not an official Rocket League rating.`)
                    })
                  }}
                >
                  <label>
                    Name
                    <input value={playerName} onChange={(event) => {
                      setPlayerName(event.target.value)
                      if (!chosen) fillAttributes(event.target.value, ovr)
                    }} />
                  </label>
                  <label>
                    Nationality
                    <input value={country} onChange={(event) => setCountry(event.target.value)} />
                  </label>
                  <label>
                    Rating
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ovr}
                      onChange={(event) => {
                        const next = Number(event.target.value)
                        setOvr(next)
                        if (potential < next) setPotential(next)
                        if (!chosen) fillAttributes(playerName, next)
                      }}
                    />
                  </label>
                  <label>
                    Potential
                    <input type="number" min={ovr} max={100} value={potential} onChange={(event) => setPotential(Number(event.target.value))} />
                  </label>
                  <label>
                    Playstyle
                    <select value={playstyle} onChange={(event) => setPlaystyle(event.target.value as PlayStyle)}>
                      {PLAYSTYLES.map((style) => (
                        <option key={style} value={style}>
                          {PLAYSTYLE_LABEL[style]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select value={availability} onChange={(event) => setAvailability(event.target.value)}>
                      <option value="active">Active</option>
                      <option value="free_agent">Free agent</option>
                      <option value="retired">Retired</option>
                      <option value="returning">Returning</option>
                    </select>
                  </label>
                  <div className="attribute-grid">
                    {ATTRIBUTE_KEYS.map((key) => (
                      <label key={key}>
                        {ATTRIBUTE_LABEL[key]}
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={attributes[key] ?? 0}
                          onChange={(event) => setAttributes((current) => ({ ...current, [key]: Number(event.target.value) }))}
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    Picture
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (!file || !chosen) return
                        const reader = new FileReader()
                        reader.onload = () => {
                          void run(async () => {
                            const saved = await api().setEditorPortrait(chosen.id, String(reader.result))
                            setPlayers((current) => current.map((player) => (player.id === saved.id ? saved : player)))
                            setMessage('Picture saved for this player.')
                          })
                        }
                        reader.readAsDataURL(file)
                      }}
                    />
                  </label>
                  <button className="primary" type="submit">
                    {chosen ? 'Save player' : 'Add player to this club'}
                  </button>
                </form>
                {chosen && chosen.clubId !== selected.id && chosen.availability !== 'retired' ? (
                  <button type="button" onClick={() => void run(async () => {
                    await api().assignEditorPlayer(chosen.id, selected.id)
                    await reload()
                    setMessage(`${chosen.displayName} is now only on ${selected.name}.`)
                  })}>
                    Move {chosen.displayName} to {selected.name}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="primary"
                  onClick={() => void run(() => onStartCareer(selected.id))}
                >
                  Start a career with this club
                </button>
              </>
            ) : (
              <p>Select or create a club to edit its roster.</p>
            )}
            <h3>Simulated news</h3>
            {news.length === 0 ? <p>No editor stories yet.</p> : null}
            {news.slice(0, 4).map((item) => (
              <article key={item.id} className="roster-person">
                <span>{item.headline}</span>
                <span>Simulated</span>
              </article>
            ))}
            {message ? <p className="banner">{message}</p> : null}
            {error ? <p className="error">{error}</p> : null}
          </section>
        </div>
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back
      </div>
    </div>
  )

  function openPlayer(player: EditorPlayer) {
    setPlayerId(player.id)
    setPlayerName(player.displayName)
    setCountry(player.country ?? '')
    setOvr(player.ovr)
    setPotential(player.potential)
    setPlaystyle((player.playstyle in PLAYSTYLE_LABEL ? player.playstyle : 'balanced') as PlayStyle)
    setAvailability(player.availability)
    setAttributes(player.attributes)
  }
}

function ClubFields({ form, onChange }: { form: EditorClubInput; onChange: (next: EditorClubInput) => void }) {
  return (
    <>
      <label>
        Name
        <input value={form.name} onChange={(event) => onChange({ ...form, name: event.target.value })} />
      </label>
      <label>
        Abbreviation
        <input value={form.abbreviation} maxLength={4} onChange={(event) => onChange({ ...form, abbreviation: event.target.value.toUpperCase() })} />
      </label>
      <label>
        Region
        <input value={form.region} onChange={(event) => onChange({ ...form, region: event.target.value })} />
      </label>
      <label>
        League
        <select value={form.league} onChange={(event) => onChange({ ...form, league: event.target.value })}>
          <option value="RLCS">RLCS</option>
          <option value="CRL">CRL</option>
        </select>
      </label>
      <label>
        Season snapshot
        <select value={form.sheet} onChange={(event) => onChange({ ...form, sheet: event.target.value })}>
          {SHEETS.map((sheet) => (
            <option key={sheet} value={sheet}>
              {sheet}
            </option>
          ))}
        </select>
      </label>
      <label>
        Starting funds, dollars
        <input
          type="number"
          min={0}
          value={Math.round(form.cashCents / 100)}
          onChange={(event) => onChange({ ...form, cashCents: Number(event.target.value) * 100 })}
        />
      </label>
      <label>
        Estimated worth, dollars
        <input
          type="number"
          min={0}
          value={Math.round(form.worthCents / 100)}
          onChange={(event) => onChange({ ...form, worthCents: Number(event.target.value) * 100 })}
        />
      </label>
    </>
  )
}
