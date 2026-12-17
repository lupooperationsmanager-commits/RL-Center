import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createCareer,openDatabase,listFixtures,listPeople,listStandings,listSeasons,listTrophies,rolloverSeason,simulateNextFixture,ledgerBalances,setStarter, getCareer, type RosterTeam } from '@rl-center/database'
import { addGame,formatFor,tally,decideGame } from '../packages/database/src/series'
import { rlbotMatchPlan } from '@rl-center/bridge-protocol'
const teams:RosterTeam[]=JSON.parse(readFileSync('data/seed/rosters.json','utf8')).entries
const na=teams.filter(t=>t.sheet==='2027 RLCS Kickoff'&&t.region==='NA')
const input={name:'North America',characterName:'Trial',sheet:na[0].sheet,teamId:na[0].teamId,role:'road_to_champion',country:'United States',startingRating:68,seriesLength:'quick',difficulty:'ultimate'}
function tour(seriesLength='quick') {
  const db=openDatabase(':memory:')
  const career=createCareer(db,{...input,seriesLength},na[0],undefined,na.slice(1),{tour:true})
  return {db,id:career.id}
}
it('starts the created player in the active three and leaves all imported players on file',()=>{
  const {db,id}=tour()
  const people=listPeople(db,id)
  const player=people.find(p=>p.kind==='created')!
  expect(player.ovr).toBe(68)
  expect(player.starterSlot).toBe(2)
  expect(people.filter(p=>p.kind==='imported')).toHaveLength(na[0].players.length)
  setStarter(db,id,player.id,1)
  expect(listPeople(db,id).filter(p=>p.starterSlot!==null)).toHaveLength(3)
  expect(()=>setStarter(db,id,people[0].id,0)).toThrow(/lineup/)
  expect(()=>createCareer(db,{...input,characterName:na[0].players[0]},na[0],undefined,na.slice(1),{tour:true})).toThrow(/unique/)
  db.close()
})
it('keeps first-to targets and refuses unfinished overtime or a redundant game',()=>{
  expect(formatFor('quick','group')).toBe(1)
  expect(formatFor('quick','semi')).toBe(3)
  expect(formatFor('shortened','group')).toBe(3)
  expect(formatFor('authentic','final')).toBe(7)
  const game={us:3,them:1,source:'simulated' as const}
  expect(tally([game],3).finished).toBe(false)
  expect(tally([game,game],3).finished).toBe(true)
  expect(()=>tally([game,game,game],3)).toThrow(/decided/)
  expect(()=>tally([{...game,us:1}],1)).toThrow(/overtime/)
})
it('settles a partial series only once and keeps provenance visible',()=>{
  const {db,id}=tour('shortened')
  const first=listFixtures(db,id)[0]
  const partial=addGame(db,first.id,{us:2,them:1,source:'rocket_league'},3)
  expect(partial.finished).toBe(false)
  expect(listStandings(db,id).every(t=>t.played===0)).toBe(true)
  const finished=simulateNextFixture(db,id)
  expect(finished.resultSource).toBe('mixed')
  expect(finished.games[0].us).toBe(2)
  expect(listStandings(db,id).find(t=>t.teamId===input.teamId)?.played).toBe(1)
  expect(()=>addGame(db,first.id,{us:0,them:2,source:'simulated'},3)).toThrow()
  db.close()
})
it('plays ten seasons with fresh brackets and a balanced ledger',()=>{
  const {db,id}=tour('authentic')
  let totalGames=0
  for(let season=1;season<=10;season++) {
    for(let i=0;i<16 && listFixtures(db,id).some(f=>f.status==='scheduled');i++) {
      const f=simulateNextFixture(db,id)
      if ((f.homeTeamId??input.teamId)===input.teamId) {
        totalGames+=f.games.length
        expect(f.games.length).toBeLessThanOrEqual(f.bestOf)
        expect(Math.max(f.yourScore!,f.opponentScore!)).toBe(Math.ceil(f.bestOf/2))
        expect(f.games.every(g=>g.us!==g.them)).toBe(true)
      }
    }
    expect(listPeople(db,id).find(p=>p.kind==='created')?.games).toBe(totalGames)
    const final=listFixtures(db,id).filter(f=>f.round==='final')
    expect(final).toHaveLength(1)
    const winner = final[0].yourScore!>final[0].opponentScore! ? final[0].homeTeamId : final[0].opponentTeamId
    expect(listSeasons(db,id).find(s=>s.status==='active')?.championTeamId).toBe(winner)
    expect(listTrophies(db,id)).toHaveLength(season)
    expect(ledgerBalances(db).debitCents).toEqual(ledgerBalances(db).creditCents)
    expect(getCareer(db,id)!.currentDay>='2026-12-04').toBe(true)
    rolloverSeason(db,id)
    expect(listFixtures(db,id).every(f=>f.status==='scheduled' && !f.games.length)).toBe(true)
  }
  db.close()
})
it('uses the same simulation seed and still rewards the stronger team across 1000 games',()=>{
  let stronger=0, weaker=0
  for (let i=0;i<1000;i++){
    const a=decideGame(i+'',18), b=decideGame(i+'',-18)
    if(a.us>a.them) stronger++
    if(b.us>b.them) weaker++
    if(i===0) expect(a).toEqual(decideGame(i+'',18))
  }
  expect(stronger).toBeGreaterThan(weaker)
})
it('prepares one human, five built-in bots and no custom agent commands',()=>{
  const plan={difficulty:'ultimate',launcher:'epic' as const,playerName:'Test "P"',teammates:['A','B'],opponents:['C','D','E']}
  const result=rlbotMatchPlan(plan)
  expect(result.skill).toBe('Allstar')
  expect(result.toml.match(/type = "Psyonix"/g)).toHaveLength(5)
  expect(result.toml.match(/type = "Human"/g)).toHaveLength(1)
  expect(result.toml).toContain('auto_start_agents = false')
  expect(result.toml).not.toContain('run_command')
  expect(()=>rlbotMatchPlan({...plan,playerName:'P\n[[scripts]]'})).toThrow()
  expect(()=>rlbotMatchPlan({...plan,opponents:['A','D','E']})).toThrow()
})
