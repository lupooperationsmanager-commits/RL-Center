import { useEffect, useMemo, useState } from 'react'
import { ROLE_LABEL, formatMoney } from '@rl-center/domain'
import type { Career, Finance } from '../api'
import { api } from '../api'
import { DESKTOP_APPS, wallpaperUrl, type DesktopAppId } from '../branding'
import { formatCareerDay } from '../format'
import { SetupScreen } from './SetupScreen'

export function DesktopScreen({
  careerId,
  initialApp,
  userData,
  onExit,
}: {
  careerId: string
  initialApp: DesktopAppId | null
  userData: string
  onExit: () => void
}) {
  const [career, setCareer] = useState<Career | null>(null)
  const [finance, setFinance] = useState<Finance | null>(null)
  const [appId, setAppId] = useState<DesktopAppId | null>(initialApp)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function reload() {
    const [nextCareer, nextFinance] = await Promise.all([api().getCareer(careerId), api().getFinance(careerId)])
    setCareer(nextCareer)
    setFinance(nextFinance)
  }

  useEffect(() => {
    void reload().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Career could not be opened.'))
  }, [careerId])

  useEffect(() => {
    setAppId(initialApp)
  }, [initialApp])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') {
        if (event.key !== 'Escape') return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        if (appId) setAppId(null)
        else onExit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const teamCash = finance?.accounts.find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
  const playerCash = finance?.accounts.find((account) => account.kind === 'player_cash')?.balanceCents ?? 0

  async function advance() {
    setError(null)
    try {
      const next = await api().advanceDay(careerId)
      setCareer(next)
      setNotice(`Advanced to ${next.currentDay}. No salary was due, so cash did not change.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The day did not advance.')
    }
  }

  async function save() {
    setError(null)
    try {
      const next = await api().saveCareer(careerId)
      setCareer(next)
      setNotice('Saved.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Save failed.')
    }
  }

  const days = useMemo(() => {
    if (!career) return []
    const start = career.currentDay
    return Array.from({ length: 5 }, (_, index) => addLocal(start, index))
  }, [career])

  return (
    <div className="desktop" style={{ backgroundImage: `url(${wallpaperUrl})` }}>
      <header className="status-bar">
        <div>
          <strong>{career?.characterName ?? '…'}</strong>
          <div className="meta">
            <span>{career ? ROLE_LABEL[career.role] : ''}</span>
            <span>{career?.teamName}</span>
          </div>
        </div>
        <div className="meta">
          <span>{career ? formatCareerDay(career.currentDay) : ''}</span>
          <span>
            {career?.season} {career?.league}
          </span>
          <span>Cash {formatMoney(teamCash)}</span>
          <span>Budget {career ? formatMoney(career.transferBudgetCents) : ''}</span>
          <button type="button" className="ghost" onClick={() => void save()}>
            Save
          </button>
        </div>
      </header>
      {notice ? <p className="banner" style={{ margin: '0 22px' }}>{notice}</p> : null}
      {error ? <p className="error" style={{ margin: '0 22px' }}>{error}</p> : null}
      {career && appId ? (
        <div className="app-panel">
          <button type="button" className="ghost" onClick={() => setAppId(null)}>
            Back to desktop
          </button>
          {appId === 'home' ? <HomeApp career={career} days={days} teamCash={teamCash} onAdvance={() => void advance()} /> : null}
          {appId === 'squad' ? <SquadApp career={career} /> : null}
          {appId === 'news' ? <NewsApp /> : null}
          {appId === 'chats' ? <ChatsApp /> : null}
          {appId === 'board' ? <BoardApp career={career} teamCash={teamCash} /> : null}
          {appId === 'bank' ? <BankApp career={career} finance={finance} teamCash={teamCash} playerCash={playerCash} /> : null}
          {appId === 'setup' ? <SetupScreen userData={userData} onBack={() => setAppId(null)} /> : null}
        </div>
      ) : null}
      <nav className="icon-dock" aria-label="Career computer">
        {DESKTOP_APPS.map((app) => (
          <button
            key={app.id}
            type="button"
            className={appId === app.id ? 'desk-icon is-selected' : 'desk-icon'}
            onClick={() => setAppId(app.id)}
          >
            <img src={app.icon} alt="" />
            <span>{app.label}</span>
          </button>
        ))}
      </nav>
      </div>
  )
}

function addLocal(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function HomeApp({
  career,
  days,
  teamCash,
  onAdvance,
}: {
  career: Career
  days: string[]
  teamCash: number
  onAdvance: () => void
}) {
  return (
    <div className="grid-2">
      <section className="panel">
        <h2>Advance</h2>
        <div className="day-strip">
          {days.map((day, index) => (
            <div className="day-chip" key={day}>
              <span>{formatCareerDay(day).split(' ')[0]}</span>
              <strong>{Number(day.slice(8, 10))}</strong>
              {index === 0 ? <em>Today</em> : null}
            </div>
          ))}
        </div>
        <button type="button" className="primary" onClick={onAdvance} style={{ marginTop: 16 }}>
          Advance one day
        </button>
        <p className="money-note">No fixture is scheduled. Competition calendars are not in this build.</p>
      </section>
      <section className="panel">
        <h2>{career.teamName}</h2>
        <p>
          {career.event} · {career.region}
        </p>
        <p>Team cash {formatMoney(teamCash)}</p>
        <p>Transfer budget {formatMoney(career.transferBudgetCents)}</p>
        <p className="money-note">A higher budget does not add cash. Cash changes only through a ledger posting.</p>
        <h3>Roster saved with this career</h3>
        {career.players.length === 0 ? <p>No confirmed players.</p> : career.players.map((player) => <div key={player}>{player}</div>)}
        {career.startingRating !== null ? (
          <p>
            {career.characterName} starting rating {career.startingRating}
          </p>
        ) : null}
      </section>
    </div>
  )
}

function SquadApp({ career }: { career: Career }) {
  const [query, setQuery] = useState('')
  const players = career.players.filter((player) => player.toLowerCase().includes(query.trim().toLowerCase()))
  const spots = [
    { name: career.players[0] ?? 'Open', top: '18%', left: '38%' },
    { name: career.players[1] ?? 'Open', top: '48%', left: '18%' },
    { name: career.players[2] ?? 'Open', top: '48%', left: '62%' },
  ]
  return (
    <div className="grid-2">
      <section>
        <h2>Lineup</h2>
        <div className="pitch">
          {spots.map((spot) => (
            <div key={spot.left} className="player-card" style={{ top: spot.top, left: spot.left }}>
              <strong>{spot.name}</strong>
              <div>Imported roster</div>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Squad list</h2>
        <input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this saved roster" aria-label="Search this saved roster" />
        {career.players.length === 0 ? (
          <p>This 2027 CRL school has no confirmed roster. None was copied into the save.</p>
        ) : (
          players.map((player) => (
            <div className="roster-person" key={player}>
              <span>{player}</span>
              <span>No official OVR</span>
            </div>
          ))
        )}
        {career.startingRating !== null ? (
          <div className="roster-person">
            <span>
              {career.characterName} (your player)
            </span>
            <span>{career.startingRating}</span>
          </div>
        ) : (
          <p className="money-note">This role does not play matches, so no personal playing rating is stored.</p>
        )}
        <p className="money-note">Your created player is not written over a real roster spot.</p>
      </section>
    </div>
  )
}

function NewsApp() {
  return (
    <section className="panel">
      <h2>Twitter / News Feed</h2>
      <p>No posts.</p>
      <p className="money-note">
        There is no live social connection. When career events exist, simulated posts will be labeled in-universe and
        kept separate from sourced news.
      </p>
    </section>
  )
}

function ChatsApp() {
  return (
    <section className="panel">
      <h2>Team Chats</h2>
      <p>No messages.</p>
      <p className="money-note">The CEO is an AI character and cannot be signed in as a person.</p>
    </section>
  )
}

function BoardApp({ career, teamCash }: { career: Career; teamCash: number }) {
  return (
    <section className="panel">
      <h2>Board of Executives</h2>
      <p>CEO: AI only. No human can take this seat.</p>
      <p>Team cash {formatMoney(teamCash)}</p>
      <p>Approved transfer budget {formatMoney(career.transferBudgetCents)}</p>
      <p>Weekly wage budget {formatMoney(career.wageBudgetWeeklyCents)}</p>
      <p className="money-note">No budget request is waiting. Approving a future budget increase will not add cash by itself.</p>
    </section>
  )
}

function BankApp({
  career,
  finance,
  teamCash,
  playerCash,
}: {
  career: Career
  finance: Finance | null
  teamCash: number
  playerCash: number
}) {
  return (
    <section className="panel">
      <h2>RL center Bank</h2>
      <div className="account-row">
        <span>Team bank</span>
        <span>{formatMoney(teamCash)}</span>
      </div>
      <div className="account-row">
        <span>{career.characterName} personal bank</span>
        <span>{formatMoney(playerCash)}</span>
      </div>
      <h3>Journal</h3>
      {finance?.lines.map((line) => (
        <div className="roster-person" key={`${line.entryId}-${line.accountName}-${line.debitCents}-${line.creditCents}`}>
          <span>
            {line.postedOn} · {line.memo} · {line.accountName}
          </span>
          <span>
            {line.debitCents ? `Dr ${formatMoney(line.debitCents)}` : `Cr ${formatMoney(line.creditCents)}`}
          </span>
        </div>
      ))}
      <p className="money-note">Amounts are integer US cents. The opening entry is career-start cash, not a real club statement.</p>
    </section>
  )
}

