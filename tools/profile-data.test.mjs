import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ProfileData} from '../profile-data.js'

const remote={identity:'account:test',xp:100,picture:null,games:[],gameCount:0}
const picture='data:image/webp;base64,AAAA'
const row={game:'old',mode:'Word Chain',score:200,date:'11/10/2026'}
function storage(values={}){
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{...values,removeItem(k){delete this[k]}}})
}
test('migrate browser-only XP, avatar and history without a second XP award',async()=>{
 storage({'uwgPicture:account:test':picture,'uwgXP:account:test':'200','uwgGames:account:test':JSON.stringify([row])})
 const p=new ProfileData(remote)
 assert.equal(p.total,1)
 assert.equal(p.xp,200)
 assert.equal(p.addGame(row.game,row.mode,row.score),false)
 await p.sync({...remote},async data=>{
  assert.equal(data.picture,picture)
  assert.equal(data.games.length,1)
  assert.equal(data.xp,200)
  return {xp:200,gameCount:1}
 })
 const next=new ProfileData({...remote,picture:'',xp:200,games:p.games,gameCount:1})
 assert.equal(next.picture,'')
 assert.equal(next.pending.size,0)
 assert.equal(new ProfileData({...remote,identity:'account:other'}).total,0)
})
test('failed saves survive reload and can be retried after the last 50 games change',async()=>{
 storage()
 const first=new ProfileData(remote)
 first.addGame('other','All words',0)
 first.setPicture(picture)
 await assert.rejects(first.sync(remote,async()=>{throw Error('offline')}))
 const cloud={...remote,games:Array.from({length:50},(_,i)=>({...row,game:String(i),played:Date.now()+100+i})),gameCount:75}
 const again=new ProfileData(cloud)
 assert.equal(again.games.length,50)
 const retry=new ProfileData(cloud)
 assert.equal(retry.total,76)
 await retry.sync(cloud,async data=>{
  assert.equal(data.picture,picture)
  assert.deepEqual(data.games.map(g=>g.game),['other'])
  return {xp:100,gameCount:76}
 })
 assert.equal(retry.pending.size,0)
})
test('edits during a save are not cleared by the previous response',async()=>{
 storage()
 const p=new ProfileData(remote),calls=[]
 p.setPicture(picture)
 await p.sync({...remote},async data=>{
  calls.push(data.picture)
  if(calls.length===1){
   p.setPicture('')
   p.addGame('new','369',25)
  }
  return {xp:data.xp,gameCount:data.games.length}
 })
 assert.deepEqual(calls,[picture,''])
 assert.equal(p.total,1)
 assert.equal(p.xp,125)
})
