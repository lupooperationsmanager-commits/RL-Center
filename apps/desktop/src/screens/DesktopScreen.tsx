import { useEffect, useMemo, useState } from 'react'
import { ROLE_LABEL, SIMULATION_TRAIT_LABEL, canEditLineup, canPlayMatch, canSpendClubMoney, formatMoney, moraleAdjustedChemistry, teamChemistry, type PlayStyle } from '@rl-center/domain'
import type { BoardDecision, Career, CareerEvent, Conversation, Finance, Fixture, Notice, PaymentRecord, Person, SeasonRecord, StandingHistoryRecord, StandingRecord, TrophyRecord } from '../api'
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
  const [payments, setPayments] = useState<PaymentRecord[]>([])
  const [standings, setStandings] = useState<StandingRecord[]>([])
  const [seasons, setSeasons] = useState<SeasonRecord[]>([])
  const [trophies, setTrophies] = useState<TrophyRecord[]>([])
  const [history, setHistory] = useState<StandingHistoryRecord[]>([])
  const [decisions, setDecisions] = useState<BoardDecision[]>([])
  const [threads, setThreads] = useState<Conversation[]>([])
  const [events, setEvents] = useState<CareerEvent[]>([])
  const [matchOpen, setMatchOpen] = useState(false)
  const [profileId, setProfileId] = useState<string | null>(null)
  const [appId, setAppId] = useState<DesktopAppId | null>(initialApp)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function reload() {
    const [nextCareer, nextFinance, nextPeople, nextFixtures, nextNotices, nextPayments, nextStandings, nextSeasons, nextTrophies, nextHistory, nextDecisions, nextThreads, nextEvents] = await Promise.all([
      api().getCareer(careerId),
      api().getFinance(careerId),
      api().listPeople(careerId),
      api().listFixtures(careerId),
      api().listNotices(careerId),
      api().listPayments(careerId),
      api().listStandings(careerId),
      api().listSeasons(careerId),
      api().listTrophies(careerId),
      api().listHistory(careerId),
      api().listDecisions(careerId),
      api().listConversations(careerId),
      api().listEvents(careerId),
    ])
    setCareer(nextCareer)
    setFinance(nextFinance)
    setPeople(nextPeople)
    setFixtures(nextFixtures)
    setNotices(nextNotices)
    setPayments(nextPayments)
    setStandings(nextStandings)
    setSeasons(nextSeasons)
    setTrophies(nextTrophies)
    setHistory(nextHistory)
    setDecisions(nextDecisions)
    setThreads(nextThreads)
    setEvents(nextEvents)
  }

  useEffect(() => {
    void reload().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Career could not be opened.'))
  }, [careerId, initialApp])

  useEffect(() => api().onCareerChanged((id)=>{
    if (id === careerId) void reload().catch(()=>setError('Reopen this save to refresh the match result.'))
  }),[careerId])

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
  const nextFixture =
    fixtures.find((fixture) => fixture.status === 'scheduled' && involvesCareer(fixture, career?.teamId)) ??
    fixtures.find((fixture) => fixture.status === 'scheduled') ??
    fixtures[fixtures.length-1] ??
    null
  const profile = people.find((person) => person.id === profileId) ?? null
  const you = people.find((person) => person.kind === 'created') ?? null
  const leagueMark = career?.league === 'CRL' ? crlMarkUrl : rlcsMarkUrl

  async function advance() {
    setError(null)
    try {
      const next = await api().advanceDay(careerId)
      await reload()
      setNotice(`Advanced to ${next.currentDay}. Due salaries and fees were checked once.`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The day did not advance.')
    }
  }

  async function simulate() {
    setError(null)
    try {
      const result = await api().simulateFixture(careerId)
      await reload()
      setNotice(resultLabel(result) + ' · ' + (result.homeTeamName || career?.teamName) + ' ' + result.yourScore + '–' + result.opponentScore + ' ' + result.opponentName)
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
          {appId === 'home' && matchOpen ? (
            <MatchCenter
              career={career}
              people={people}
              fixtures={fixtures}
              standings={standings}
              onClose={() => setMatchOpen(false)}
              onChanged={() => void reload()}
            />
          ) : null}
          {appId === 'home' && !matchOpen ? (
            <HomeApp
              career={career}
              days={days}
              teamCash={teamCash}
              people={people}
              fixture={nextFixture}
              notices={notices}
              standings={standings}
              seasons={seasons}
              trophies={trophies}
              history={history}
              onAdvance={() => void advance()}
              onSimulate={() => void simulate()}
              onOpenMatch={() => setMatchOpen(true)}
              onRollover={async () => {
                await api().rolloverSeason(career.id)
                await reload()
                setNotice('The finished season was archived and the next simulated season is on the calendar.')
              }}
            />
          ) : null}
          {appId === 'squad' && profile && career ? (
            <PlayerProfile career={career} person={profile} people={people} onClose={() => setProfileId(null)} onChanged={() => void reload()} />
          ) : null}
          {appId === 'squad' && !profile ? (
            <SquadApp career={career} people={people} fixture={nextFixture} onOpen={setProfileId} onChanged={() => void reload()} />
          ) : null}
          {appId === 'news' ? <NewsApp key={careerId} careerId={careerId} events={events} people={people} onOpen={(personId) => { setProfileId(personId); setAppId('squad') }} /> : null}
          {appId === 'chats' ? (
            <ChatsApp
              career={career}
              threads={threads}
              people={people}
              onReply={async (conversationId, choice) => {
                await api().replyToChat(career.id, conversationId, choice)
                await reload()
              }}
            />
          ) : null}
          {appId === 'board' ? (
            <BoardApp
              career={career}
              teamCash={teamCash}
              decisions={decisions}
              onAsk={async (kind, amount) => {
                await api().askCeo(career.id, kind, amount)
                await reload()
              }}
            />
          ) : null}
          {appId === 'bank' ? <BankApp career={career} finance={finance} teamCash={teamCash} payments={payments} /> : null}
          {appId === 'setup' ? <SetupScreen userData={userData} onBack={() => setAppId(null)} /> : null}
        </div>
      ) : null}
      {career && !appId ? (
        <div className="desk-widgets">
          <section>
            <h2>Starting three</h2>
            <div className="starter-desk">
              {people
                .filter((person) => person.starterSlot !== null && person.kind !== 'staff')
                .sort((left, right) => (left.starterSlot ?? 0) - (right.starterSlot ?? 0))
                .map((person) => (
                  <article key={person.id}>
                    <Portrait name={person.displayName} src={person.portraitDataUrl} size={56} />
                    <strong>{person.displayName}</strong>
                    <span>OVR {person.ovr}</span>
                    <span>Morale {person.morale ?? 70}</span>
                  </article>
                ))}
            </div>
          </section>
          <section>
            <h2>Next match</h2>
            {nextFixture ? (
              <p>
                {formatCareerDay(nextFixture.matchDay)} vs {nextFixture.opponentName}
                {nextFixture.status === 'simulated'
                  ? ` · ${nextFixture.yourScore}-${nextFixture.opponentScore} ${resultLabel(nextFixture)}`
                  : ''}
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
            <h2>Board confidence</h2>
            <p>{career.boardConfidence ?? 70}</p>
            <div className="confidence-meter" aria-hidden="true">
              <span style={{ width: `${career.boardConfidence ?? 70}%` }} />
            </div>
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

function resultLabel(f: Fixture) {
  if (f.resultSource==='rocket_league') return 'Rocket League'
  if (f.resultSource==='mixed') return 'Mixed series'
  if (f.resultSource==='mock_bridge') return 'Test only'
  return 'Simulation'
}

function involvesCareer(fixture: Fixture, teamId: string | undefined): boolean {
  if (!teamId) return true
  return fixture.homeTeamId == null || fixture.homeTeamId === teamId || fixture.opponentTeamId === teamId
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
  standings,
  seasons,
  trophies,
  history,
  onAdvance,
  onSimulate,
  onOpenMatch,
  onRollover,
}: {
  career: Career
  days: string[]
  teamCash: number
  people: Person[]
  fixture: Fixture | null
  notices: Notice[]
  standings: StandingRecord[]
  seasons: SeasonRecord[]
  trophies: TrophyRecord[]
  history: StandingHistoryRecord[]
  onAdvance: () => void
  onSimulate: () => void
  onOpenMatch: () => void
  onRollover: () => Promise<void>
}) {
  const scorers = [...people].sort((left, right) => right.goals - left.goals).slice(0, 3)
  const starters = people.filter((person) => person.starterSlot !== null && person.kind !== 'staff').sort((left, right) => (left.starterSlot ?? 0) - (right.starterSlot ?? 0))
  const active = seasons.find((season) => season.status === 'active')
  const [rolloverError, setRolloverError] = useState<string | null>(null)
  return (
    <div className="grid-2">
      <section className="panel">
        <h2>Next match</h2>
        {fixture ? (
          <>
            <p>
              {formatCareerDay(fixture.matchDay)} · {fixture.opponentName}
            </p>
            <p>{fixture.status === 'scheduled' ? 'Scheduled. Not played.' : resultLabel(fixture) + ' · ' + fixture.yourScore + '–' + fixture.opponentScore}</p>
            <p className="money-note">{fixture.round === 'group' || !fixture.round ? 'Regular season' : fixture.round === 'semi' ? 'Semifinal' : fixture.round === 'final' ? 'Grand final' : fixture.round} · customizable career simulation</p>
            <div className="slot-row">
              {starters.map((person) => (
                <div key={person.id} className="roster-person">
                  <Portrait name={person.displayName} src={person.portraitDataUrl} size={64} />
                  <span>{person.displayName}</span>
                </div>
              ))}
            </div>
            {fixture.opponentPlayers && fixture.opponentPlayers.length > 0 ? (
              <p className="money-note">Snapshot roster: {fixture.opponentPlayers.join(', ')}. Not a confirmed match-day lineup.</p>
            ) : (
              <p className="money-note">No confirmed roster is stored for this opponent.</p>
            )}
            {fixture.status === 'scheduled' ? (
              <div className="slot-row">
                <button type="button" className="primary" data-testid="open-match" onClick={onOpenMatch}>
                  Open match center
                </button>
                <button type="button" onClick={onSimulate}>
                  Simulate this match
                </button>
              </div>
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
        <p className="money-note">The first monthly salary is due on the contract start date. Later months stay scheduled until that date. Advancing the day posts each due item once.</p>
      </section>
      <section className="panel">
        <h2>{career.teamName}</h2>
        {trophies.length > 0 ? <p>Champion: {trophies[trophies.length - 1]?.teamName}.</p> : null}
        {seasons.some((season) => season.number === 2) ? <p>Season 2 is on the calendar. Season 1 stays in the archive.</p> : null}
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
        <h3>{active ? `Season ${active.number}` : 'Season'}</h3>
        <p className="money-note">{active?.label ?? 'No season is saved.'} {active?.stage === 'finished' ? `Champion: ${active.championName}.` : 'In progress.'}</p>
        {active?.stage === 'finished' ? (
          <button
            type="button"
            className="primary"
            onClick={() => {
              setRolloverError(null)
              void onRollover().catch((caught: unknown) => setRolloverError(caught instanceof Error ? caught.message : 'The next season was not created.'))
            }}
          >
            Start season {(active.number ?? 1) + 1}
          </button>
        ) : null}
        {rolloverError ? <p className="error">{rolloverError}</p> : null}
        <h3>Trophy cabinet</h3>
        {trophies.length === 0 ? <p>No title is saved for this career.</p> : null}
        {trophies.map((trophy) => (
          <div className="roster-person" key={trophy.id}>
            <span>{trophy.teamName}</span>
            <span>
              {trophy.competition} · {formatMoney(trophy.prizeCents)}
            </span>
          </div>
        ))}
        {history.length > 0 ? <p className="money-note">Previous season tables stay saved and are not replaced by a later roster.</p> : null}
        <h3>Standings</h3>
        <p className="money-note">Career simulation. Not an official league table.</p>
        {standings.length === 0 ? <p>No table is saved for this snapshot.</p> : null}
        {standings.slice(0, 8).map((row) => (
          <div className="roster-person" key={row.teamId}>
            <span>{row.teamName}</span>
            <span>
              {row.played} played · {row.points} pts
            </span>
          </div>
        ))}
        <h3>Inbox</h3>
        {notices.length === 0 ? <p>No messages.</p> : notices.slice(0, 3).map((item) => <p key={item.id}>{item.body}</p>)}
      </section>
    </div>
  )
}

function MatchCenter({
  career,
  people,
  fixtures,
  standings,
  onClose,
  onChanged,
}: {
  career: Career
  people: Person[]
  fixtures: Fixture[]
  standings: StandingRecord[]
  onClose: () => void
  onChanged: () => void
}) {
  const [connection, setConnection] = useState<Awaited<ReturnType<ReturnType<typeof api>['connectionStatus']>> | null>(null)
  const [busy,setBusy] = useState(false)
  const [update,setUpdate] = useState('')
  const submit = async (action:()=>Promise<string>)=>{
    if (busy) return
    setBusy(true)
    setError(null)
    try { setUpdate(await action()); setConnection(await api().connectionStatus()) }
    catch(e) { setError(e instanceof Error ? e.message : 'Please try again.') }
    finally { setBusy(false) }
  }
  const [focusId, setFocusId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [planNote, setPlanNote] = useState('The offline match plan has not been read.')
  useEffect(() => {
    let alive = true
    const load = () => {
      void api()
        .connectionStatus()
        .then((status) => {
          if (alive) setConnection(status)
        })
        .catch((caught: unknown) => {
          if (alive) setError(caught instanceof Error ? caught.message : 'The connection check failed.')
        })
    }
    load()
    const timer = window.setInterval(load, 2000)
    void api()
      .matchPlan(career.id)
      .then((plan) => {
        if (alive) setPlanNote(plan.note + (plan.skill ? ' Bot level · ' + plan.skill : ''))
      })
      .catch((caught: unknown) => {
        if (alive) setPlanNote(caught instanceof Error ? caught.message : 'The offline match plan was not prepared.')
      })
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [career.id,fixtures])
  const scheduled =
    fixtures.find((item) => item.status === 'scheduled' && involvesCareer(item, career.teamId)) ??
    fixtures.find((item) => item.status === 'scheduled') ??
    null
  const fixture = fixtures.find((item) => item.id === focusId) ?? scheduled
  const starters = people.filter((person) => person.starterSlot !== null && person.kind !== 'staff').sort((left, right) => (left.starterSlot ?? 0) - (right.starterSlot ?? 0))
  const chemistry = moraleAdjustedChemistry(
    teamChemistry(starters.map((person) => person.playstyle as PlayStyle)),
    starters.map((person) => person.morale ?? 70),
  )
  const row = standings.find((item) => item.teamId === career.teamId)
  const playable = canPlayMatch(career.role) && !!fixture && involvesCareer(fixture,career.teamId)
  const pending = connection?.bridge.matchSessionReady
  const available = playable && fixture?.status==='scheduled' && !pending && !busy && connection?.offline.installed && !connection?.offline.waiting && starters.some(p=>p.kind==='created') && (fixture?.opponentPlayers?.length??0)>=3
  const last = fixtures.filter(f=>f.status==='simulated' && involvesCareer(f,career.teamId)).at(-1)
  const plugin = connection?.probes.find((probe) => probe.name === 'Career DLL')
  const bridge = connection?.probes.find((probe) => probe.name === 'Local bridge')
  const sessionProbe = connection?.probes.find((probe) => probe.name === 'Match session')
  const source =
    fixture?.resultSource === 'mixed' ? 'Mixed series · includes simulated games.' : fixture?.resultSource === 'rocket_league'
      ? 'Rocket League result from the authenticated bridge.'
      : fixture?.resultSource === 'mock_bridge'
        ? 'Mock bridge. Not a Rocket League match.'
        : fixture?.status === 'simulated'
          ? 'Career simulation. Not a Rocket League match.'
          : 'Scheduled. No result is saved.'
  return (
    <section className="panel match-center">
      <div className="squad-head">
        <h2>Match center</h2>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <p>{fixture ? `${fixture.matchDay} · ${fixture.opponentName}` : 'No match is scheduled.'}</p>
      <p className="money-note">{fixture?.round === 'final' ? 'Grand final' : fixture?.round === 'semi' ? 'Semifinal' : 'Regular season'} · {career.event}</p>
      <div className="score-hero">
        <strong>{fixture?.yourScore ?? '–'}</strong>
        <span>{fixture?.homeTeamName || career.teamName}</span>
        <strong>{fixture?.opponentScore ?? '–'}</strong>
        <span>{fixture?.opponentName ?? 'Opponent'}</span>
      </div>
      {fixture && <div className="series-line">
        <strong>BO{fixture.bestOf}</strong>
        {fixture.games.map((game,i)=><span key={i} className={game.us>game.them?'won':'lost'}>
          G{i+1} · {game.us}–{game.them} · {game.source==='simulated'?'SIM':'RL'}
        </span>)}
        {fixture.status==='scheduled' && <span>Game {fixture.games.length+1} up next</span>}
        {focusId && scheduled && <button onClick={()=>{setFocusId(null);setUpdate('')}}>Next fixture →</button>}
      </div>}
      <p>{source}</p>
      {last && last.id!==fixture?.id && <p>Last result · {last.opponentName} · {last.yourScore}–{last.opponentScore} · {resultLabel(last)}</p>}
      {playable && <>
        <div className="tour-summary">
          {connection?.bridge.authenticated ? 'Plugin connected' : 'Waiting for plugin'} · {connection?.bridge.phase.replaceAll('_',' ')} · {planNote}
        </div>
        <p className="money-note">{connection?.offline.installed ? connection.offline.note : 'Open Setup for the offline 3v3 checklist. You can simulate now.'}</p>
        {connection && !connection.playReady && <p className="money-note">Play Match stays off. {connection.probes.find(p=>['missing','not_running','unloaded','stopped'].includes(p.status))?.detail ?? plugin?.detail}</p>}
        <details><summary>Offline controls and kickoff calls</summary>
          <p>{bridge?.detail} {sessionProbe?.detail}</p>
          <p>Start practice first, load the plugin and return here. Play Match replaces the running offline game. Finish overtime and wait for the result before leaving.</p>
          <p>Quick chat bindings are in Rocket League → Settings → Controls → View/Change Bindings. Built-in bots do not obey custom kickoff calls. There is no physical controller remapping here.</p>
        </details>
      </>}
      <div className="slot-row">
        {playable && fixture?.status==='scheduled' && <>
          <button type="button" disabled={!available} onClick={()=>void submit(()=>api().practice(career.id))}>Offline practice</button>
          <button className="primary" type="button" data-testid="play-match" disabled={!available || !connection?.playReady}
            onClick={()=>void submit(()=>api().playMatch(career.id,fixture.id))}>Play Match in Rocket League</button>
        </>}
        {(pending || connection?.offline.running) && <button type="button" onClick={()=>void submit(()=>api().stopMatch())}>Cancel session</button>}
        {fixture?.status==='scheduled' && <button type="button" disabled={!!pending || busy}
          onClick={()=>void submit(async()=>{
            const played=await api().simulateFixture(career.id)
            setFocusId(played.id)
            onChanged()
            return 'Saved · ' + resultLabel(played)
          })}>{fixture.games.length ? 'Simulate remaining games' : 'Simulate Match'}</button>}
      </div>
      {update && <p role="status">{update}</p>}
      {connection?.bridge.lastError && <p role="alert" className="error">{connection.bridge.lastError}</p>}
      <div className="starter-desk">
        {starters.map((person) => (
          <article key={person.id}>
            <Portrait name={person.displayName} src={person.portraitDataUrl} size={112} />
            <strong>{person.displayName}</strong>
            <span>OVR {person.ovr}</span>
            <span>{person.goals} goals · {person.assists} assists · {person.saves} saves · {person.shots} shots</span>
          </article>
        ))}
      </div>
      <p>Chemistry {chemistry ?? '—'} · Table {row ? `${row.points} pts from ${row.played} played` : 'no row yet'}</p>
      {fixture?.opponentPlayers && fixture.opponentPlayers.length > 0 ? (
        <p className="money-note">Opposition snapshot: {fixture.opponentPlayers.join(', ')}. Not a confirmed match-day lineup.</p>
      ) : null}
      {!playable ? <p className="money-note">This role can simulate a match and cannot file a played result.</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </section>
  )
}

function NewsApp({ careerId, events, people, onOpen }: { careerId: string; events: CareerEvent[]; people: Person[]; onOpen: (personId: string) => void }) {
  const key = 'feed.v1.' + careerId
  const [muted,setMuted] = useState<string[]>(()=>{
    try { const saved=JSON.parse(localStorage.getItem(key)||'[]'); return Array.isArray(saved)?saved:[] } catch {return []}
  })
  function toggle(id:string){
    const next=muted.includes(id)?muted.filter(x=>x!==id):[...muted,id]
    setMuted(next)
    localStorage.setItem(key,JSON.stringify(next))
  }
  return (
    <section className="panel">
      <h2>Twitter / News Feed</h2>
      <p>Private career feed · Muting stories keeps contracts and match records intact.</p>
      <div className="slot-row">{muted.map(id=><button key={id} onClick={()=>toggle(id)}>Unmute {people.find(p=>p.id===id)?.displayName || id}</button>)}</div>
      {events.length === 0 ? <p>No simulated stories are saved yet.</p> : null}
      {events.map((event) => {
        const person = people.find((item) => item.id === event.subjectId) ?? null
        const author=person?.id || event.kind
        if(muted.includes(author)) return null
        return (
          <article key={event.id} className="news-card">
            <Portrait name={person?.displayName ?? 'RL'} src={person?.portraitDataUrl ?? null} size={48} />
            <div>
              <strong>{event.headline}</strong>
              <p>{event.body}</p>
              <small>Career story · {event.createdOn}</small>
              <button className="feed-mute" type="button" onClick={()=>toggle(author)}>Mute {person?.displayName || event.kind}</button>
            </div>
            {person ? (
              <button type="button" onClick={() => onOpen(person.id)}>
                Open {person.displayName}
              </button>
            ) : null}
          </article>
        )
      })}
      <p className="money-note">There is no live social connection. Each story is saved once and linked to a career event.</p>
    </section>
  )
}

function ChatsApp({
  career,
  threads,
  people,
  onReply,
}: {
  career: Career
  threads: Conversation[]
  people: Person[]
  onReply: (conversationId: string, choice: string) => Promise<void>
}) {
  const preferredId = people.find((person) => person.starterSlot === 2)?.id ?? threads[0]?.personId ?? null
  const [selectedId, setSelectedId] = useState<string | null>(preferredId)
  const thread = threads.find((item) => item.personId === selectedId) ?? threads.find((item) => item.personId === preferredId) ?? threads[0] ?? null
  const speaker = people.find((person) => person.id === thread?.personId) ?? null
  const [error, setError] = useState<string | null>(null)
  const allowed = canEditLineup(career.role)
  async function choose(choice: string) {
    if (!thread) return
    setError(null)
    try {
      await onReply(thread.id, choice)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The reply was not saved.')
    }
  }
  return (
    <section className="panel">
      <h2>Team Chats</h2>
      <div className="slot-row">
        {threads.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === thread?.id} onClick={() => setSelectedId(item.personId)}>
            {item.personName}
          </button>
        ))}
      </div>
      {speaker ? (
        <p>
          {speaker.displayName} · Morale {speaker.morale ?? 70} · Relationship with management {speaker.relationshipManagement ?? 60}
        </p>
      ) : (
        <p>No player message is saved yet.</p>
      )}
      <div className="chat-thread">
        {thread?.messages.map((message) => (
          <article key={message.id} className="chat-bubble">
            <Portrait name={message.senderName} src={message.senderKind === 'player' ? speaker?.portraitDataUrl ?? null : null} size={48} />
            <div>
              <strong>{message.senderName}</strong>
              <small>
                {message.senderKind === 'player' ? 'Player' : message.senderKind === 'coach' ? 'Head coach' : 'You'} · {message.createdOn}
              </small>
              <p>{message.body}</p>
            </div>
          </article>
        ))}
      </div>
      {thread?.status === 'open' && allowed ? (
        <div className="slot-row">
          <button type="button" data-testid="chat-promise" onClick={() => void choose('promise_start')}>
            You start the next match
          </button>
          <button type="button" data-testid="chat-training" onClick={() => void choose('promise_training')}>
            We will train with you this week
          </button>
          <button type="button" data-testid="chat-bench" onClick={() => void choose('bench_this_week')}>
            You'll stay on the bench this week
          </button>
          <button type="button" data-testid="chat-later" onClick={() => void choose('decide_later')}>
            We'll decide closer to the match
          </button>
        </div>
      ) : null}
      {thread?.status === 'open' && !allowed ? <p className="money-note">This role can read the chat and cannot set the lineup.</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <p className="money-note">{SIMULATION_TRAIT_LABEL} The CEO stays AI-controlled and is not a chat contact.</p>
    </section>
  )
}

function BoardApp({
  career,
  teamCash,
  decisions,
  onAsk,
}: {
  career: Career
  teamCash: number
  decisions: BoardDecision[]
  onAsk: (kind: 'budget' | 'cash_injection', amountCents: number) => Promise<void>
}) {
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const allowed = canSpendClubMoney(career.role)
  async function ask(kind: 'budget' | 'cash_injection', amountCents: number) {
    setError(null)
    try {
      await onAsk(kind, amountCents)
      setNote('The CEO recorded a decision.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The CEO did not record a decision.')
    }
  }
  return (
    <section className="panel">
      <h2>Board of Executives</h2>
      <p>CEO: AI only. No human can take this seat.</p>
      <p>Ownership confidence {career.boardConfidence ?? 70}</p>
      <div className="confidence-meter" aria-hidden="true">
        <span style={{ width: `${career.boardConfidence ?? 70}%` }} />
      </div>
      <p>Team cash {formatMoney(teamCash)}</p>
      <p>Approved transfer budget {formatMoney(career.transferBudgetCents)}</p>
      <p>Weekly wage budget {formatMoney(career.wageBudgetWeeklyCents)}</p>
      {allowed ? (
        <div className="slot-row">
          <button type="button" onClick={() => void ask('budget', Math.floor(career.wageBudgetWeeklyCents * 0.1))}>
            Ask for a 10% wage budget increase
          </button>
          <button type="button" onClick={() => void ask('cash_injection', 50_000_000)}>
            Ask for a $500,000.00 cash injection
          </button>
        </div>
      ) : (
        <p className="money-note">This role can read the board and cannot request club money.</p>
      )}
      {note ? <p>{note}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {decisions.length === 0 ? <p className="money-note">No CEO decision is saved yet.</p> : null}
      {decisions.map((decision) => (
        <div className="roster-person" key={decision.id}>
          <span>
            {decision.createdOn} · {decision.kind} · {decision.status}
          </span>
          <span>{decision.note}</span>
        </div>
      ))}
    </section>
  )
}

function BankApp({
  career,
  finance,
  teamCash,
  payments,
}: {
  career: Career
  finance: Finance | null
  teamCash: number
  payments: PaymentRecord[]
}) {
  const personal = (finance?.accounts ?? []).filter((account) => account.personId).slice().sort((left, right) => right.balanceCents - left.balanceCents)
  const misplaced = (finance?.accounts ?? []).filter(
    (account) => !account.personId && (account.kind === 'player_cash' || account.kind === 'staff_cash') && account.balanceCents !== 0,
  )
  const prize = finance?.accounts.find((account) => account.kind === 'prize_income')?.balanceCents ?? 0
  const scheduled = payments.filter((payment) => payment.status === 'scheduled').reduce((sum, payment) => sum + payment.amountCents, 0)
  return (
    <section className="panel">
      <h2>RL center Bank</h2>
      <div className="account-row">
        <span>Team bank</span>
        <span>{formatMoney(teamCash)}</span>
      </div>
      {personal.map((account) => (
        <div className="account-row" key={account.id}>
          <span>{account.name}</span>
          <span>{formatMoney(account.balanceCents)}</span>
        </div>
      ))}
      {misplaced.map((account) => (
        <div className="account-row" key={account.id}>
          <span>{account.name}</span>
          <span>{formatMoney(account.balanceCents)}</span>
        </div>
      ))}
      {prize !== 0 ? (
        <div className="account-row">
          <span>Championship prize income</span>
          <span>{formatMoney(prize)}</span>
        </div>
      ) : null}
      <div className="account-row">
        <span>Transfer budget</span>
        <span>{formatMoney(career.transferBudgetCents)}</span>
      </div>
      <div className="account-row">
        <span>Scheduled commitments</span>
        <span>{formatMoney(scheduled)}</span>
      </div>
      <p className="money-note">Budget is not cash. A salary is credited to the contracted person, linked by that person's saved id. It is not credited to whoever is controlling the career.</p>
      <h3>Scheduled and completed</h3>
      {payments.length === 0 ? <p>No contract payments are saved.</p> : null}
      {payments.map((payment) => (
        <div className="roster-person" key={payment.id}>
          <span>
            {payment.dueOn ?? 'If earned'} · {payment.personName} · {payment.kind.replaceAll('_', ' ')}
          </span>
          <span>
            {formatMoney(payment.amountCents)} · {payment.status === 'completed' ? 'Completed' : payment.status}
          </span>
        </div>
      ))}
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

