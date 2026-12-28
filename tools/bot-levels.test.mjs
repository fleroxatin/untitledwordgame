import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Match,defaults,levels,levelOrder} from '../game.js'
import {lex,changeEntry,removeEntries} from '../dictionary.js'

function setup(label){
 const bot={id:'bot1',bot:levels.indexOf(label)}
 const game=new Match({...defaults,mode:'word_battle'},[bot],()=>{})
 game.s.topic='Test'
 game.used=new Set()
 game.due=new Map()
 return {bot,game}
}

test('new difficulties do not renumber older bots',()=>{
 assert.deepEqual(levels.slice(4,8),['Ultra','Apex','Infinite','Spectator'])
 assert.deepEqual(levelOrder.map(i=>levels[i]),['New','Beginner','Average','Pro','Elite','Ultra','Apex','Infinite','Omnipotent','Spectator'])
})

test('Elite rolls a strict 45 or 100 cap once per turn, including retries',t=>{
 const {bot,game}=setup('Elite')
 const words=[44,45,99,100].map(n=>'a'.repeat(n))
 for(const w of words)changeEntry(w,['Test'],[])
 try{
  const roll=t.mock.method(Math,'random',()=>.79999)
  game.schedule(bot,5)
  assert.equal(game.due.get(bot.id),5)
  assert.equal(game.pick(bot),words[0])
  game.used.add(words[0])
  roll.mock.mockImplementation(()=>.8)
  assert.equal(game.pick(bot),null)
  game.schedule(bot,10)
  game.used.add(words[1])
  assert.equal(game.pick(bot),words[2])
  game.used.add(words[2])
  assert.equal(game.pick(bot),null)
 }finally{removeEntries(words)}
})

test('Omnipotent counts letters only and never falls back to short or used words',()=>{
 const {bot,game}=setup('Omnipotent')
 const words=['apple','a'.repeat(1000),'a'.repeat(1000)+'99','a'.repeat(1001)]
 for(const w of words)changeEntry(w,['Test'],[])
 try{
  game.schedule(bot,5)
  assert.equal(game.due.get(bot.id),5)
  assert.equal(game.pick(bot),words[3])
  game.s.topic='Other'
  assert.equal(game.pick(bot),null)
  game.s.cfg.mode='normal'
  game.s.req='b'
  assert.equal(game.pick(bot),null)
  game.s.req='a'
  assert.equal(game.pick(bot),words[3])
  game.used.add(words[3])
  assert.equal(game.pick(bot),null)
 }finally{removeEntries(words)}
 assert.equal(lex.giants.size,0)
})

test('long-word pool covers the compressed Chemistry dictionary leaders',()=>{
 const read=name=>JSON.parse(gunzipSync(readFileSync(new URL('../'+name+'.gz',import.meta.url))))
 const words=read('giants')
 assert.ok(words.length>0)
 assert.ok(words.every(w=>w.replace(/[^a-z]/g,'').length>1000))
 assert.deepEqual(words.sort(),read('letter-index').Chemistry.length[0].filter(w=>w.length>1000).sort())
})
