import { useCallback, useEffect, useState } from 'react'
import { initialMenuFocus, menuAction, moveMenuFocus, type MenuFocus } from '@rl-center/domain'
import { api, type Bootstrap, type Career } from './api'
import type { DesktopAppId } from './branding'
import { CreateCareerScreen } from './screens/CreateCareerScreen'
import { DesktopScreen } from './screens/DesktopScreen'
import { EditorScreen } from './screens/EditorScreen'
import { JoinCareerScreen } from './screens/JoinCareerScreen'
import { MainMenuScreen } from './screens/MainMenuScreen'
import { SetupScreen } from './screens/SetupScreen'
import { SignInScreen } from './screens/SignInScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'

type Screen =
  | { id: 'welcome' }
  | { id: 'menu' }
  | { id: 'create' }
  | { id: 'join' }
  | { id: 'editor'; focusClubId?: string }
  | { id: 'setup' }
  | { id: 'signin'; careerId: string }
  | { id: 'desktop'; careerId: string; app: DesktopAppId | null }
  | { id: 'quit' }

const APP_IDS = new Set<DesktopAppId>(['home', 'squad', 'news', 'chats', 'board', 'bank', 'setup'])

export function App() {
  const [screen, setScreen] = useState<Screen>({ id: 'welcome' })
  const [boot, setBoot] = useState<Bootstrap | null>(null)
  const [careers, setCareers] = useState<Career[]>([])
  const [focus, setFocus] = useState<MenuFocus>(initialMenuFocus())
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const next = await api().listCareers()
    setCareers(next)
    return next
  }, [])

  useEffect(() => {
    if (!window.rlCenter) {
      setError('Open RL center in Electron. This page has no career database.')
      return
    }
    void api()
      .bootstrap()
      .then(setBoot)
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Startup failed.'))
    void refresh().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Saves could not be read.'))
  }, [refresh])

  useEffect(() => {
    window.__rlCenterTest = {
      go(target) {
        if (target === 'welcome') setScreen({ id: 'welcome' })
        if (target === 'menu') setScreen({ id: 'menu' })
        if (target === 'create') setScreen({ id: 'create' })
        if (target === 'join') setScreen({ id: 'join' })
        if (target === 'editor') setScreen({ id: 'editor' })
        if (target === 'setup') setScreen({ id: 'setup' })
      },
      async createSampleCareer() {
        const career = await api().createCareer({
          name: 'Gentle Mates',
          role: 'road_to_champion',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: 'rlcs:gentle-mates',
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: 60,
        })
        await refresh()
        return career.id
      },
      openCareer(careerId) {
        setScreen({ id: 'desktop', careerId, app: null })
      },
      openApp(app) {
        if (!APP_IDS.has(app as DesktopAppId)) return
        setScreen((current) =>
          current.id === 'desktop' ? { ...current, app: app as DesktopAppId } : current,
        )
      },
      async openBankDemo() {
        const career = await api().createCareer({
          name: 'Payroll',
          role: 'general_manager',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: 'rlcs:gentle-mates',
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: null,
        })
        const people = await api().listPeople(career.id)
        const zen = people.find((person) => person.displayName === 'zen')
        if (!zen) throw new Error('zen was not in the saved roster.')
        await api().offerContract(career.id, zen.id, {
          months: 6,
          monthlySalaryCents: 5_000_000,
          signingBonusCents: 500_000,
          transferFeeCents: 400_000,
          performanceBonusCents: 100_000,
          championshipBonusCents: 250_000,
        })
        await api().advanceDay(career.id)
        await api().simulateFixture(career.id)
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'bank' })
      },
      async finishSeason() {
        const careers = await api().listCareers()
        const career = careers.find((item) => item.name === 'Payroll')
        if (!career) throw new Error('Payroll career is missing.')
        const people = await api().listPeople(career.id)
        for (const person of people.filter((item) => item.starterSlot !== null)) {
          await api().setOvr(career.id, person.id, 96)
        }
        for (let step = 0; step < 24; step += 1) {
          const trophies = await api().listTrophies(career.id)
          if (trophies.length > 0) break
          await api().simulateFixture(career.id)
        }
        const trophies = await api().listTrophies(career.id)
        if (trophies.length === 0) throw new Error('The simulated season did not crown a champion.')
        await api().rolloverSeason(career.id)
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'home' })
      },
      async openEditorDemo() {
        const canvas = document.createElement('canvas')
        canvas.width = 96
        canvas.height = 96
        const context = canvas.getContext('2d')
        if (!context) throw new Error('The portrait canvas is unavailable.')
        context.fillStyle = '#1d4e89'
        context.fillRect(0, 0, 96, 96)
        context.fillStyle = '#f4f7fb'
        context.font = 'bold 42px sans-serif'
        context.fillText('KI', 18, 60)
        const club = await api().createEditorClub({
          name: 'Northline',
          abbreviation: 'NL',
          region: 'EU',
          league: 'RLCS',
          sheet: '2027 RLCS Kickoff',
          cashCents: 300_000_000,
          worthCents: 450_000_000,
        })
        const player = await api().createEditorPlayer({
          clubId: club.id,
          displayName: 'Kite',
          country: 'France',
          ovr: 88,
          potential: 94,
          playstyle: 'striker',
          availability: 'active',
        })
        await api().createEditorPlayer({
          clubId: club.id,
          displayName: 'Puck',
          country: 'France',
          ovr: 76,
          potential: 84,
          playstyle: 'support',
          availability: 'active',
        })
        await api().createEditorPlayer({
          clubId: club.id,
          displayName: 'Reed',
          country: 'France',
          ovr: 74,
          potential: 82,
          playstyle: 'defensive_anchor',
          availability: 'active',
        })
        await api().setEditorPortrait(player.id, canvas.toDataURL('image/png'))
        setScreen({ id: 'editor', focusClubId: club.id })
      },
      async openEditorCareer() {
        const clubs = await api().listEditorClubs()
        const club = clubs.find((item) => item.name === 'Northline' && item.status === 'active')
        if (!club) throw new Error('Northline was not saved.')
        const career = await api().startEditorCareer(club.id)
        for (let step = 0; step < 24; step += 1) {
          const trophies = await api().listTrophies(career.id)
          if (trophies.length > 0) break
          await api().simulateFixture(career.id)
        }
        await api().rolloverSeason(career.id)
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'squad' })
      },
      async openTransferDemo() {
        const career = await api().createCareer({
          name: 'Transfer save',
          role: 'general_manager',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: 'rlcs:gentle-mates',
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: null,
        })
        await api().createEditorPlayer({
          clubId: null,
          displayName: 'Sable',
          country: 'France',
          ovr: 80,
          potential: 88,
          playstyle: 'playmaker',
          availability: 'free_agent',
        })
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'squad' })
      },
      async openChatDemo() {
        const career = await api().createCareer({
          name: 'Chat save',
          role: 'general_manager',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: 'rlcs:gentle-mates',
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: null,
        })
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'chats' })
      },
      async openPlayDemo() {
        const career = await api().createCareer({
          name: 'Play save',
          role: 'road_to_champion',
          characterName: 'Lupo',
          country: 'France',
          sheet: '2027 RLCS Kickoff',
          teamId: 'rlcs:gentle-mates',
          seriesLength: 'shortened',
          difficulty: 'professional',
          startingRating: 60,
        })
        const people = await api().listPeople(career.id)
        const created = people.find((person) => person.kind === 'created')
        if (created) await api().setStarter(career.id, created.id, 2)
        await refresh()
        setScreen({ id: 'desktop', careerId: career.id, app: 'home' })
      },
    }
  }, [refresh])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (screen.id === 'welcome') {
        event.preventDefault()
        setScreen({ id: 'menu' })
        return
      }
      if (screen.id === 'quit') {
        if (event.key === 'Escape') setScreen({ id: 'menu' })
        if (event.key === 'Enter') void api().quit()
        return
      }
      if (screen.id !== 'menu') return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        setFocus((current) => moveMenuFocus(current, event.key))
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        choose(menuAction(focus))
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setScreen({ id: 'quit' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, focus])

  function choose(action: 'create' | 'join' | 'editor' | 'setup' | 'exit') {
    if (action === 'exit') setScreen({ id: 'quit' })
    else setScreen({ id: action })
  }

  function openCareer(career: Career) {
    setScreen({ id: 'signin', careerId: career.id })
  }

  const selected = screen.id === 'signin' || screen.id === 'desktop' ? careers.find((career) => career.id === screen.careerId) ?? null : null

  return (
    <>
      {error ? <p className="error">{error}</p> : null}
      {screen.id === 'welcome' ? <WelcomeScreen onStart={() => setScreen({ id: 'menu' })} /> : null}
      {screen.id === 'menu' ? (
        <MainMenuScreen focus={focus} saveCount={careers.length} latest={careers[0] ?? null} onChoose={choose} onFocus={setFocus} />
      ) : null}
      {screen.id === 'create' && boot ? (
        <CreateCareerScreen
          rosters={boot.rosters}
          onBack={() => setScreen({ id: 'menu' })}
          onCreated={(career) => {
            setCareers((current) => [career, ...current.filter((item) => item.id !== career.id)])
            setScreen({ id: 'signin', careerId: career.id })
          }}
        />
      ) : null}
      {screen.id === 'join' ? (
        <JoinCareerScreen
          careers={careers}
          onBack={() => setScreen({ id: 'menu' })}
          onOpen={openCareer}
          onDeleted={() => void refresh()}
        />
      ) : null}
      {screen.id === 'editor' && boot ? (
        <EditorScreen
          careers={careers}
          rosters={boot.rosters}
          focusClubId={screen.focusClubId}
          onBack={() => setScreen({ id: 'menu' })}
          onChanged={() => void refresh()}
          onStartCareer={async (clubId) => {
            const career = await api().startEditorCareer(clubId)
            await refresh()
            setScreen({ id: 'signin', careerId: career.id })
          }}
        />
      ) : null}
      {screen.id === 'setup' && boot ? <SetupScreen userData={boot.userData} onBack={() => setScreen({ id: 'menu' })} /> : null}
      {screen.id === 'signin' && selected ? (
        <SignInScreen
          career={selected}
          onBack={() => setScreen({ id: 'menu' })}
          onEnter={() => setScreen({ id: 'desktop', careerId: selected.id, app: null })}
        />
      ) : null}
      {screen.id === 'desktop' && boot ? (
        <DesktopScreen
          careerId={screen.careerId}
          initialApp={screen.app}
          userData={boot.userData}
          onExit={() => setScreen({ id: 'menu' })}
        />
      ) : null}
      {screen.id === 'quit' ? (
        <div className="modal-back">
          <div className="modal" role="dialog" aria-labelledby="quit-title">
            <h2 id="quit-title">Quit RL center?</h2>
            <p>Saved careers stay in the RL center data folder.</p>
            <button type="button" className="primary" onClick={() => void api().quit()}>
              Quit
            </button>
            <button type="button" className="ghost" onClick={() => setScreen({ id: 'menu' })}>
              Stay
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
