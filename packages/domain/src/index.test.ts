import { describe, expect, it } from 'vitest'
import {
  addDays,
  initialMenuFocus,
  menuAction,
  moveMenuFocus,
  parseCreateCareer,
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

describe('addDays', () => {
  it('crosses month boundaries in UTC', () => {
    expect(addDays('2026-12-01', 36)).toBe('2027-01-06')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})
