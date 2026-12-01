import { useEffect, useMemo, useState } from 'react'
import { ROLE_LABEL, canSpendClubMoney, formatMoney } from '@rl-center/domain'
import type { Career, Finance, Fixture, Notice, Person } from '../api'
import { api } from '../api'
import { DESKTOP_APPS, crlMarkUrl, rlcsMarkUrl, wallpaperUrl, type DesktopAppId } from '../branding'
import { formatCareerDay } from '../format'
import { SetupScreen } from './SetupScreen'
import { PlayerProfile, Portrait, SquadApp } from './SquadScreen'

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
  const [people, setPeople] = useState<Person[]>([])
  const [fixtures, setFixtures] = useState<Fixture[]>([])
  const [notices, setNotices] = useState<Notice[]>([])
  const [profileId, setProfileId] = useState<string | null>(null)
  const [appId, setAppId] = useState<DesktopAppId | null>(initialApp)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function reload() {
    const [nextCareer, nextFinance, nextPeople, nextFixtures, nextNotices] = await Promise.all([
      api().getCareer(careerId),
      api().getFinance(careerId),
      api().listPeople(careerId),
      api().listFixtures(careerId),
      api().listNotices(careerId),
    ])
    setCareer(nextCareer)
    setFinance(nextFinance)
    setPeople(nextPeople)
    setFixtures(nextFixtures)
    setNotices(nextNotices)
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
        if (profileId) setProfileId(null)
        else if (appId) setAppId(null)
        else onExit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const teamCash = finance?.accounts.find((account) => account.kind === 'team_cash')?.balanceCents ?? 0
  const playerCash = finance?.accounts.find((account) => account.kind === 'player_cash')?.balanceCents ?? 0
  const nextFixture = fixtures.find((fixture) => fixture.status === 'scheduled') ?? fixtures[0] ?? null
  const profile = people.find((person) => person.id === profileId) ?? null
  const you = people.find((person) => person.kind === 'created') ?? null
  const leagueMark = career?.league === 'CRL' ? crlMarkUrl : rlcsMarkUrl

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

  async function simulate() {
    setError(null)
    try {
      const result = await api().simulateFixture(careerId)
      await reload()
      setNotice(`Simulated ${result.yourScore}-${result.opponentScore} against ${result.opponentName}. This was not a live Rocket League match.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The match was not simulated.')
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
        <div className="identity">
          <Portrait name={you?.displayName ?? career?.characterName ?? 'RL'} src={you?.portraitDataUrl ?? null} size={48} />
          <div>
            <strong>{career?.characterName ?? '…'}</strong>
            <div className="meta">
              <span>{career ? ROLE_LABEL[career.role] : ''}</span>
              <span>{career?.teamName}</span>
            </div>
          </div>
          {career ? <img className="league-pip" src={leagueMark} alt="" /> : null}
        </div>
        <div className="meta">
          <span>{career ? formatCareerDay(career.currentDay) : ''}</span>
          <span>
            {career?.season} {career?.league}
          </span>
          <span>Cash {formatMoney(teamCash)}</span>
          <span>Budget {career ? formatMoney(career.transferBudgetCents) : ''}</span>
          <span>On disk</span>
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
          {appId === 'home' ? (
            <HomeApp
              career={career}
              days={days}
              teamCash={teamCash}
              people={people}
              fixture={nextFixture}
              notices={notices}
              onAdvance={() => void advance()}
              onSimulate={() => void simulate()}
            />
          ) : null}
          {appId === 'squad' && profile && career ? (
            <PlayerProfile career={career} person={profile} people={people} onClose={() => setProfileId(null)} onChanged={() => void reload()} />
          ) : null}
          {appId === 'squad' && !profile ? (
            <SquadApp career={career} people={people} fixture={nextFixture} onOpen={setProfileId} onChanged={() => void reload()} />
          ) : null}
          {appId === 'news' ? <NewsApp notices={notices} /> : null}
          {appId === 'chats' ? <ChatsApp /> : null}
          {appId === 'board' ? <BoardApp career={career} teamCash={teamCash} /> : null}
          {appId === 'bank' ? <BankApp career={career} finance={finance} teamCash={teamCash} playerCash={playerCash} /> : null}
          {appId === 'setup' ? <SetupScreen userData={userData} onBack={() => setAppId(null)} /> : null}
        </div>
      ) : null}
      {career && !appId ? (
        <div className="desk-widgets">
          <section>
            <h2>Next match</h2>
            {nextFixture ? (
              <p>
                {formatCareerDay(nextFixture.matchDay)} vs {nextFixture.opponentName}
                {nextFixture.status === 'simulated' ? ` · ${nextFixture.yourScore}-${nextFixture.opponentScore} simulated` : ''}
              </p>
            ) : (
              <p>No scheduled match.</p>
            )}
          </section>
          <section>
            <h2>Inbox</h2>
            <p>{notices[0]?.body ?? 'No messages.'}</p>
          </section>
          <section>
            <h2>Objective</h2>
            <p>
              {nextFixture?.status === 'scheduled'
                ? 'Set the starting three before match day.'
                : nextFixture
                  ? 'Review the latest simulated result.'
                  : 'No competition calendar is saved for this snapshot.'}
            </p>
          </section>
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
  people,
  fixture,
  notices,
  onAdvance,
  onSimulate,
}: {
  career: Career
  days: string[]
  teamCash: number
  people: Person[]
  fixture: Fixture | null
  notices: Notice[]
  onAdvance: () => void
  onSimulate: () => void
}) {
  const scorers = [...people].sort((left, right) => right.goals - left.goals).slice(0, 3)
  return (
    <div className="grid-2">
      <section className="panel">
        <h2>Next match</h2>
        {fixture ? (
          <>
            <p>
              {formatCareerDay(fixture.matchDay)} · {fixture.opponentName}
            </p>
            <p>{fixture.status === 'scheduled' ? 'Scheduled. Not played.' : `Simulated ${fixture.yourScore}-${fixture.opponentScore}. Not a live Rocket League match.`}</p>
            {fixture.status === 'scheduled' ? (
              <button type="button" className="primary" onClick={onSimulate}>
                Simulate this match
              </button>
            ) : null}
          </>
        ) : (
          <p>No fixture is saved for this snapshot.</p>
        )}
        <div className="day-strip" style={{ marginTop: 16 }}>
          {days.map((day, index) => (
            <div className="day-chip" key={day}>
              <span>{formatCareerDay(day).split(' ')[0]}</span>
              <strong>{Number(day.slice(8, 10))}</strong>
              {index === 0 ? <em>Today</em> : null}
            </div>
          ))}
        </div>
        <button type="button" className="ghost" onClick={onAdvance} style={{ marginTop: 16 }}>
          Advance one day
        </button>
        <p className="money-note">Advancing the day does not pay wages until a contract exists. Cash stays on the ledger.</p>
      </section>
      <section className="panel">
        <h2>{career.teamName}</h2>
        <p>
          {career.event} · {career.region}
        </p>
        <p>Team cash {formatMoney(teamCash)}</p>
        <p>Transfer budget {formatMoney(career.transferBudgetCents)}</p>
        {canSpendClubMoney(career.role) ? null : <p className="money-note">This role can read the balances and cannot move club cash.</p>}
        <h3>Form</h3>
        {scorers.map((person) => (
          <div className="roster-person" key={person.id}>
            <span>{person.displayName}</span>
            <span>
              {person.games} games · {person.goals} goals
            </span>
          </div>
        ))}
        <h3>Inbox</h3>
        {notices.length === 0 ? <p>No messages.</p> : notices.slice(0, 3).map((item) => <p key={item.id}>{item.body}</p>)}
      </section>
    </div>
  )
}

function NewsApp({ notices }: { notices: Notice[] }) {
  return (
    <section className="panel">
      <h2>Twitter / News Feed</h2>
      {notices.length === 0 ? <p>No posts.</p> : null}
      {notices.map((item) => (
        <article key={item.id} className="roster-person">
          <span>{item.body}</span>
          <span>In-career simulation</span>
        </article>
      ))}
      <p className="money-note">There is no live social connection. Simulated posts stay labeled and separate from sourced news.</p>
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

