import { useEffect, useMemo, useState } from 'react'
import {
  ATTRIBUTE_KEYS,
  ATTRIBUTE_LABEL,
  PLAYSTYLE_LABEL,
  RATING_PROVENANCE_LABEL,
  DEVELOPMENT_SPEEDS,
  TACTIC_LABEL,
  TACTICS,
  canEditLineup,
  canEditPersonRating,
  canOfferContract,
  canSetTactic,
  canUploadPortrait,
  formatMoney,
  isPlayerRole,
  PERSONALITY_KEYS,
  PERSONALITY_LABEL,
  SIMULATION_TRAIT_LABEL,
  moraleAdjustedChemistry,
  pairChemistry,
  teamChemistry,
  type AttributeKey,
  type PlayStyle,
} from '@rl-center/domain'
import type { Career, CarPreset, ContractRecord, ContractTerms, Fixture, MarketPlayer, Person, PersonHistoryRecord } from '../api'
import { api } from '../api'
import { crlMarkUrl, rlcsMarkUrl } from '../branding'

const GROUPS: Array<{ title: string; keys: AttributeKey[] }> = [
  { title: 'Shooting', keys: ['shooting_accuracy', 'shot_power'] },
  { title: 'Aerial', keys: ['aerial_control', 'aerial_accuracy'] },
  { title: 'Ground', keys: ['ground_control', 'dribbling', 'flicks', 'first_touch'] },
  { title: 'Team play', keys: ['passing', 'vision', 'positioning', 'rotations'] },
  { title: 'Defense', keys: ['challenge_timing', 'fifty_fifties', 'defense', 'saves', 'backboard_defense'] },
  { title: 'Boost and speed', keys: ['boost_efficiency', 'boost_pathing', 'recoveries', 'speed'] },
  { title: 'Mental', keys: ['consistency', 'decision_making', 'clutch'] },
]

type SortKey = 'name' | 'ovr' | 'potential'

export function Portrait({ name, src, size }: { name: string; src: string | null; size: number }) {
  const initials = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'RL'
  return (
    <span className="portrait" style={{ width: size, height: size }} data-portrait={src ? 'photo' : 'fallback'}>
      {src ? <img src={src} alt="" /> : <span aria-hidden="true">{initials}</span>}
    </span>
  )
}

