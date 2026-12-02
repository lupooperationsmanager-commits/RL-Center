import { describe, expect, it } from 'vitest'
import {
  addDays,
  attributesAround,
  canEditLineup,
  canPlayMatch,
  canEditPersonRating,
  canSpendClubMoney,
  canUploadPortrait,
  addMonths,
  canOfferContract,
  estimateOvr,
  expectedMonthlyCents,
  initialMenuFocus,
  adjustedAsk,
  chatChoiceEffect,
  developmentGain,
  judgeOffer,
  lanStatus,
  menuAction,
  moveMenuFocus,
  pairChemistry,
  parseCreateCareer,
  sniffImage,
  teamChemistry,
} from './index'

const base = {
  name: 'Gentle Mates',
  role: 'general_manager',
  characterName: 'Lupo',
  country: 'France',
  sheet: '2027 RLCS Kickoff',
  teamId: 'rlcs:gentle-mates',
  seriesLength: 'shortened',
  difficulty: 'professional',
  startingRating: null,
}

describe('menu focus', () => {
  it('moves across the three cards and down to setup', () => {
    let focus = initialMenuFocus()
    expect(menuAction(focus)).toBe('create')
    focus = moveMenuFocus(focus, 'ArrowRight')
    expect(menuAction(focus)).toBe('join')
    focus = moveMenuFocus(focus, 'ArrowRight')
    expect(menuAction(focus)).toBe('editor')
    focus = moveMenuFocus(focus, 'ArrowRight')
    expect(menuAction(focus)).toBe('create')
    focus = moveMenuFocus(focus, 'ArrowDown')
    expect(menuAction(focus)).toBe('setup')
    focus = moveMenuFocus(focus, 'ArrowRight')
    expect(menuAction(focus)).toBe('exit')
    focus = moveMenuFocus(focus, 'ArrowUp')
    expect(menuAction(focus)).toBe('create')
  })
})

describe('parseCreateCareer', () => {
  it('rejects the CEO and any unknown role', () => {
    expect(() => parseCreateCareer({ ...base, role: 'ceo' })).toThrow(/CEO/)
    expect(() => parseCreateCareer({ ...base, role: 'player' })).toThrow(/CEO/)
  })

  it('stores no playing rating for a general manager', () => {
    const parsed = parseCreateCareer({ ...base, startingRating: 99 })
    expect(parsed.startingRating).toBeNull()
    expect(parsed.role).toBe('general_manager')
  })

  it('requires an integer rating from 0 to 100 for playing roles', () => {
    expect(
      parseCreateCareer({ ...base, role: 'road_to_champion', startingRating: 0 }).startingRating,
    ).toBe(0)
    expect(
      parseCreateCareer({ ...base, role: 'gm_player', startingRating: 100 }).startingRating,
    ).toBe(100)
    expect(() =>
      parseCreateCareer({ ...base, role: 'road_to_champion', startingRating: 101 }),
    ).toThrow(/0 to 100/)
    expect(() =>
      parseCreateCareer({ ...base, role: 'road_to_champion', startingRating: null }),
    ).toThrow(/0 to 100/)
  })
})

describe('rl center ratings', () => {
  it('keeps unofficial estimates inside 0-100 and stable for a name', () => {
    expect(estimateOvr('zen')).toBe(estimateOvr('zen'))
    expect(estimateOvr('zen')).toBeGreaterThanOrEqual(78)
    expect(estimateOvr('zen')).toBeLessThanOrEqual(92)
    const attributes = attributesAround('zen', 80)
    expect(Object.keys(attributes)).toHaveLength(24)
    expect(Object.values(attributes).every((value) => value >= 0 && value <= 100)).toBe(true)
  })

  it('scores chemistry from the seven playstyles only', () => {
    expect(pairChemistry('striker', 'playmaker')).toBe(86)
    expect(teamChemistry(['striker', 'playmaker', 'defensive_anchor'])).toBeGreaterThan(60)
    expect(teamChemistry(['striker'])).toBeNull()
  })

  it('blocks club spending and lineup edits for a player-only career', () => {
    expect(canSpendClubMoney('road_to_champion')).toBe(false)
    expect(canSpendClubMoney('head_coach')).toBe(false)
    expect(canSpendClubMoney('general_manager')).toBe(true)
    expect(canEditLineup('road_to_champion')).toBe(false)
    expect(canEditLineup('head_coach')).toBe(true)
    expect(canEditPersonRating('road_to_champion', false)).toBe(false)
    expect(canEditPersonRating('road_to_champion', true)).toBe(true)
    expect(canUploadPortrait('road_to_champion', false)).toBe(false)
    expect(canPlayMatch('road_to_champion')).toBe(true)
    expect(canPlayMatch('gm_player')).toBe(true)
    expect(canPlayMatch('general_manager')).toBe(false)
    expect(canPlayMatch('head_coach')).toBe(false)
    expect(lanStatus(true).status).toBe('not_verified')
    expect(lanStatus(true).detail).toMatch(/shared public IP/)
  })

  it('judges a contract from the ask and keeps months on the calendar', () => {
    const ask = expectedMonthlyCents(80, 90)
    expect(judgeOffer(ask, ask)).toBe('accept')
    expect(judgeOffer(ask, Math.round(ask * 0.8))).toBe('counter')
    expect(judgeOffer(ask, Math.round(ask * 0.5))).toBe('reject')
    expect(addMonths('2026-12-01', 0)).toBe('2026-12-01')
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01')
    const raised = adjustedAsk(ask, { ambition: 80, loyalty: 40 })
    expect(judgeOffer(raised, ask)).toBe('accept')
    expect(judgeOffer(raised, Math.round(ask * 0.8))).toBe('counter')
    expect(developmentGain(80)).toBe(2)
    expect(developmentGain(79)).toBe(1)
    expect(chatChoiceEffect('promise_start', { professionalism: 40 }).moraleDelta).toBe(8)
    expect(chatChoiceEffect('bench_this_week', { professionalism: 80 }).moraleDelta).toBe(-2)
    expect(chatChoiceEffect('decide_later', { professionalism: 80 }).relationshipDelta).toBe(-8)
    expect(canOfferContract('general_manager')).toBe(true)
    expect(canOfferContract('road_to_champion')).toBe(false)
    expect(canOfferContract('head_coach')).toBe(false)
  })

  it('accepts png bytes and rejects a short file', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(sniffImage(png)).toBe('png')
    expect(sniffImage(new Uint8Array([1, 2, 3]))).toBeNull()
  })
})

describe('addDays', () => {
  it('crosses month boundaries in UTC', () => {
    expect(addDays('2026-12-01', 36)).toBe('2027-01-06')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
