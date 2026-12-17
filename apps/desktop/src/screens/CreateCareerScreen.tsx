import { useEffect, useMemo, useState } from 'react'
import {
  COUNTRIES,
  DEFAULT_STARTING_RATING,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  SERIES_LABEL,
  SERIES_LENGTHS,
  STARTING_TEAM_CASH_CENTS,
  STARTING_TRANSFER_BUDGET_CENTS,
  estimateOvr,
  formatMoney,
  isPlayerRole,
  type CareerRole,
  type Difficulty,
  type SeriesLength,
} from '@rl-center/domain'
import type { Career, RosterEntry } from '../api'
import { api } from '../api'
import { crlMarkUrl, rlcsMarkUrl } from '../branding'

const SHEETS = ['2027 RLCS Kickoff', '2026 RLCS Worlds', '2026 CRL', '2027 CRL Pending'] as const

export function CreateCareerScreen({
  rosters,
  onBack,
  onCreated,
}: {
  rosters: RosterEntry[]
  onBack: () => void
  onCreated: (career: Career) => void
}) {
  const [step, setStep] = useState<'path' | 'role' | 'team' | 'details'>('path')
  const [pathIndex, setPathIndex] = useState(0)
  const [roleIndex, setRoleIndex] = useState(0)
  const [role, setRole] = useState<CareerRole>('road_to_champion')
  const [sheet, setSheet] = useState<(typeof SHEETS)[number]>('2027 RLCS Kickoff')
  const [region, setRegion] = useState('All')
  const [teamIndex, setTeamIndex] = useState(0)
  const [characterName, setCharacterName] = useState('You')
  const [country, setCountry] = useState('')
  const [saveName, setSaveName] = useState('')
  const [seriesLength, setSeriesLength] = useState<SeriesLength>('shortened')
  const [difficulty, setDifficulty] = useState<Difficulty>('professional')
  const [rating, setRating] = useState(DEFAULT_STARTING_RATING)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const inSheet = rosters.filter((entry) => entry.sheet === sheet)
  const regions = ['All', ...Array.from(new Set(inSheet.map((entry) => entry.region))).sort()]
  const visible = useMemo(
    () => inSheet.filter((entry) => region === 'All' || entry.region === region),
    [inSheet, region],
  )
  const team = visible[Math.min(teamIndex, Math.max(visible.length - 1, 0))]

  const eligible = Boolean(team && team.players.length>=3 && inSheet.some(entry=>entry.region===team.region && entry.teamId!==team.teamId && entry.players.length>=3))
  useEffect(() => {
    if (team) setSaveName(team.team)
  }, [team?.teamId,sheet])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      const typing = target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA'
      if (event.key === 'Escape') {
        event.preventDefault()
        if (step === 'details') setStep('team')
        else if (step === 'team') setStep(role === 'road_to_champion' ? 'path' : 'role')
        else if (step === 'role') setStep('path')
        else onBack()
        return
      }
      if (typing || (target.tagName === 'BUTTON' && event.key === 'Enter')) return
      if (step === 'path' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        setPathIndex((index) => (index === 0 ? 1 : 0))
      }
      if (step === 'role' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        setRoleIndex((index) => (index + (event.key === 'ArrowRight' ? 1 : 2)) % 3)
      }
      if (step === 'team' && (event.key === 'ArrowRight' || event.key === 'ArrowLeft') && visible.length > 0) {
        setTeamIndex((index) => (index + (event.key === 'ArrowRight' ? 1 : visible.length - 1)) % visible.length)
      }
      if (event.key === 'Enter' && step !== 'details') {
        event.preventDefault()
        if (step === 'path') choosePath(pathIndex === 0 ? 'management' : 'player')
        if (step === 'role') chooseManagement((['general_manager', 'head_coach', 'gm_player'] as const)[roleIndex])
        if (step === 'team' && eligible) setStep('details')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function choosePath(next: 'management' | 'player') {
    if (next === 'player') {
      setRole('road_to_champion')
      setStep('team')
      return
    }
    setStep('role')
  }

  function chooseManagement(next: CareerRole) {
    setRole(next)
    setStep('team')
  }

  function underdog() {
    setSheet('2027 RLCS Kickoff')
    setRegion('NA')
    setRole('road_to_champion')
    setCountry('United States')
    setRating(68)
    setSeriesLength('quick')
    setDifficulty('ultimate')
    setTeamIndex(0)
    setStep('team')
  }

  async function startCareer() {
    if (!team || !eligible || saving) return
    setSaving(true)
    setError(null)
    try {
      const career = await api().createCareer({
        name: saveName || team.team,
        role,
        characterName,
        country,
        sheet,
        teamId: team.teamId,
        seriesLength,
        difficulty,
        startingRating: isPlayerRole(role) ? rating : null,
      })
      onCreated(career)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The career could not be saved.')
      setSaving(false)
    }
  }

  return (
    <div className="stage">
      <div className="screen-pad">
        <div className="crumb">CREATE A NEW CAREER</div>
        {error ? <p className="error">{error}</p> : null}
        {step === 'path' ? (
          <>
          <button type="button" className="tour-cta" onClick={underdog}>
            <span><small>ROAD TO CHAMPION  /  PRESET</small><strong>Underdog run</strong></span>
            <span>North America &nbsp; · &nbsp; 68 OVR &nbsp; · &nbsp; Quick &nbsp; · &nbsp; Ultimate</span>
            <b>Choose team →</b>
          </button>
          <div className="choice-row">
            <button
              type="button"
              className={pathIndex === 0 ? 'choice-card alt is-selected' : 'choice-card alt'}
              onClick={() => choosePath('management')}
            >
              <span>
                <h2>Management career</h2>
                <p>Run the club. The CEO stays AI-controlled and is not a role you can take.</p>
                <ul>
                  <li>General manager: roster and budget requests</li>
                  <li>Head coach: lineup and development</li>
                  <li>GM + Player: both, with a separate playing rating</li>
                </ul>
              </span>
              <img src={rlcsMarkUrl} alt="" />
            </button>
            <button
              type="button"
              className={pathIndex === 1 ? 'choice-card is-selected' : 'choice-card'}
              onClick={() => choosePath('player')}
            >
              <span>
                <h2>Road to Champion</h2>
                <p>Create your own player, choose a starting rating, and join a team.</p>
                <ul>
                  <li>You play. You do not move club cash.</li>
                  <li>You can upload your own portrait.</li>
                  <li>Start alongside two teammates. The third stays on the roster.</li>
                </ul>
              </span>
              <img src={crlMarkUrl} alt="" />
            </button>
          </div></>
        ) : null}
        {step === 'role' ? (
          <div className="choice-row three">
            {(
              [
                ['general_manager', 'General Manager', 'Recruit, negotiate, and ask the CEO for budget. A GM does not play matches.'],
                ['head_coach', 'Head Coach', 'Set tactics, training, and development. A coach does not move club cash.'],
                ['gm_player', 'GM + Player', 'Manage the club and play, with a separate starting rating.'],
              ] as const
            ).map(([value, title, copy], index) => (
              <button
                key={value}
                type="button"
                className={roleIndex === index ? 'choice-card is-selected' : 'choice-card'}
                onClick={() => chooseManagement(value)}
              >
                <h2>{title}</h2>
                <p>{copy}</p>
              </button>
            ))}
          </div>
        ) : null}
        {step === 'team' && team ? (
          <>
            <div className="tabs">
              {SHEETS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === sheet}
                  onClick={() => {
                    setSheet(item)
                    setRegion('All')
                    setTeamIndex(0)
                    setSaveName('')
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="tabs">
              {regions.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === region}
                  onClick={() => {
                    setRegion(item)
                    setTeamIndex(0)
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="job">
              <section>
                <div className="team-switch">
                  <button type="button" onClick={() => setTeamIndex((index) => (index + visible.length - 1) % visible.length)} aria-label="Previous team">
                    Prev
                  </button>
                  <span>
                    {teamIndex + 1} / {visible.length}
                  </span>
                  <button type="button" onClick={() => setTeamIndex((index) => (index + 1) % visible.length)} aria-label="Next team">
                    Next
                  </button>
                </div>
                <h3>{team.region}</h3>
                <div className="team-name">{team.team}</div>
                <p>{team.league} · {team.season}</p>
                <img className="mark" src={team.league === 'CRL' ? crlMarkUrl : rlcsMarkUrl} alt="" />
              </section>
              <section>
                <h3>Roster on file</h3>
                {team.players.length === 0 ? (
                  <p>2027 CRL rosters are not confirmed. No players are invented for this school.</p>
                ) : (
                  team.players.map((player) => (
                    <div className="roster-person" key={player}>
                      <span>{player}</span>
                      <span>Estimate {estimateOvr(player)}</span>
                    </div>
                  ))
                )}
                <p className="money-note">Those numbers are RL center estimates, not official Rocket League ratings. Player careers start in the third slot.</p>
              </section>
              <section>
                <h3>Source status</h3>
                <p>{team.rosterStatus}</p>
                <p>{team.eventParticipation}</p>
                <p className="money-note">{team.event}</p>
              </section>
            </div>
            <div className="job-actions">
              <p className="money-note">
                Career-start cash {formatMoney(STARTING_TEAM_CASH_CENTS)} and transfer budget{' '}
                {formatMoney(STARTING_TRANSFER_BUDGET_CENTS)} are the same for every new career. They are not an
                official club valuation. Cash and budget are tracked separately.
              </p>
              {!eligible && <p>Preview only. A complete roster and a regional opponent are required.</p>}
              <button type="button" className="primary" disabled={!eligible} onClick={() => setStep('details')}>
                Take the job at {team.team}
              </button>
            </div>
          </>
        ) : null}
        {step === 'details' && team ? (
          <form
            className="form-column"
            onSubmit={(event) => {
              event.preventDefault()
              void startCareer()
            }}
          >
            <h2>{team.team}</h2>
            <div className="tour-summary">{team.region} · {isPlayerRole(role) ? rating + ' OVR · ' : ''}{SERIES_LABEL[seriesLength].title} · {DIFFICULTY_LABEL[difficulty].title}</div>
            <label htmlFor="character-name">Your name</label>
            <input id="character-name" value={characterName} onChange={(event) => setCharacterName(event.target.value)} />
            <label htmlFor="country">Your country</label>
            <select id="country" value={country} onChange={(event) => setCountry(event.target.value)}>
              <option value="">A country from your region</option>
              {COUNTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <label htmlFor="save-name">Save name</label>
            <input id="save-name" value={saveName} onChange={(event) => setSaveName(event.target.value)} />
            {isPlayerRole(role) ? (
              <>
                <label htmlFor="rating">Your starting rating</label>
                <div className="rating-row">
                  <input
                    id="rating"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                  />
                  <strong>{rating}</strong>
                </div>
                <p className="money-note">The usual start is 60. This rating belongs to your created player only.</p>
              </>
            ) : null}
            <p className="field-label">Series length</p>
            {SERIES_LENGTHS.map((item) => (
              <button
                key={item}
                type="button"
                className="option"
                aria-pressed={seriesLength === item}
                onClick={() => setSeriesLength(item)}
              >
                {SERIES_LABEL[item].title}
                <small>{SERIES_LABEL[item].detail}. Each game in a series counts toward player stats.</small>
              </button>
            ))}
            <p className="field-label">Difficulty</p>
            {DIFFICULTIES.map((item) => (
              <button
                key={item}
                type="button"
                className="option"
                aria-pressed={difficulty === item}
                onClick={() => setDifficulty(item)}
              >
                {DIFFICULTY_LABEL[item].title}
                <small>{DIFFICULTY_LABEL[item].detail} Affects simulations. Offline games use four built-in bot levels.</small>
              </button>
            ))}
            <button className="primary" type="submit" disabled={saving} style={{ width: '100%', marginTop: 18 }}>
              {saving ? 'Saving' : 'Start the career'}
            </button>
          </form>
        ) : null}
      </div>
      <div className="back-hint">
        <kbd>ESC</kbd> Back
      </div>
    </div>
  )
}