function MarketPanel({ career, onChanged }: { career: Career; onChanged: () => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MarketPlayer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const selected = results.find((player) => player.id === selectedId) ?? results[0] ?? null
  const allowed = canOfferContract(career.role)

  async function search(needle = query) {
    const found = await api().searchMarket(career.id, { query: needle })
    setResults(found)
    setSelectedId((current) => found.find((player) => player.id === current)?.id ?? found[0]?.id ?? null)
  }

  useEffect(() => {
    void search('').catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The market could not be opened.'))
  }, [career.id])

  return (
    <div>
      <div className="filter-row">
        <input className="search" value={query} aria-label="Search the transfer market" placeholder="Search name or nationality" onChange={(event) => setQuery(event.target.value)} />
        <button type="button" onClick={() => void search().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The search failed.'))}>
          Search
        </button>
      </div>
      {results.length === 0 ? <p>No available player matches. Retired players and players already registered stay out of this list.</p> : null}
      {results.map((player) => (
        <button key={player.id} type="button" className="option" data-testid={`market-${player.displayName.toLowerCase()}`} aria-pressed={player.id === selected?.id} onClick={() => setSelectedId(player.id)}>
          {player.displayName}
          <small>
            OVR {player.ovr} · Potential {player.potential} · {player.clubName ?? 'Free agent'} · Ask {formatMoney(player.askCents)}
          </small>
        </button>
      ))}
      {selected ? (
        <article>
          <h3>{selected.displayName}</h3>
          <p>
            {selected.country ?? 'Nationality not recorded'} · {PLAYSTYLE_LABEL[selected.playstyle as PlayStyle] ?? selected.playstyle}
          </p>
          <p>
            Rating {selected.ovr} · Potential {selected.potential}
          </p>
          <p className="money-note">
            {selected.clubName ? `Registered to ${selected.clubName}. Minimum fee ${formatMoney(selected.minimumFeeCents)}.` : 'Free agent. No transfer fee is required.'} An RL center rating, not an official Rocket League rating.
          </p>
          {allowed ? (
            <button
              type="button"
              className="primary"
              data-testid="send-offer"
              onClick={() => {
                setError(null)
                void api()
                  .signTransfer(career.id, selected.id, {
                    months: 6,
                    monthlySalaryCents: selected.askCents,
                    signingBonusCents: 2_500_000,
                    transferFeeCents: selected.minimumFeeCents,
                    performanceBonusCents: 0,
                    championshipBonusCents: 0,
                  })
                  .then((result) => {
                    setNote(result.note)
                    onChanged()
                    return search()
                  })
                  .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The offer was not saved.'))
              }}
            >
              Send offer at {formatMoney(selected.askCents)}
            </button>
          ) : (
            <p className="money-note">This role can scout and cannot sign a player or spend club cash.</p>
          )}
        </article>
      ) : null}
      {note ? <p className="banner">{note}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

function styleOf(person: Person): PlayStyle {
  return person.playstyle in PLAYSTYLE_LABEL ? (person.playstyle as PlayStyle) : 'balanced'
}

function testId(name: string): string {
  return `player-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`
}

function traitValue(person: Person, key: (typeof PERSONALITY_KEYS)[number]): number {
  if (key === 'ambition') return person.ambition ?? 50
  if (key === 'loyalty') return person.loyalty ?? 50
  if (key === 'professionalism') return person.professionalism ?? 50
  if (key === 'confidence') return person.confidence ?? 50
  if (key === 'adaptability') return person.adaptability ?? 50
  return person.traitConsistency ?? 50
}

function CarPresetPanel({ career, person }: { career: Career; person: Person }) {
  const editable = person.kind === 'created' || person.ratingProvenance === 'user_selected'
  const [preset, setPreset] = useState<CarPreset | null>(null)
  const [body, setBody] = useState('')
  const [paint, setPaint] = useState('')
  const [wheels, setWheels] = useState('')
  const [boost, setBoost] = useState('')
  const [trail, setTrail] = useState('')
  const [goalExplosion, setGoalExplosion] = useState('')
  const [decal, setDecal] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void api()
      .getCarPreset(career.id, person.id)
      .then((saved) => {
        setPreset(saved)
        setBody(saved.body)
        setPaint(saved.paint)
        setWheels(saved.wheels)
        setBoost(saved.boost)
        setTrail(saved.trail)
        setGoalExplosion(saved.goalExplosion)
        setDecal(saved.decal)
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The preset could not be read.'))
  }, [career.id, person.id])
  async function save() {
    setError(null)
    try {
      const saved = await api().setCarPreset(career.id, person.id, { body, paint, wheels, boost, trail, goalExplosion, decal })
      setPreset(saved)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The preset was not saved.')
    }
  }
  return (
    <div>
      <h3>Car preset</h3>
      <p className="money-note">Team decals are not forced.</p>
      {preset?.provenance === 'unknown' ? <p>No verified preset is on file for this player. This save will not invent one.</p> : null}
      {preset?.provenance === 'user_selected' ? (
        <p>
          Saved preset: {preset.body}, {preset.paint}, {preset.decal || 'no decal'}, {preset.wheels}, {preset.boost}, {preset.trail}, {preset.goalExplosion}.
        </p>
      ) : null}
      {editable ? (
        <div className="rating-row">
          <input aria-label="Car body" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Body" />
          <input aria-label="Car paint" value={paint} onChange={(event) => setPaint(event.target.value)} placeholder="Paint" />
          <input aria-label="Wheels" value={wheels} onChange={(event) => setWheels(event.target.value)} placeholder="Wheels" />
          <input aria-label="Boost" value={boost} onChange={(event) => setBoost(event.target.value)} placeholder="Boost" />
          <input aria-label="Trail" value={trail} onChange={(event) => setTrail(event.target.value)} placeholder="Trail" />
          <input aria-label="Decal" value={decal} onChange={(event) => setDecal(event.target.value)} placeholder="Decal" />
          <input aria-label="Goal explosion" value={goalExplosion} onChange={(event) => setGoalExplosion(event.target.value)} placeholder="Goal explosion" />
          <button type="button" onClick={() => void save()}>
            Save preset
          </button>
        </div>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

function provenance(person: Person): string {
  if (person.ratingProvenance === 'user_selected') return 'Chosen at career start. Not an official Rocket League rating.'
  if (person.ratingProvenance === 'user_edited') return 'Edited in RL center. Not an official Rocket League rating.'
  return RATING_PROVENANCE_LABEL
}

export function SquadApp({
  career,
  people,
  fixture,
  onOpen,
  onChanged,
}: {
  career: Career
  people: Person[]
  fixture: Fixture | null
  onOpen: (personId: string) => void
  onChanged: () => void
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('ovr')
  const [error, setError] = useState<string | null>(null)
  const [scouting, setScouting] = useState(false)
  const [tactic, setTactic] = useState(career.tactic ?? 'balanced')
  const [speed, setSpeed] = useState(career.developmentSpeed ?? 'normal')
  const starters = [0, 1, 2].map((slot) => people.find((person) => person.starterSlot === slot) ?? null)
  const chemistry = moraleAdjustedChemistry(
    teamChemistry(starters.flatMap((person) => (person ? [styleOf(person)] : []))),
    starters.flatMap((person) => (person ? [person.morale ?? 70] : [])),
  )
  const bench = people.filter((person) => person.starterSlot === null)
  const roster = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return people
      .filter((person) => person.displayName.toLowerCase().includes(needle))
      .sort((left, right) => {
        if (sort === 'name') return left.displayName.localeCompare(right.displayName)
        if (sort === 'potential') return right.potential - left.potential || left.displayName.localeCompare(right.displayName)
        return right.ovr - left.ovr || left.displayName.localeCompare(right.displayName)
      })
  }, [people, query, sort])
  const canEdit = canEditLineup(career.role)
  const mark = career.league === 'CRL' ? crlMarkUrl : rlcsMarkUrl

  async function assign(person: Person, slot: 0 | 1 | 2) {
    setError(null)
    try {
      await api().setStarter(career.id, person.id, slot)
      onChanged()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The lineup was not changed.')
    }
  }

  return (
    <div className="squad-layout">
      <section>
        <div className="squad-head">
          <div>
            <h2>Starting three</h2>
            <p>Team chemistry {chemistry ?? '—'} · {canEdit ? 'Lineup edits are saved for this role.' : 'This role can view the lineup.'}</p>
            <p className="money-note">A simulated 3v3 match stays blocked until three starters are assigned. The game does not invent players.</p>
          </div>
          <img className="mark" src={mark} alt="" />
        </div>
        {canSetTactic(career.role) ? (
          <div className="slot-row">
            <label>
              Tactic
              <select
                aria-label="Tactic"
                value={tactic}
                onChange={(event) => {
                  const next = event.target.value
                  setTactic(next)
                  void api().setTactic(career.id, next).then(() => onChanged()).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'The tactic was not saved.'))
                }}
              >
                {TACTICS.map((item) => (
                  <option key={item} value={item}>
                    {TACTIC_LABEL[item]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Development
              <select
                aria-label="Development speed"
                value={speed}
                onChange={(event) => {
                  const next = event.target.value
                  setSpeed(next)
                  void api().setDevelopmentSpeed(career.id, next).then(() => onChanged()).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Development speed was not saved.'))
                }}
              >
                {DEVELOPMENT_SPEEDS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void api().runTraining(career.id).then(() => onChanged()).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Training did not run.'))}>
              Run training
            </button>
          </div>
        ) : (
          <p className="money-note">This role cannot set tactics or spend club cash.</p>
        )}
        <div className="arena" aria-label="3v3 tactical board">
          <svg className="arena-lines" viewBox="0 0 640 420" aria-hidden="true">
            <rect x="24" y="18" width="592" height="384" rx="18" />
            <path d="M210 18 H430 V78 H210 Z" />
            <circle cx="320" cy="230" r="54" />
            <path d="M250 402 H390" />
          </svg>
          <div className="starter-row">
            {starters.map((person, slot) =>
              person ? (
                <button key={person.id} type="button" className="lineup-card" onClick={() => onOpen(person.id)}>
                  <Portrait name={person.displayName} src={person.portraitDataUrl} size={56} />
                  <strong>{person.displayName}</strong>
                  <span>OVR {person.ovr}</span>
                  <span>{PLAYSTYLE_LABEL[styleOf(person)]}</span>
                </button>
              ) : (
                <div key={slot} className="lineup-card is-open">
                  <strong>Open</strong>
                  <span>Slot {slot + 1}</span>
                </div>
              ),
            )}
          </div>
        </div>
        <h3>Bench and unassigned</h3>
        {bench.length === 0 ? <p className="money-note">Every saved player is in the starting three.</p> : null}
        <div className="bench-row">
          {bench.map((person) => (
            <article key={person.id} className="bench-card">
              <button type="button" className="text-button" onClick={() => onOpen(person.id)}>
                <Portrait name={person.displayName} src={person.portraitDataUrl} size={48} />
                <span>
                  <strong>{person.displayName}</strong>
                  <small>
                    OVR {person.ovr} · {person.kind === 'created' ? 'Your player, unassigned' : person.kind === 'staff' ? 'Created staff' : 'Bench'}
                  </small>
                </span>
              </button>
              {person.kind === 'staff' ? null : (
                <div className="slot-row">
                  {([0, 1, 2] as const).map((slot) => (
                    <button key={slot} type="button" disabled={!canEdit} onClick={() => void assign(person, slot)}>
                      Start {slot + 1}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
        {error ? <p className="error">{error}</p> : null}
        {fixture ? (
          <p className="money-note">
            Next match {fixture.matchDay} against {fixture.opponentName}.
            {fixture.status === 'simulated' ? ` Simulated ${fixture.yourScore}-${fixture.opponentScore}.` : ' Still scheduled.'}
          </p>
        ) : (
          <p className="money-note">No fixture is saved for this career.</p>
        )}
      </section>
      <section className="panel">
        <div className="squad-head">
          <h2>{scouting ? 'Scouting' : 'Squad list'}</h2>
          <button type="button" data-testid="open-scouting" onClick={() => setScouting((open) => !open)}>
            {scouting ? 'Squad list' : 'Open scouting'}
          </button>
        </div>
        {scouting ? (
          <MarketPanel career={career} onChanged={onChanged} />
        ) : (
          <>
        <h2 className="sr-only">Squad list</h2>
        <div className="filter-row">
          <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this saved roster" aria-label="Search this saved roster" />
          <select aria-label="Sort squad" value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
            <option value="ovr">RL center OVR</option>
            <option value="potential">Potential</option>
            <option value="name">Name</option>
          </select>
        </div>
        {people.length === 0 ? <p>This snapshot has no confirmed players. None were copied into the save.</p> : null}
        {roster.map((person) => (
          <button key={person.id} type="button" className="roster-person roster-hit" data-testid={testId(person.displayName)} onClick={() => onOpen(person.id)}>
            <span className="roster-id">
              <Portrait name={person.displayName} src={person.portraitDataUrl} size={44} />
              <span>
                <strong>{person.displayName}</strong>
                <small>
                  {PLAYSTYLE_LABEL[styleOf(person)]} · {person.country ?? 'Nationality not in the source snapshot'}
                </small>
              </span>
            </span>
            <span>OVR {person.ovr}</span>
          </button>
        ))}
        <p className="money-note">{RATING_PROVENANCE_LABEL}. Your created player is stored as a separate person and does not replace an imported name.</p>
          </>
        )}
      </section>
    </div>
  )
}

export function PlayerProfile({
  career,
  person,
  people,
  onClose,
  onChanged,
}: {
  career: Career
  person: Person
  people: Person[]
  onClose: () => void
  onChanged: (person: Person) => void
}) {
  const [tab, setTab] = useState<'overview' | 'attributes' | 'stats' | 'chemistry' | 'contract'>('overview')
  const [contracts, setContracts] = useState<ContractRecord[]>([])
  const [salary, setSalary] = useState('20000')
  const [months, setMonths] = useState('6')
  const [bonus, setBonus] = useState('5000')
  const [fee, setFee] = useState('0')
  const [compareId, setCompareId] = useState('')
  const [ovr, setOvr] = useState(String(person.ovr))
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<PersonHistoryRecord[]>([])
  const style = styleOf(person)
  const others = people.filter((item) => item.id !== person.id)
  const compare = people.find((item) => item.id === compareId) ?? null
  useEffect(() => {
    void api()
      .listContracts(career.id)
      .then((rows) => setContracts(rows.filter((item) => item.personId === person.id)))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Contracts could not be read.'))
    void api()
      .listPersonHistory(career.id, person.id)
      .then(setHistory)
      .catch(() => setHistory([]))
  }, [career.id, person.id, person.ovr])

  const canRate = canEditPersonRating(career.role, person.kind === 'created')
  const canPhoto = canUploadPortrait(career.role, person.kind === 'created')
  const canLineup = canEditLineup(career.role)
  const mark = career.league === 'CRL' ? crlMarkUrl : rlcsMarkUrl

  async function saveOvr() {
    setError(null)
    try {
      const next = await api().setOvr(career.id, person.id, Number(ovr))
      onChanged(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The rating was not saved.')
    }
  }

  async function upload(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const encoded = await file.arrayBuffer()
      const bytes = new Uint8Array(encoded)
      let binary = ''
      bytes.forEach((value) => {
        binary += String.fromCharCode(value)
      })
      const next = await api().setPortrait(career.id, person.id, btoa(binary))
      onChanged(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The photo was not saved.')
    }
  }

  async function assign(slot: 0 | 1 | 2) {
    setError(null)
    try {
      const next = await api().setStarter(career.id, person.id, slot)
      onChanged(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The lineup was not changed.')
    }
  }

  return (
    <section className="profile" aria-label={`${person.displayName} profile`}>
      <div className="profile-hero">
        <Portrait name={person.displayName} src={person.portraitDataUrl} size={168} />
        <div>
          <p className="crumb">SQUAD / {person.displayName}</p>
          <h2>{person.displayName}</h2>
          <p>
            {person.kind === 'created' ? 'Created player' : person.ratingProvenance === 'user_selected' ? 'Career editor' : 'Imported roster'} · {PLAYSTYLE_LABEL[style]} ·{' '}
            {person.starterSlot === null ? 'Unassigned' : `Starter ${person.starterSlot + 1}`}
          </p>
          <div className="rating-hero">
            <div className="ovr-badge">
              <strong>{person.ovr}</strong>
              <span>OVR</span>
            </div>
            <div className="ovr-badge is-potential">
              <strong>{person.potential}</strong>
              <span>POT</span>
            </div>
            <div>
              <p>Morale {person.morale ?? 70}</p>
              <div className="bar"><span style={{ width: `${person.morale ?? 70}%` }} /></div>
              <p>Relationship with management {person.relationshipManagement ?? 60}</p>
              <div className="bar"><span style={{ width: `${person.relationshipManagement ?? 60}%` }} /></div>
            </div>
          </div>
          <div className="trait-pills">
            {PERSONALITY_KEYS.map((key) => (
              <span key={key}>
                {PERSONALITY_LABEL[key]} {traitValue(person, key)}
              </span>
            ))}
          </div>
          <p className="money-note">{SIMULATION_TRAIT_LABEL}</p>
          <p className="money-note">{provenance(person)}</p>
          <p className="money-note">{person.country ?? 'Nationality is not in the source snapshot.'} Age is not in the source snapshot.</p>
        </div>
        <img className="mark" src={mark} alt="" />
      </div>
      <div className="tabs" role="tablist">
        {(
          [
            ['overview', 'Overview'],
            ['attributes', 'Attributes'],
            ['stats', 'Season stats'],
            ['chemistry', 'Chemistry'],
            ['contract', 'Contract and car'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" data-testid={id === 'contract' ? 'contract-tab' : undefined} aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'overview' ? (
        <div className="profile-grid">
          <div>
            <h3>Shooting accuracy</h3>
            <div className="bar"><span style={{ width: `${person.attributes.shooting_accuracy ?? 0}%` }} /></div>
            <p>{person.attributes.shooting_accuracy ?? 0}</p>
            <p>
              Games {person.games} · Goals {person.goals} · Assists {person.assists} · Saves {person.saves} · Shots {person.shots}
            </p>
            {history.length > 0 ? (
              <div>
                <h3>Team history in this save</h3>
                {history.map((item) => (
                  <p key={item.id}>
                    {item.recordedOn} · {item.detail}
                  </p>
                ))}
              </div>
            ) : (
              <p className="money-note">No club move is saved for this player inside the career.</p>
            )}
            <p className="money-note">
              {person.kind === 'created'
                ? `${person.displayName} was created for this career and was not written over an imported roster slot.`
                : person.ratingProvenance === 'user_selected'
                  ? `${person.displayName} was created in the Career Editor and copied into this save. The source snapshot was not changed.`
                  : `${person.displayName} was copied from the ${career.sheet} snapshot for ${career.teamName}.`}
            </p>
          </div>
          <div>
            <label htmlFor="compare">Compare</label>
            <select id="compare" value={compareId} onChange={(event) => setCompareId(event.target.value)}>
              <option value="">Choose a teammate</option>
              {others.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName}
                </option>
              ))}
            </select>
            {compare ? (
              <p>
                {person.displayName} {person.ovr} · {compare.displayName} {compare.ovr} · pair chemistry {pairChemistry(style, styleOf(compare))}
              </p>
            ) : (
              <p className="money-note">Comparison uses the two saved RL center ratings.</p>
            )}
            <div className="slot-row">
              {([0, 1, 2] as const).map((slot) => (
                <button key={slot} type="button" disabled={!canLineup} onClick={() => void assign(slot)}>
                  Add to lineup {slot + 1}
                </button>
              ))}
            </div>
            {canRate ? (
              <div className="rating-row">
                <input aria-label="RL center OVR" value={ovr} onChange={(event) => setOvr(event.target.value)} />
                <button type="button" onClick={() => void saveOvr()}>
                  Save rating
                </button>
              </div>
            ) : (
              <p className="money-note">This role cannot edit that rating.</p>
            )}
            {canPhoto ? (
              <label className="upload">
                Upload portrait
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => void upload(event.target.files?.[0])}
                />
              </label>
            ) : (
              <p className="money-note">A Road to Champion career can upload a photo only for the created player.</p>
            )}
            {person.portraitStatus === 'missing' ? <p className="money-note">No permitted portrait file is on disk. The initials stand in for a photo.</p> : <p className="money-note">Portrait uploaded for this save.</p>}
            <CarPresetPanel career={career} person={person} />
          </div>
        </div>
      ) : null}
      {tab === 'attributes' ? (
        <div className="attr-groups">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              {group.keys.map((key) => (
                <div key={key} className="attr-row">
                  <span>{ATTRIBUTE_LABEL[key]}</span>
                  <div className="bar"><span style={{ width: `${person.attributes[key] ?? 0}%` }} /></div>
                  <strong>{person.attributes[key] ?? 0}</strong>
                </div>
              ))}
            </section>
          ))}
          <p className="money-note">{ATTRIBUTE_KEYS.length} attributes. {provenance(person)}</p>
        </div>
      ) : null}
      {tab === 'stats' ? (
        <div>
          <h3>This career</h3>
          <p>Games {person.games}</p>
          <p>Wins {person.wins}</p>
          <p>Losses {Math.max(0, person.games - person.wins)}</p>
          <p>Goals {person.goals}</p>
          <p>Assists {person.assists}</p>
          <p>Saves {person.saves}</p>
          <p className="money-note">These counts come from RL center simulations in this save. No official season statistics were imported.</p>
          <h3>History</h3>
          <p>
            {person.kind === 'created'
              ? 'Created when this career started. No earlier club history is stored.'
              : `Listed on ${career.teamName} in the ${career.sheet} snapshot. Earlier clubs were not imported.`}
          </p>
          <h3>Trophies</h3>
          <p>No sourced trophies are stored for this player.</p>
        </div>
      ) : null}
      {tab === 'chemistry' ? (
        <div>
          {others.map((item) => (
            <div className="roster-person" key={item.id}>
              <span>
                {person.displayName} + {item.displayName}
              </span>
              <span>{pairChemistry(style, styleOf(item))}</span>
            </div>
          ))}
          <p className="money-note">Same playstyle scores 74. A complementary pair scores 86. Every other pair scores 61.</p>
        </div>
      ) : null}
      {tab === 'contract' ? (
        <ContractPanel
          career={career}
          person={person}
          contracts={contracts}
          salary={salary}
          months={months}
          bonus={bonus}
          fee={fee}
          onSalary={setSalary}
          onMonths={setMonths}
          onBonus={setBonus}
          onFee={setFee}
          onError={setError}
          onRefresh={async () => {
            const rows = await api().listContracts(career.id)
            setContracts(rows.filter((item) => item.personId === person.id))
            onChanged(person)
          }}
        />
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      <button type="button" className="ghost" onClick={onClose}>
        Back to squad
      </button>
    </section>
  )
}

function dollarsToCents(value: string): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error('Enter a whole dollar amount.')
  return parsed * 100
}

function ContractPanel({
  career,
  person,
  contracts,
  salary,
  months,
  bonus,
  fee,
  onSalary,
  onMonths,
  onBonus,
  onFee,
  onError,
  onRefresh,
}: {
  career: Career
  person: Person
  contracts: ContractRecord[]
  salary: string
  months: string
  bonus: string
  fee: string
  onSalary: (value: string) => void
  onMonths: (value: string) => void
  onBonus: (value: string) => void
  onFee: (value: string) => void
  onError: (value: string | null) => void
  onRefresh: () => Promise<void>
}) {
  const active = contracts.find((item) => item.status === 'active')
  const open = contracts.find((item) => item.status === 'offered')
  const history = contracts.filter((item) => item.status !== 'active' && item.status !== 'offered')
  const canOffer = canOfferContract(career.role)
  const ownOffer = Boolean(open && person.kind === 'created' && isPlayerRole(career.role))

  function terms(): ContractTerms {
    return {
      months: Number(months),
      monthlySalaryCents: dollarsToCents(salary),
      signingBonusCents: dollarsToCents(bonus),
      transferFeeCents: dollarsToCents(fee),
      performanceBonusCents: 0,
      championshipBonusCents: 0,
    }
  }

  async function run(action: () => Promise<unknown>) {
    onError(null)
    try {
      await action()
      await onRefresh()
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : 'The contract was not saved.')
    }
  }

  return (
    <div>
      <h3>Contract</h3>
      {active ? (
        <div>
          <p>
            Active contract · {active.months} months · monthly salary {formatMoney(active.monthlySalaryCents)}
          </p>
          <p>
            {active.startOn} to {active.endOn} · signing bonus {formatMoney(active.signingBonusCents)} · transfer fee {formatMoney(active.transferFeeCents)}
          </p>
          <p className="money-note">
            Performance bonus {formatMoney(active.performanceBonusCents)} and championship bonus {formatMoney(active.championshipBonusCents)} stay unpaid until they are earned.
          </p>
          {canOffer ? (
            <div className="slot-row">
              <button type="button" onClick={() => void run(() => api().releaseContract(career.id, active.id))}>
                Release
              </button>
              <button type="button" onClick={() => void run(() => api().renewContract(career.id, active.id, terms()))}>
                Renew with the form amounts
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {open ? (
        <div>
          <p>
            {open.negotiationStatus} · monthly {formatMoney(open.monthlySalaryCents)}
            {open.counterMonthlyCents ? ` · counter ${formatMoney(open.counterMonthlyCents)}` : ''}
          </p>
          <p className="money-note">Nothing is paid until the offer is accepted and the due date arrives.</p>
          {ownOffer ? (
            <div className="slot-row">
              <button type="button" onClick={() => void run(() => api().respondToContract(career.id, open.id, 'accept'))}>
                Accept
              </button>
              <button type="button" onClick={() => void run(() => api().respondToContract(career.id, open.id, 'reject'))}>
                Reject
              </button>
              <button type="button" onClick={() => void run(() => api().respondToContract(career.id, open.id, 'counter', dollarsToCents(salary)))}>
                Counter at the form salary
              </button>
            </div>
          ) : null}
          {canOffer && open.negotiationStatus === 'countered' ? (
            <button type="button" onClick={() => void run(() => api().respondToContract(career.id, open.id, 'accept'))}>
              Accept counter
            </button>
          ) : null}
        </div>
      ) : null}
      {!active && !open && canOffer ? (
        <div className="filter-row">
          <label>
            Months
            <input aria-label="Contract months" value={months} onChange={(event) => onMonths(event.target.value)} />
          </label>
          <label>
            Monthly salary USD
            <input aria-label="Monthly salary" value={salary} onChange={(event) => onSalary(event.target.value)} />
          </label>
          <label>
            Signing bonus USD
            <input aria-label="Signing bonus" value={bonus} onChange={(event) => onBonus(event.target.value)} />
          </label>
          <label>
            Transfer fee USD
            <input aria-label="Transfer fee" value={fee} onChange={(event) => onFee(event.target.value)} />
          </label>
          <button type="button" data-testid="offer-contract" onClick={() => void run(() => api().offerContract(career.id, person.id, terms()))}>
            Offer contract
          </button>
        </div>
      ) : null}
      {!active && !open && person.kind === 'created' && isPlayerRole(career.role) ? (
        <button type="button" onClick={() => void run(() => api().requestOwnContract(career.id))}>
          Request a personal contract
        </button>
      ) : null}
      {!active && !open && !canOffer && person.kind !== 'created' ? (
        <p className="money-note">This role can review a personal offer and cannot sign club contracts.</p>
      ) : null}
      {history.length > 0 ? <h3>History</h3> : null}
      {history.map((item) => (
        <div className="roster-person" key={item.id}>
          <span>
            {item.createdOn} · {item.status}
          </span>
          <span>{formatMoney(item.monthlySalaryCents)} / month</span>
        </div>
      ))}
      <button type="button" disabled title="No Rocket League replay is linked.">
        View replay
      </button>
    </div>
  )
}
