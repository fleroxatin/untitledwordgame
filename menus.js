import {has,wordKey,expandWord} from './dictionary.js'
import {meaning} from './meanings.js?v=english-senses'
import {modes,order,missionRules} from './game.js?v=single-words'
import {rooms} from './network.js?v=online-lobby'
import {esc} from './effects.js'
import {unlocked} from './admin.js'
import {showWordInfo} from './word-info.js'

const $=q=>document.querySelector(q)
const rules=[...missionRules,['human','No bots'],['recent','Exclude last room']]
let recount
export function refreshQuick(){
 if($('#quickJoin'))recount()
}

export function quick({popup,join,option,code}){
 popup('Quick join','<form id="quickJoin">'+
  '<label class="modeRow">Game mode<select name="mode">'+option('','Any mode',null)+order.map(m=>option(m,modes[m],'normal')).join('')+'</select></label>'+
  '<div class="ruleRow"><span>Special rules</span><div>'+rules.map(([key,label])=>'<label><input type="checkbox" name="'+key+'">'+label+'</label>').join('')+'</div></div>'+
  '<output aria-live="polite"></output><div class="dialogActions"><button type="button" id="byCode">Room code</button><button type="submit">Confirm</button></div></form>')
 const form=$('#quickJoin'),f=form.elements
 const choices=()=>Array.from(rooms).filter(([key,r])=>!r.locked&&!r.playing&&r.count<r.capacity&&
  (!f.mode.value||r.mode===f.mode.value)&&rules.every(([flag])=>!f[flag].checked||
    (flag==='human'?!r.bots:flag==='recent'?key!==sessionStorage.uwgLastRoom:r[flag])))
 recount=()=>{
  const count=choices().length
  form.querySelector('output').textContent='Matching rooms: '+count
  form.querySelector('button[type=submit]').disabled=!count
 }
 form.onchange=e=>{
  if(e.target.checked){
   if(e.target===f.short)f.long.checked=false
   if(e.target===f.long)f.short.checked=false
  }
  recount()
 }
 $('#byCode').onclick=()=>code()
 form.onsubmit=e=>{
  e.preventDefault()
  const matches=choices()
  if(!matches.length)return recount()
  $('dialog').close()
  join(matches[Math.floor(Math.random()*matches.length)][0])
 }
 recount()
}

const saved=()=>[...new Set(JSON.parse(localStorage.uwgWordbook||'[]').map(wordKey))]
function save(words){localStorage.uwgWordbook=JSON.stringify(words)}
export function dictionary(ui,initial=''){
 const {popup,icon}=ui
 popup('Dictionary','<form id="dict">'+
 '<label for="query">Search word</label><input id="query" type="search" autocomplete="off" maxlength="1500" required>'+
 '<div id="defs" aria-live="polite"></div><div class="wordInfo"></div><div class="dialogActions"><button type="button" id="bookmark" hidden></button><button type="submit">Search</button></div></form>')
 const form=$('#dict'),box=$('#query'),defs=$('#defs'),mark=$('#bookmark')
 const info=form.querySelector('.wordInfo')
 const updateMark=w=>{
  const added=saved().includes(w)
  mark.innerHTML=icon(added?'BookmarkCheck':'Bookmark')+(added?'Saved':'Save word')
  mark.setAttribute('aria-pressed',String(added))
  mark.title=added?'Remove from wordbook':'Save to wordbook'
 }
 let query=0
 const lookup=async()=>{
  const request=++query
  const w=wordKey(box.value)
  box.value=w
  mark.hidden=!has(w)
  showWordInfo(info,unlocked()&&!mark.hidden?w:'')
  defs.innerHTML=has(w)?meaning(w)||esc(w):w?'No matching word.':''
  defs.scrollTop=0
  updateMark(w)
  const more=has(w)&&expandWord(w)
  if(!more){defs.removeAttribute('aria-busy');return}
  defs.setAttribute('aria-busy','true')
  try{
   if(await more&&request===query&&form.isConnected)defs.innerHTML=meaning(w)||esc(w)
  }catch{
   if(request===query)defs.insertAdjacentHTML('beforeend','<em>Additional definitions unavailable. Search again to retry.</em>')
  }finally{if(request===query)defs.removeAttribute('aria-busy')}
 }
 mark.onclick=()=>{
  const w=wordKey(box.value),list=saved()
  if(!has(w))return
  save(list.includes(w)?list.filter(x=>x!==w):[w,...list])
  updateMark(w)
 }
 box.oninput=()=>{query++;mark.hidden=true;info.replaceChildren();defs.textContent='';defs.removeAttribute('aria-busy')}
 form.onsubmit=e=>{e.preventDefault();lookup()}
 if(initial){box.value=initial;lookup()}
}
export function wordbook(ui){
 const {popup,icon}=ui
 popup('Wordbook','<section id="wordbook"><div class="bookSearch"><input type="search" aria-label="Filter saved words" placeholder="Filter saved words"><button type="button">'+icon('Search')+'Dictionary</button></div><div id="savedWords"></div></section>')
 const search=$('#wordbook input'),list=$('#savedWords')
 const render=()=>{
  const query=wordKey(search.value)
  const words=saved().filter(w=>w.includes(query))
  list.innerHTML=words.map((w,i)=>'<article><div><button class="bookWord" data-open="'+i+'">'+esc(w)+'</button><button class="plain" data-delete="'+i+'" title="Remove from wordbook" aria-label="Remove '+esc(w)+'">'+icon('Trash2')+'</button></div><div class="bookMeaning">'+meaning(w)+'</div></article>').join('')||'<p>'+(search.value?'No matching words.':'No saved words yet.')+'</p>'
  list.querySelectorAll('.bookMeaning').forEach((row,i)=>{
   expandWord(words[i])?.then(changed=>{
    if(changed&&row.isConnected)row.innerHTML=meaning(words[i])
   }).catch(()=>{})
  })
  list.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   if(b.dataset.open!=null)return dictionary(ui,words[b.dataset.open])
   save(saved().filter(x=>x!==words[b.dataset.delete]))
   render()
  }
 }
 search.oninput=render
 $('.bookSearch button').onclick=()=>dictionary(ui,search.value)
 render()
}
