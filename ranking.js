import {localData} from './storage.js'
import {esc} from './effects.js'
import {signedIn,saveProfile} from './account.js?v=profiles'

const endpoint='https://uwg-rankings.russet-sugar-9640.chatgpt.site/players'
const base64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)))
let identity,pending,lastSent
async function profile(){
 let pair=await localData('rankKey')
 if(!pair){
  const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
  pair=await localData('rankKey',key,true)
 }
 return {key:base64(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:pair.privateKey}
}
export function syncRank({name,xp}){
 if(signedIn())return saveProfile()
 if(location.origin!=='https://fleroxatin.github.io')return
 const state=JSON.stringify([name,xp])
 if(state===lastSent)return pending
 lastSent=state
 const revision=Date.now()
 pending=(async()=>{
  const {key,privateKey}=await (identity??=profile())
  const body=new TextEncoder().encode(JSON.stringify(['uwg-ranking-v1',key,name,xp,revision]))
  const signature=base64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,body))
  const r=await fetch(endpoint,{method:'POST',body:JSON.stringify({key,name,xp,revision,signature}),credentials:'omit',keepalive:true,signal:AbortSignal.timeout(9000)})
  if(!r.ok)throw Error()
 })().catch(()=>{lastSent=null})
 return pending
}
async function loadPage(page){
 const r=await fetch(endpoint+'?page='+page,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)})
 if(!r.ok)throw Error()
 return r.json()
}
let cachedRank
export function developerRank({name,xp}){
 if(cachedRank?.name===name&&cachedRank.xp===xp&&cachedRank.until>Date.now())return cachedRank.result
 const result=(async()=>{
  for(let page=0;;page++){
   const {total,players}=await loadPage(page)
   const i=players.findIndex(p=>p.gm&&!p.guest&&p.name===name)
   if(i>=0)return page*100+i+1
   if(!players.length||(page+1)*100>=total||players.at(-1).xp<xp)return null
  }
 })().catch(()=>null)
 cachedRank={name,xp,result,until:Date.now()+60000}
 return result
}
export function ranking({popup,icon},me){
 popup('Ranking','<section id="ranking"><div class="rankTools"><strong>All players</strong><button class="plain" title="Refresh ranking" aria-label="Refresh ranking">'+icon('RefreshCw')+'</button></div><div class="rankList" aria-live="polite"></div><div class="pages" hidden><button>Previous</button><span></span><button>Next</button></div></section>')
 const root=document.querySelector('#ranking'),list=root.querySelector('.rankList'),pages=root.querySelector('.pages')
 const prev=pages.firstChild,next=pages.lastChild
 let page=0
 async function render(){
  pages.hidden=true
  list.textContent='Loading rankings...'
  const refresh=root.querySelector('.plain')
  refresh.disabled=true
  try{
   await syncRank(me)
   const {total,players}=await loadPage(page)
   root.querySelector('strong').textContent='All players ('+total.toLocaleString('en-US')+')'
   list.innerHTML=players.map((p,i)=>'<div class="rankRow"><b>#'+(page*100+i+1)+'</b>'+(p.gm?'<span class="level gm">DEV</span>':'<span class="level">Lv. '+Math.floor(p.xp/250)+'</span>')+'<strong>'+esc(p.name)+(p.guest?' <small>Guest</small>':'')+'</strong><span>'+Number(p.xp).toLocaleString('en-US')+' XP</span></div>').join('')||'No ranked players yet.'
   list.scrollTop=0
   pages.hidden=total<=100
   pages.querySelector('span').textContent=(page+1)+' / '+Math.ceil(total/100)
   prev.disabled=!page;next.disabled=(page+1)*100>=total
  }catch{list.textContent='Rankings unavailable. Please try again.'}
  refresh.disabled=false
 }
 prev.onclick=()=>{page--;render()}
 next.onclick=()=>{page++;render()}
 root.querySelector('.plain').onclick=render
 render()
}
