import type { DatabaseSync } from 'node:sqlite'
import { hashName, type SeriesLength } from '@rl-center/domain'

export type Game = { us: number; them: number; source: 'rocket_league' | 'simulated' }

export function formatFor(format: SeriesLength, round: string) {
  switch (format) {
    case 'quick': return round === 'group' ? 1 : 3
    case 'shortened': return round === 'group' ? 3 : 5
    case 'authentic': return round === 'group' ? 5 : 7
  }
}

export function tally(games: Game[], bestOf: number) {
  const target = Math.ceil(bestOf / 2)
  let us = 0
  let them = 0
  for (const game of games) {
    if (us === target || them === target) throw new Error('Series already decided.')
    if (![game.us, game.them].every(n => Number.isSafeInteger(n) && n >= 0) || game.us === game.them)
      throw new Error('Finish overtime before recording a game.')
    if (game.us > game.them) us++
    else them++
  }
  return { us, them, finished: us === target || them === target }
}

// Deterministic goal sampling with extra time on a tie. These are simulation ratings.
export function decideGame(seed: string, edge: number, pace = 1): Game {
  const bounded = Math.max(-38, Math.min(38, edge))
  const roll = (i: number) => hashName(String(i) + ':' + seed) / 4294967296
  let us = 0
  let them = 0
  for (let i = 0; i < 14; i++) {
    if (roll(i * 2) > 0.37 * pace) continue
    if (roll(i * 2 + 1) < 0.5 + bounded / 120) us++
    else them++
  }
  if (us === them) {
    if (roll(50) < 0.5 + bounded / 120) us++
    else them++
  }
  return { us, them, source: 'simulated' }
}

export function gamesFor(db: DatabaseSync, id: string): Game[] {
  return db.prepare('SELECT us, them, source FROM series_games WHERE fixture_id = ? ORDER BY game_number').all(id) as Game[]
}

export function addGame(db: DatabaseSync, id: string, game: Game, bestOf: number) {
  const games = [...gamesFor(db,id),game]
  const score = tally(games,bestOf)
  db.prepare('INSERT INTO series_games (fixture_id,game_number,us,them,source) VALUES (?,?,?,?,?)')
    .run(id,games.length,game.us,game.them,game.source)
  const source = games.every(g=>g.source === game.source) ? game.source : 'mixed'
  const left = bestOf === 1 ? game.us : score.us
  const right = bestOf === 1 ? game.them : score.them
  const updated = db.prepare("UPDATE fixtures SET status=?,your_score=?,opponent_score=?,result_source=? WHERE id=? AND status='scheduled'")
    .run(score.finished ? 'simulated':'scheduled',left,right,source,id)
  if (!updated.changes) throw new Error('That fixture is no longer open.')
  return { ...score, left, right, source, games }
}
