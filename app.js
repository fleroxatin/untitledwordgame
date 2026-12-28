import icons from './icons.js'
import * as replay from './replay.js'
import {audioRate} from './audio.js'
import {quick,refreshQuick,dictionary,wordbook} from './menus.js?v=profiles'
import {historyContents} from './meanings.js?v=english-senses'
import {ranking,syncRank,developerRank} from './ranking.js?v=profiles'
import * as admin from './admin.js'
import * as account from './account.js?v=profiles'
import {panel,renderRoom,offlineStorage} from './admin-panel.js?v=profiles'
import * as announcements from './announcements.js'
import {profileArt,disc,editPicture,myPicture,pictureOK,portrait} from './art.js?v=profiles'
import {lex,load,norm,wordKey,range,random,wordCount,expandWord} from './dictionary.js'
import {Match,valid,modes,order,levels,levelOrder,turns,wordReveals,roundLeft,chain,personal,boards,times,defaults,colors,missions,missionRules} from './game.js?v=profiles'
import {net,selfID as id,people,rooms} from './network.js?v=profiles'
import {reset,frame,reveal,fail,esc} from './effects.js'
import {cue,isMuted,toggle,syncMusic,stopAll,introDurations} from './audio.js'
const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog'),input=$('#input')
const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+icons[k].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>'
const btn=(key,text,cls='',tool='',title='')=>'<button type="button" data-act="'+key+'" class="'+cls+'" '+(title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+(tool?icon(tool):'')+text+'</button>'
const option=(v,label,sel,extra='')=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+' '+extra+'>'+esc(label)+'</option>'
localStorage.uwgName||='Player'+random(1000,9999)
let loginError=''
async function loadProfile(){
 const label=$('#loading span'),skip=$('#skip'),retry=$('#retryLogin')
 for(;;){
  try{return await account.resume(id)}
  catch(err){
   if(err.status===401){loginError=err.message;return account.guest()}
   label.textContent='Could not load your account.'
   retry.hidden=false;skip.textContent='Play as guest'
   const again=await new Promise(resolve=>{
    retry.onclick=()=>resolve(true)
    skip.onclick=()=>resolve(false)
   })
   retry.hidden=true;retry.onclick=skip.onclick=null
   skip.textContent='Skip loading';label.textContent='Loading...'
   if(!again)return account.guest()
  }
 }
}
const me={id,...await loadProfile()}
const hasDevAccess=()=>admin.unlocked()||account.owner()
const isDeveloper=p=>(!movie&&p.id===id)?hasDevAccess():!!p.gm
// The match keeps its own seat order for room ownership and turns.
const devFirst=players=>[...players].sort((a,b)=>Number(isDeveloper(b))-Number(isDeveloper(a)))
const lvl=p=>{
 if(isDeveloper(p))return '<span class="level gm">DEV</span>'
 const level=Math.floor(p.xp/250)
 return '<span class="level" style="color:'+['#126e85','#1a7735','#954b09','#873596','#af2459'][Math.floor(level/10)%5]+'">Lv. '+level+'</span>'
}
let game,s,offset=0,secret='',errorTimer,chatMode=false,answer='',view='',lastLog='',clue=-1,watch=null,lastLayout='',botNo=0,ready=false
let movie,historyAt=0
const lobbyChat=[]
const own=()=>!!game
const local=()=>movie?s.players.find(p=>p.id===movie.file.viewer)||s.players[0]:s?.players.find(p=>p.id===id)
const shown=()=>movie||local()?.spec?s.players.find(p=>!p.spec&&p.id===watch)||s.players.find(p=>!p.spec)||local():local()
const clock=()=>movie?movie.file.start+movie.time:Date.now()+offset
const roomNumber=n=>String(n).padStart(3,'0')
const title=()=>!s?'Lobby':(Number.isInteger(s.num)?'['+roomNumber(s.num)+'] ':'')+esc(s.cfg.title)
function nextRoomNumber(){
 const used=new Set([...people.values()].map(p=>p.hostedRoom))
 let n=1
 while(used.has(n))n++
 return n
}
function status(message){
 clearTimeout(errorTimer)
 $('#status').classList.toggle('toast',!!message)
 errorTimer=null
 $('#status').innerHTML='<i></i>'+ (message?esc(message):title()+' <b>·</b> '+(s?modes[s.cfg.mode]+' <b>·</b> '+s.players.length+' / '+s.cfg.capacity+' players':(people.size+1)+' player'+(people.size?'s':'')+' <b>·</b> '+rooms.size+' rooms'))
 if(message)errorTimer=setTimeout(()=>status(),3600)
}
function missionSummary(cfg){
 if(!cfg.mission)return ''
 return [cfg.fixed?'Fixed':'',cfg.double?'Golden':'',cfg.multi?'Multi-mission':'Mission'].filter(Boolean).join(' ')
}
// Only a visible tab on the bottom row can meet either edge of the screen.
function fitCorners(){
 const shell=$('#shell'),edge=$('header').getBoundingClientRect()
 let left=false,right=false
 for(const button of $('#actions').children){
  const r=button.getBoundingClientRect()
  if(!r.width||r.bottom<edge.bottom-.5||r.top>=edge.bottom)continue
  if(r.left<=edge.left+.5&&r.right>edge.left)left=true
  if(r.right>=edge.right-.5&&r.left<edge.right)right=true
 }
 shell.toggleAttribute('data-left-tab',left)
 shell.toggleAttribute('data-right-tab',right)
}
addEventListener('resize',fitCorners)
$('header').addEventListener('scroll',fitCorners)
function headers(){
 requestAnimationFrame(fitCorners)
 $('#account').innerHTML='<strong>'+esc(me.name)+'</strong>'+(!s?btn('account',account.signedIn()?'Account':'Log in','','UserRound'):'')
 $('#shell').className=s?'inroom':'home'
 const adminTab=admin.unlocked()?btn('admin','Admin','adminTab'):''
 if(movie){
  $('#actions').innerHTML=btn('audio','','navicon mute',isMuted()?'VolumeX':'Volume2',isMuted()?'Enable sound':'Mute sound')+btn('dict','Dictionary','dictTab')+btn('saveReplay','Download','downloadTab','Download')+btn('leave','Exit replay','leaveTab')+adminTab
  status()
  return
 }
 const room=s?.phase==='waiting',owner=room&&own()
 const download=(room||s?.phase==='results')&&replay.hasReplay()?btn('saveReplay','Replay','downloadTab roomReplay','','Download replay'):''
 const actions=!s?btn('create','Create room','createTab')+btn('quick','Quick join','quickTab')+btn('book','Wordbook','bookTab')+btn('dict','Dictionary','dictTab')+btn('replays','Replay','historyTab')+btn('rank','Ranking','rankTab'):
  (room?btn('watch',local()?.spec?'Join game':'Spectate','codeTab'):'')+(owner?btn('settings','Room settings','quickTab'):'')+
  btn('dict','Dictionary','dictTab')+(owner?btn('invite','Invite','inviteTab')+btn('add','Add bot','botTab')+btn('start','Start game','startTab'):
  room&&!local()?.spec?btn('ready',local()?.ready?'Not ready':'Ready','startTab'):'')+download+btn('leave','Leave','leaveTab')
 $('#actions').innerHTML=btn('info','','navicon','CircleHelp','Game info')+btn('prefs','','navicon','Wrench','Preferences')+btn('online','','navicon friends','UsersRound','Players')+btn('audio','','navicon mute',isMuted()?'VolumeX':'Volume2',isMuted()?'Enable sound':'Mute sound')+
 actions+adminTab
 status()
}
const readStats=()=>account.profile().games
function syncProfile(){
 const progress=account.profile(),before=progress.total
 syncRank(me)?.then(()=>{
  if(progress!==account.profile()||before===progress.total&&me.xp===progress.xp)return
  me.xp=progress.xp
  if(!s||s.phase==='waiting')renderProfile()
  net.announce()
 }).catch(err=>status(err.message))
}
function changeAccount(profile){
 Object.assign(me,profile)
 claimTab(Date.now())
 lobby()
 net.announce()
 syncProfile()
}
function info(){
 popup('Untitled Word Game','<p>'+wordCount().toLocaleString('en-US')+' words · 23 game modes</p><p>Open English WordNet 2026 Plus, Wiktionary, Wordnik, Webster’s and UWG</p><p><a href="credits.txt" target="_blank">Credits and licenses</a></p>')
}
function prefs(){
 popup('Preferences','<div class="pref">'+(s?'':btn('account',account.signedIn()?'Account':'Log in','','UserRound')+(account.signedIn()?'':btn('profile','Player name','','Pencil'))+btn('picture','Profile picture','','UserRound'))+btn('soundPref',isMuted()?'Enable sound':'Mute sound','','Volume2')+btn('motion',localStorage.uwgCalm==='1'?'Enable screen shake':'Disable screen shake')+
 '<label><input type="checkbox" id="showNoDefinition">Show "No definition available"</label>'+
 (admin.unlocked()?btn('offlineStorage','Offline storage','','BookOpen'):'')+
 (announcements.isHidden()?btn('showAnnouncement','Show announcement'):'')+btn('admin','Admin access','','KeyRound')+'</div>')
 const show=$('#showNoDefinition')
 show.checked=localStorage.uwgNoDefinition==='1'
 show.onchange=()=>{
  localStorage.uwgNoDefinition=show.checked?'1':'0'
  if(s&&view==='play'&&$('#history')){
   delete $('#history').dataset.first
   renderHistory(s.cfg.mode,shown(),boards.includes(s.cfg.mode))
  }
 }
}
function online(){
 popup('Players',devFirst(s?s.players:[me,...people.values()]).map(p=>'<div class="row">'+lvl(p)+'<strong>'+esc(p.name)+'</strong>'+p.xp+' XP</div>').join(''))
}
function historyView(){
 popup('Game history',readStats().map(r=>'<div class="row"><strong>'+esc(r.mode)+'</strong>'+esc(r.date)+' · +'+Number(r.score)+' XP</div>').join('')||'<p>No games played yet.</p>')
}
const ui={popup,icon,option,code,join}
let az=false,playerSort=false
function popup(name,html){
 modal.innerHTML='<div class="modalHead"><h2>'+esc(name)+'</h2>'+btn('close','','plain','X','Close')+'</div>'+html
 modal.showModal()
 modal.querySelector('input:not([type=checkbox])')?.focus()
}
function messages(){
 const chat=s?.chat||lobbyChat,hash=(s?'r':'l')+chat.length+(chat.at(-1)?.text||'')
 if(hash===lastLog)return
 lastLog=hash
 $('#log').innerHTML=chat.map(x=>'<div'+(x.system?' class="system"':'')+'><b>'+esc(x.name)+'</b><span>'+esc(x.text)+'</span><time>'+(x.at?new Date(x.at).toLocaleTimeString('en-US'):'')+'</time></div>').join('')
 $('#log').scrollTop=$('#log').scrollHeight
}
let predict=localStorage.uwgPredict==='1',queued=''
const played=new Set()
const canPredict=()=>s&&chain.includes(s.cfg.mode)&&!movie&&!local()?.spec&&!local()?.lost
const canAnswer=()=>!!s&&!movie&&s.phase!=='waiting'&&!local()?.spec&&s.artist!==id&&!local()?.lost
const restrictClipboard=()=>canAnswer()&&!chatMode&&s.cfg.allowCopyPaste!==true
let answerField=false
function blockTransfer(event){
 if(!restrictClipboard())return
 event.preventDefault()
 status('Copy/paste is off for answers in this room.')
}
for(const type of ['copy','cut','paste','drop'])input.addEventListener(type,blockTransfer)
input.addEventListener('beforeinput',event=>{
 if(/^insertFrom(Paste|Drop|Yank)/.test(event.inputType))blockTransfer(event)
})
function predictionEvent(e){
 if(['GameStart','RoundStart','over','waiting','stopped'].includes(e.type)){queued='';played.clear()}
 if(e.type==='word')played.add(e.w)
 if(!queued||e.type!=='turn'||s.turn!==id)return
 const word=queued
 queued=''
 if(!predict||!canPredict()||!valid(word,s,local(),played))return
 // Wait for this turn's state render, not a timer or another server round trip.
 const round=s.round,room=s.roomId
 queueMicrotask(()=>{
  if(s?.roomId===room&&s.round===round&&s.phase==='play'&&s.turn===id&&!s.hold)send({type:'submit',text:word,predicted:true,round,game:s.game})
 })
}
function controls(){
 const button=$('#predict')
 button.hidden=!(canPredict()&&['start','intro','play'].includes(s.phase))
 button.setAttribute('aria-pressed',String(predict))
 button.title=predict?'Turn off Predict and cancel the queued word':'Queue a valid word for your next turn'
 $('#prediction').textContent=queued?'Queued: '+queued:''
 if(movie){
  $('#footHead strong').innerHTML=icon('Video')+' Replay'
  messages()
  return
 }
 const can=canAnswer()
 // The chat and answer channels share a textbox. Never carry pasted chat into a turn.
 if(!answerField&&restrictClipboard())input.value=''
 answerField=can&&!chatMode
 $('#channel').hidden=!can
 $('#channel').textContent=chatMode?'Word':'Chat'
 $('#footHead strong').innerHTML=icon('MessageCircle')+' Chat'
 input.placeholder=can&&!chatMode?predict&&!button.hidden&&s.phase==='play'&&(s.turn!==id||s.hold)?'Predict a word':'Enter a word':'Type a message'
 messages()
}
function lobby(){
 view='lobby';headers()
 main.className='lobby'
 main.innerHTML='<aside><div class="cap">'+icon('UsersRound')+'<span>Players [<b id="online"></b>]</span>'+btn('playerSort','Sort','','ArrowDownAZ')+'</div><div id="people"></div></aside>'+
 '<section class="rooms"><div class="cap">'+icon('List')+'<span id="roomCount">Rooms</span><div class="search">'+icon('Search')+'<input id="filter" placeholder="Find a room" aria-label="Find a room"></div>'+btn('sort','Sort','','ArrowDownAZ')+btn('refresh','Refresh','','RefreshCw')+'</div><div id="rooms"></div></section>'
 renderProfile()
 $('#filter').oninput=list
 list();controls()
}
function renderProfile(){
 const edit=account.signedIn()?btn('account','Account'):btn('profile','Edit name')
 $('#profile').innerHTML='<div class="cap">'+icon('UserRound')+' My info</div><div class="profileInfo">'+profileArt(me.name)+'<section><div>'+lvl(me)+' <strong>'+esc(me.name)+'</strong></div><span>'+account.profile().total.toLocaleString('en-US')+' games</span><span>'+me.xp.toLocaleString('en-US')+' XP</span>'+(!s?edit:'')+'</section></div><div class="profileLevel">Level '+Math.floor(me.xp/250)+'</div><div class="xp"><i style="width:'+me.xp%250/2.5+'%"></i><b>'+me.xp.toLocaleString('en-US')+' / '+(me.xp-me.xp%250+250).toLocaleString('en-US')+'</b></div>'
 if(account.owner()){
  const label=$('#profile .profileLevel')
  developerRank(me).then(rank=>{
   if(rank&&label.isConnected)label.append(' \u00b7 Rank #'+rank)
  })
 }
}
function list(){
 if(s||!$('#rooms'))return
 const q=norm($('#filter').value)
 $('#online').textContent=people.size+1
 const players=[me,...people.values()]
 if(playerSort)players.sort((a,b)=>a.name.localeCompare(b.name))
 $('#people').innerHTML=devFirst(players).map(p=>'<div>'+lvl(p)+' <span>'+esc(p.name)+'</span></div>').join('')
 const items=Array.from(rooms,([key,r])=>({...r,key:'join:'+key,num:Number.isInteger(r.num)?roomNumber(r.num):'...'}))
 if(az)items.sort((a,b)=>a.name.localeCompare(b.name))
 refreshQuick()
 $('#roomCount').textContent='Rooms ['+items.length+']'
 const roomHTML=items.filter(r=>norm(r.name+' '+modes[r.mode]+' '+r.num).includes(q)).map(r=>
 '<button class="room'+(r.playing?' playing':'')+'" data-act="'+esc(r.key)+'" '+(r.playing||r.count>=r.capacity?'disabled':'')+'><div class="roomNum"><i style="background:'+['#64fff0','#ff797b','#ffda65','#92e16b'][r.num%4]+'"></i>'+r.num+'</div><div class="info"><strong>'+esc(r.name)+'</strong><span>'+esc(modes[r.mode])+[missionSummary(r),r.short?'No long words':r.long?'No short words':''].filter(Boolean).map(x=>' / '+x).join('')+'</span><small>Rounds '+r.rounds+' &nbsp; '+r.time+'s</small></div><div class="roomEnd">'+r.count+' / '+r.capacity+icon(r.locked?'Lock':'LockOpen')+'</div></button>').join('')||'<p class="emptyRooms">'+(items.length?'No matching rooms.':'No rooms yet.')+'</p>'
 const list=$('#rooms')
 if(list._html!==roomHTML){list.innerHTML=roomHTML;list._html=roomHTML}
}
function profile(){
 if(account.signedIn())return actions.account()
 popup('Player name','<form id="nameForm"><input required maxlength="20" pattern="[A-Za-z0-9_ ]+" value="'+esc(me.name)+'"><button class="blue">Save</button></form>')
 $('#nameForm').onsubmit=e=>{
  e.preventDefault()
  const n=e.target.querySelector('input').value.trim()
  if(!n)return
  me.name=localStorage.uwgName=n;syncRank(me);net.announce();modal.close();lobby()
 }
}

const tints={1:'rgb(143,80,191)',2:'rgb(184,255,153)',3:'rgb(0,255,140)',5:'rgb(0,200,255)',10:'rgb(255,0,0)'}
const modeSamples={
 normal:['Last letter to first letter','apple -> elephant -> time'],
 reverse_chain:['First letter to last letter','pea -> tap -> mat'],
 middle_chain:['Either middle letter to first letter','play -> lake -> kite'],
 word_overlap:['Three shared letters','propane -> anemone -> onerous'],
 reverse_overlap:['Three shared letters in reverse','onerous -> anemone -> propane'],
 word_battle:['One selected topic per round','<Chemistry>: oxygen, phenol'],
 all_words:['Any word, any order','paper -> cloud -> ice'],
 first_letter:['Same first letter','P: plant, pear, puzzle'],
 last_letter:['Same last letter','T: boat, light, mint'],
 typing_battle:['Typing speed in WPM','planet -> planet'],
 chain_battle:['Individual word chains','ant -> train -> night'],
 scramble:['Scrambled letters','leppa -> apple'],
 initial_quiz:['Hidden letters','a _ p _ e -> apple'],
 panel_flip:['Five-letter tiles','plant / orbit / smile'],
 word_rain:['Falling words','ocean / moon / window'],
 five_letter_relay:['Two hidden letters','app\u25cb\u25cb -> apple'],
 drawing_quiz:['One artist per round','Drawing and guessing'],
 word_mix:['A shared pool of letters','P A L N T -> plant'],
 speed_quiz:['First correct answer','Pa -> protactinium'],
 calculation_battle:['Arithmetic by turn','12 + 9 = 21'],
 calculation_relay:['Individual arithmetic problems','7 + 8 = 15'],
 calculation_crossword:['Intersecting equations','3 + ? = 10'],
 '369':['A hyphen on multiples of three','1, 2, -, 4, 5, -']
}
function settings(){
 if(s&&(!own()||s.phase!=='waiting'))return
 const v=s?.cfg||{...defaults,title:me.name+"'s Room"}
 const rules=admin.unlocked()?[...missionRules,['allowCopyPaste','Allow copy/paste']]:missionRules
 popup(s?'Room settings':'Create room','<form id="config">'+
 '<label class="modeRow">Room name<input name="title" maxlength="42" required value="'+esc(v.title)+'"></label>'+
 '<label class="modeRow">Password<input name="lock" type="password" autocomplete="new-password" maxlength="32" placeholder="Optional" value="'+esc(secret)+'"></label>'+
 '<label class="modeRow">Players<select name="capacity">'+range(9).map(i=>option(i+2,i+2,v.capacity)).join('')+'</select></label>'+
 '<label class="modeRow">Game mode<select name="mode" aria-describedby="modeSample">'+order.map(m=>option(m,modes[m],v.mode)).join('')+'</select></label>'+
 '<div id="modeSample"></div>'+
 '<fieldset id="topics"><legend>Topics</legend>'+Object.keys(lex.topics).sort().map(t=>'<label><input type="checkbox" name="topics" value="'+esc(t)+'" '+(v.topics.includes(t)?'checked':'')+'>'+esc(t)+'</label>').join('')+'</fieldset>'+
 '<label class="modeRow" id="quiz">Quiz topic<select name="quiz">'+[['elements','Chemical element symbols'],['roman','Roman numerals'],['squares','Square numbers']].map(([k,l])=>option(k,l,v.quiz)).join('')+'</select></label>'+
 '<label class="modeRow">Rounds<input name="rounds" type="number" inputmode="numeric" min="1" max="'+Number.MAX_SAFE_INTEGER+'" step="1" required value="'+v.rounds+'"></label>'+
 '<label class="modeRow">Round time<select name="time">'+times.map(t=>option(t,t+'s',v.time,'style="color:'+(tints[t]||'#222')+'"')).join('')+'</select></label>'+
 '<div class="modeRow" role="group" aria-labelledby="rulesLabel"><span id="rulesLabel">Special rules</span><div class="checks">'+rules.map(([k,l])=>'<label><input type="checkbox" name="'+k+'" '+(v[k]?'checked':'')+'>'+l+'</label>').join('')+'</div></div>'+
 '<div id="warning" role="alert"></div><div class="dialogActions"><button type="submit">'+(s?'Save':'Create')+'</button></div></form>')
 const form=$('#config'),f=form.elements
 const adjust=()=>{
  $('#topics').hidden=f.mode.value!=='word_battle'
  $('#quiz').hidden=f.mode.value!=='speed_quiz'
  const [rule,example]=modeSamples[f.mode.value]
  const sample=f.mode.value==='speed_quiz'?{elements:example,roman:'XIV -> 14',squares:'8\u00b2 -> 64'}[f.quiz.value]:
   f.mode.value==='all_words'&&!f.singleOnly.checked?'paper -> cloud -> ice cream':example
  $('#modeSample').textContent=rule+'\n'+sample.replaceAll('->','\u2192')
  f.time.style.color=tints[f.time.value]||''
 }
 f.mode.onchange=adjust
 f.time.onchange=adjust
 f.quiz.onchange=adjust
 f.singleOnly.onchange=adjust
 f.short.onchange=()=>{if(f.short.checked)f.long.checked=false}
 f.long.onchange=()=>{if(f.long.checked)f.short.checked=false}
 const modifiers=[f.double,f.multi,f.fixed]
 for(const box of modifiers)box.onchange=()=>{if(box.checked)f.mission.checked=true}
 f.mission.onchange=()=>{if(!f.mission.checked)for(const box of modifiers)box.checked=false}
 adjust()
 form.onsubmit=e=>{
  e.preventDefault()
  let cfg={...Object.fromEntries(new FormData(form)),topics:new FormData(form).getAll('topics')}
  for(const [k] of missionRules)cfg[k]=f[k].checked
  cfg.allowCopyPaste=admin.unlocked()&&f.allowCopyPaste?f.allowCopyPaste.checked:v.allowCopyPaste===true
  for(let k of ['capacity','rounds','time'])cfg[k]=Number(cfg[k])
  if(s&&cfg.capacity<s.players.length){$('#warning').textContent='Not enough slots for current players.';return}
  if(cfg.long&&['panel_flip','five_letter_relay'].includes(cfg.mode)){$('#warning').textContent='Five-letter modes require short words.';return}
  cfg.title=cfg.title.trim()||v.title
  secret=cfg.lock;delete cfg.lock
  modal.close()
  if(s){s.cfg=cfg;game.emit('settings')}else host(cfg)
 }
}
const teams=['Solo','A','B','C','D']
let pictures={}
const teamLabel=p=>teams.includes(p.team)&&p.team!=='Solo'?'Team '+p.team:'Solo'
function teamBadge(p){
 return '<span class="teamBadge" data-team-color="'+esc(p.team||'Solo')+'">'+teamLabel(p)+'</span>'
}
function face(p){
 const value=movie?movie.file.pictures?.[p.id]:pictures[p.id]
 return portrait(value,p.name,p.bot!=null)
}
const botOptions=selected=>levelOrder.map(i=>option(i,levels[i],selected)).join('')
function waiting(){
 view='waiting'
 main.className='waiting roomBoard'
 headers();controls();renderProfile()
 if(modal.open&&$('#botSettings'))updateBotSlots()
 const c=s.cfg,count=s.players.filter(p=>!p.spec).length
 const details=[modes[c.mode],...missionRules.filter(([flag])=>c[flag]&&(flag!=='mission'||!(c.double||c.multi||c.fixed))).map(([,name])=>name),c.mode==='word_battle'?c.topics.join(', ')||'Random topic':''].filter(Boolean).join(' / ')
 $('#status').innerHTML='<span>'+title()+'</span><b>Untitled Word Game</b><span title="'+esc(details)+'">'+esc(details)+' &nbsp; '+count+'/'+c.capacity+' &nbsp; Rounds '+c.rounds+' &nbsp; '+c.time+'s</span>'
 main.innerHTML='<div class="teams" aria-label="Team">'+teams.map(t=>'<button type="button" data-act="team:'+t+'" data-team-color="'+t+'" aria-pressed="'+((local().team||'Solo')===t)+'" '+(local().spec?'disabled':'')+'>'+t+'</button>').join('')+'</div>'+
 '<div class="seats">'+devFirst(s.players).map(p=>{
  const i=s.players.indexOf(p)
  const bot=p.bot!=null,other=own()&&i!==0
  const state=p.spec?'Spectator':!i?'Owner':bot?levels[p.bot]:p.ready?'Ready':'Waiting'
  const team=other&&bot?'<select aria-label="Bot team" data-team="'+esc(p.id)+'">'+teams.map(t=>option(t,t,p.team||'Solo')).join('')+'</select>':teamBadge(p)
  return '<div class="row seat"><div class="seatPhoto">'+face(p)+'</div><div class="seatTools"><b class="'+(!i?'owner':'')+'">'+state+'</b>'+
   (p.spec&&!bot?'':team)+(other&&bot?'<select aria-label="Bot difficulty" data-bot="'+esc(p.id)+'">'+botOptions(p.bot)+'</select>':'')+
   (other&&!bot?btn('transfer:'+p.id,'Make owner'):'')+(other?btn('remove:'+p.id,'','plain','X','Remove player'):'')+
   '</div><div class="seatName">'+(bot?icon('Bot'):lvl(p))+'<strong>'+esc(p.name)+'</strong></div></div>'
 }).join('')+'</div>'
}
function renderPlayers(m){
 const list=$('#players'),players=devFirst(s.players.filter(p=>!p.spec))
 const activeChanged=list.dataset.turn!==s.turn
 const key=players.map(p=>p.id+':'+isDeveloper(p)).join(',')
 if(list.dataset.members!==key){
  list.dataset.members=key
  list.innerHTML=players.map(p=>'<div data-id="'+esc(p.id)+'" class="player" '+(movie||local()?.spec?'data-act="view:'+esc(p.id)+'"':'')+'>'+
   '<div class="playerPhoto">'+face(p)+(teamLabel(p)!=='Solo'?teamBadge(p):'')+'<span class="stat"></span></div>'+
   '<div class="seatName">'+(m==='panel_flip'?'<i style="background:'+esc(p.color)+'"></i>':'')+lvl(p)+'<strong title="'+esc(p.name)+'">'+esc(p.name)+'</strong></div><b></b></div>').join('')
 }
 list.dataset.turn=s.turn
 players.forEach((q,i)=>{
  const card=list.children[i],score=card.querySelector('b')
  card.classList.toggle('lost',!!q.lost)
  card.classList.toggle('active',!q.lost&&s.turn===q.id)
  card.querySelector('.stat').textContent=m==='typing_battle'&&q.wpm?q.wpm+' WPM':m==='word_rain'?q.hp+' HP':m==='calculation_relay'?q.done+' correct':m==='panel_flip'?(q.tiles||0)+' tiles':''
  if(score.dataset.points!==String(q.points)){
   const digits=q.points>99999?String(Math.round(q.points/1000)).padStart(4,'0')+'k':String(q.points).padStart(5,'0')
   score.dataset.points=q.points
   score.title=q.points+' XP'
   score.setAttribute('aria-label',score.title)
   score.style.fontSize=digits.length>5?Math.max(14,Math.floor(163/digits.length))+'px':''
   score.innerHTML=[...digits].map(d=>'<span>'+esc(d)+'</span>').join('')
  }
  if(activeChanged&&s.turn===q.id){
   if(card.offsetLeft<list.scrollLeft)list.scrollLeft=card.offsetLeft
   else if(card.offsetLeft+card.offsetWidth>list.scrollLeft+list.clientWidth)list.scrollLeft=card.offsetLeft+card.offsetWidth-list.clientWidth
  }
 })
}


function boardHTML(m){
 if(m==='drawing_quiz')return '<canvas width="520" height="254"></canvas><div id="paint"></div>'
 if(m==='word_rain')return '<div id="rain"></div><progress max="100"></progress>'
 if(m==='calculation_crossword')return '<div id="cross"><section></section><div id="clues"></div></div>'
 return '<div id="tiles" class="'+m+'"></div>'
}
function riseFromRoom(room){
 const incoming=document.createElement('div')
 incoming.append(...main.children)
 main.append(incoming,room)
 main.classList.add('entering')
 const timing={duration:500,easing:'cubic-bezier(.37,0,.63,1)'}
 const height=main.clientHeight
 room.animate([{clipPath:'inset(0)'},{clipPath:'inset(0 0 100% 0)'}],{...timing,fill:'forwards'})
 const rise=incoming.animate([{transform:'translateY('+height+'px)'},{transform:'translateY(0)'}],timing)
 rise.onfinish=()=>{
  if(incoming.parentNode!==main)return
  room.remove()
  incoming.replaceWith(...incoming.children)
  main.classList.remove('entering')
 }
}
function stage(){
 const m=s.cfg.mode,board=boards.includes(m),p=shown()
 if(!p)return
 if(view!=='play'||lastLayout!==m){
  let room
  if(view==='waiting'&&s.phase==='start'&&!movie&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   room=document.createElement('div')
   room.inert=true
   room.className='roomExit'
   room.append(...main.children)
  }
  reset();view='play';lastLayout=m;headers();chatMode=false
  main.className='stage'+(s.cfg.double?' double':'')
  main.innerHTML='<div id="round"></div><div class="surface"><div id="badges">'+disc('mission',s.cfg.double?'G-MISSION':'MISSION')+disc('chain','CHAIN')+'</div><div class="plaque'+(board?' board':'')+'"><div id="name"></div><div class="window"><div id="well"><span id="word"></span></div><div id="special">'+boardHTML(m)+'</div><div id="turnbar" class="bar"><div></div><b></b></div><div id="roundbar" class="bar"><div></div><b></b></div></div></div></div><div id="history"></div><div id="players"></div>'
  if(room)riseFromRoom(room)
  if(!movie&&m==='drawing_quiz')drawing()
  if(!movie&&!modal.open)input.focus()
 }
 controls()
 const round=$('#round')
 if(round.dataset.step!==String(s.round)){
  round.dataset.step=s.round
  // Keep the current round in view without building an element for every round of a long game.
  const count=Math.min(81,s.cfg.rounds)
  const start=Math.max(0,Math.min(s.round-41,s.cfg.rounds-count))
  round.innerHTML=range(count).map(i=>{
   const n=start+i+1,label=s.header?esc(s.header[n-1]):n
   return n===s.round?'<strong>'+label+'</strong>':'<span>'+label+'</span>'
  }).join('')
  const focus=round.querySelector('strong')
  if(focus)round.scrollLeft=focus.offsetLeft+focus.offsetWidth/2-round.clientWidth/2
 }
 const missionLabel=$('#mission strong'),letters=missions(s.mission)
 missionLabel.textContent=letters.join(', ')
 missionLabel.title=missionLabel.textContent
 missionLabel.classList.toggle('wideMission',missionLabel.textContent.length>3)
 $('#mission').hidden=!s.mission
 $('#chain strong').textContent=m==='chain_battle'?p.done:s.chain
 $('#name').textContent=({first_letter:'Starts with',last_letter:'Ends with',drawing_quiz:'Artist: '+s.players.find(q=>q.id===s.artist)?.name}[m]||'')
 const details=[modes[m],missionSummary(s.cfg)].filter(Boolean).join(' / ')
 $('#status').innerHTML='<span>'+title()+'</span><b>Untitled Word Game</b><span>'+esc(details)+' &nbsp; Players '+s.players.filter(q=>!q.spec).length+' / '+s.cfg.capacity+' &nbsp; Round '+Math.max(1,s.round)+' / '+s.cfg.rounds+' &nbsp; '+s.cfg.time+'s</span>'
 const special=board&&s.phase==='play'
 $('#special').hidden=!special
 $('#well').hidden=special
 $('#turnbar').hidden=!turns.includes(m)
 if(special)updateBoard(m,p)
 renderHistory(m,p,board)
 renderPlayers(m)
}
let historyTimer
function renderHistory(m,p,board){
 clearTimeout(historyTimer)
 const list=$('#history')
 const history=personal.includes(m)?s.history.filter(e=>e.id===p.id):s.history
 let delay=0
 if(!board&&s.phase==='play'&&history.length&&wordReveals.includes(m)){
  delay=history[0].t+history[0].sec*125-clock()
 }
 historyAt=movie&&delay>0?clock()+delay:0
 if(!movie&&delay>0)historyTimer=setTimeout(()=>{if(s&&view==='play')renderHistory(m,shown(),board)},delay+2)
 const entries=history.slice(delay>0?1:0,12)
 const previous=list.dataset.first
 if(board||!entries.length){list.replaceChildren();list.dataset.first='';return}
 if(previous===String(entries[0].no))return
 list.dataset.first=entries[0].no
 list.innerHTML=entries.map(e=>'<article tabindex="0">'+historyContents(e.w)+'</article>').join('')
 for(const [i,card] of [...list.children].entries())bindHistoryPreview(card,entries[i].w)
 list.scrollLeft=0
}
function bindHistoryPreview(card,w){
 let tip,timer
 expandWord(w)?.then(changed=>{
  if(!changed||!card.isConnected)return
  const open=tip?.matches(':popover-open')
  card.innerHTML=historyContents(w)
  tip=null
  if(open)show()
  if(!card.showPopover)card.title=card.innerText
 }).catch(()=>{}) // Keep the built-in preview when the extended range is offline.
 if(!card.showPopover){card.title=card.innerText;return}
 function show(){
  clearTimeout(timer)
  if(!tip){
   // Keep the full text accessible on the card. Its visual copy escapes the scrolling strip.
   tip=document.createElement('section')
   tip.popover='auto'
   tip.className='historyPreview'
   tip.setAttribute('aria-hidden','true')
   tip.append(...Array.from(card.children,node=>node.cloneNode(true)))
   card.append(tip)
  }
  if(tip.matches(':popover-open'))return
  const rect=card.getBoundingClientRect(),scale=parseFloat(getComputedStyle(document.body).getPropertyValue('--ui-scale'))||1
  const gap=6,below=innerHeight-rect.bottom-2*gap,above=rect.top-2*gap
  tip.style.maxHeight=''
  tip.showPopover()
  tip.scrollTop=0
  const {width,height}=tip.getBoundingClientRect()
  const up=height>below&&above>below
  const left=Math.max(gap,Math.min(rect.left+(rect.width-width)/2,innerWidth-width-gap))
  tip.style.left=left/scale+'px'
  tip.style.top=(up?rect.top-gap-Math.min(above,height):rect.bottom+gap)/scale+'px'
  tip.style.maxHeight=Math.max(0,up?above:below)/scale+'px'
 }
 card.onpointerenter=e=>{if(e.pointerType!=='touch')show()}
 card.onpointerleave=e=>{
  if(e.pointerType!=='touch')timer=setTimeout(()=>tip?.hidePopover(),130)
 }
 card.onfocus=card.onclick=show
 card.onblur=()=>tip?.hidePopover()
}
function prompt(){
 const p=shown(),m=s.cfg.mode
 if(s.phase==='start')return 'Game starting'
 if(s.phase==='intro')return 'Round starting'
 if(s.phase==='over')return s.example||'Round over'
 if(m==='word_battle')return '<'+s.topic+'>'
 if(m==='all_words')return 'All words'
 if(m==='chain_battle')return p.req
 if(m==='calculation_relay')return p.problem
 if(m==='middle_chain')return [...s.req].join(' / ')
 if(['first_letter','last_letter'].includes(m))return s.letter.toUpperCase()
 return s.prompt||s.req
}
function updateBoard(m,p){
 if(m==='panel_flip')$('#tiles').innerHTML=s.board.map(c=>'<div style="background:'+esc(c.color||'#505953')+'">'+esc(c.w)+'</div>').join('')
 if(m==='word_mix')$('#tiles').innerHTML=[...s.letters].map(l=>'<div>'+esc(l)+'</div>').join('')
 if(m==='word_rain'){
  const rain=$('#rain')
  $('progress').value=p.hp
  for(const e of rain.children)if(!p.rain.some(x=>x.id===+e.dataset.id)&&!e.classList.contains('hit')){
   if(p.last?.w===e.textContent){e.classList.add('hit');setTimeout(()=>e.remove(),360)}
   else e.remove()
  }
  for(const w of p.rain)if(!rain.querySelector('[data-id="'+Number(w.id)+'"]')){
   const el=document.createElement('b')
   el.dataset.id=w.id;el.textContent=w.w;el.style.left=w.x+'%'
   el.style.animationDuration=w.end-w.t+'ms'
   if(movie){el.dataset.drop=w.t;el.style.animationPlayState='paused'}
   else el.style.animationDelay=w.t-clock()+'ms'
   rain.append(el)
  }
 }
 if(m==='drawing_quiz'){
  const mine=!movie&&id===s.artist
  if(!mine)$('#paint').textContent='Guess the drawing'
  else if(!$('#paint input')){
   $('#paint').innerHTML='<b>'+esc(answer)+'</b>'+['#20232b','#ef4141','#ffba1e','#3dc462','#33a3eb','#8952ce'].map(c=>'<button data-color="'+c+'" style="background:'+c+'" title="'+c+'"></button>').join('')+'<input type="range" min="2" max="25" value="5" aria-label="Brush width">'+btn('erase','','','Eraser','Eraser')+btn('clear','','','Trash2','Clear')
  }
  paintAll()
 }
 if(m==='calculation_crossword'){
  if(!s.board.clues[clue]||s.board.clues[clue].solved)clue=s.board.clues.findIndex(c=>!c.solved)
  $('#cross section').innerHTML=s.board.grid.map((n,i)=>'<div class="'+(n==='#'?'block':s.board.clues[clue]?.cells.includes(i)?'selected':'')+'" data-act="cell:'+i+'">'+esc(n==='#'?'':n)+'</div>').join('')
  $('#clues').innerHTML=s.board.clues.map((c,i)=>'<button data-act="clue:'+i+'" class="'+(i===clue?'blue':'')+'" '+(c.solved?'disabled':'')+'>'+c.dir+' '+(i+1)+': '+esc(c.text)+(c.solved?' ✓':'')+'</button>').join('')
  $('#clues .blue')?.scrollIntoView({block:'nearest'})
 }
}
let color='#20232b',prev
function drawing(){
 const canvas=$('canvas')
 color='#20232b'
 const point=e=>{
  const r=canvas.getBoundingClientRect()
  return [Math.round((e.clientX-r.left)*520/r.width),Math.round((e.clientY-r.top)*254/r.height)]
 }
 canvas.onpointerdown=e=>{
  if(id!==s.artist)return
  canvas.setPointerCapture(e.pointerId);prev=point(e);canvas.onpointermove(e)
 }
 canvas.onpointermove=e=>{
  if(!prev||!canvas.hasPointerCapture(e.pointerId))return
  const q=point(e)
  send({type:'stroke',line:[...prev,...q,color,+$('#paint input').value]});prev=q
 }
 canvas.onlostpointercapture=()=>prev=null
}
function paintAll(){
 const canvas=$('canvas')
 if(!canvas)return
 const ctx=canvas.getContext('2d')
 if(!canvas.count||canvas.count>s.strokes.length){
  ctx.clearRect(0,0,520,254);canvas.count=0
 }
 for(let i=canvas.count;i<s.strokes.length;i++){
  const [a,b,c,d,col,width]=s.strokes[i]
  ctx.beginPath();ctx.lineWidth=width;ctx.lineCap='round';ctx.strokeStyle=col;ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke()
 }
 canvas.count=s.strokes.length
}
function results(){
 view='results';headers();controls()
 main.className='waiting'
 const players=s.players.filter(p=>!p.spec).sort((a,b)=>b.points-a.points)
 let totals=''
 if(players.some(p=>teamLabel(p)!=='Solo')){
  const groups=new Map()
  for(const p of players){
   const group=teamLabel(p)==='Solo'?p.id:teamLabel(p)
   if(!groups.has(group))groups.set(group,{name:group===p.id?p.name:group,points:0})
   groups.get(group).points+=p.points
  }
  totals='<h3>Standings</h3>'+[...groups.values()].sort((a,b)=>b.points-a.points).map((g,i)=>'<div class="row"><b>#'+(i+1)+'</b><strong>'+esc(g.name)+'</strong>'+g.points+' points</div>').join('')+'<h3>Player XP</h3>'
 }
 main.innerHTML='<h2>'+icon('Trophy')+' Game results</h2>'+totals+players.map((p,i)=>'<div class="row"><b>#'+(i+1)+'</b>'+lvl(p)+'<strong>'+esc(p.name)+'</strong>+'+p.points+' XP</div>').join('')
 if(movie)return
 const seat=local()
 if(seat&&!seat.spec){
  const progress=account.profile()
  try{if(!progress.addGame(s.game,modes[s.cfg.mode],seat.points))return}
  catch(err){status(err.message)}
  seat.xp=me.xp=progress.xp
  syncProfile()
 }
}
function playReplay(file){
 if(s||game||net.host)return
 modal.close()
 stopAll();reset();clearTimeout(historyTimer)
 movie=replay.timeline(file)
 watch=file.viewer;lastLog='';clue=-1
 s=movie.state
 $('#entry').hidden=true
 $('#entry').insertAdjacentHTML('beforebegin','<div id="transport">'+
  '<button class="plain" id="playToggle"></button><button class="plain" id="restart" aria-label="Restart replay" title="Restart replay">'+icon('RotateCcw')+'</button>'+
  '<input type="range" id="timeline" aria-label="Replay position" min="0" max="'+replay.duration(file)+'" value="0" step="1">'+
  '<output></output><select aria-label="Replay speed">'+[.5,1,1.5,2,4].map(n=>option(n,n+'x',1)).join('')+'</select></div>')
 $('#timeline').oninput=e=>seekReplay(Number(e.target.value))
 $('#restart').onclick=()=>{movie.paused=false;seekReplay(0)}
 $('#playToggle').onclick=()=>{
  movie.paused=!movie.paused
  if(movie.time>=replay.duration(file))seekReplay(0)
  else setPlayback()
 }
 $('#transport select').onchange=e=>{movie.speed=Number(e.target.value);setPlayback()}
 setPlayback()
 movie.advance(0,renderEvent)
}
function setPlayback(){
 const b=$('#playToggle')
 b.title=movie.paused?'Play replay':'Pause replay'
 b.setAttribute('aria-label',b.title)
 b.innerHTML=icon(movie.paused?'Play':'Pause')
 movie.stamp=performance.now()
 main.classList.toggle('paused',movie.paused)
 audioRate(movie.paused?0:movie.speed)
 if(!movie.paused&&['start','intro'].includes(s.phase)){
  cue(s.phase==='start'?'GameStart':'RoundStart','intro',false,(movie.time-movie.introAt)/1000)
 }
}
function renderEvent(e,at){
 if(e.type==='line')return paintAll()
 if(e.type==='GameStart'||e.type==='RoundStart')movie.introAt=at
 update(e,at)
 if(e.type==='Fail')messages()
}
function seekReplay(ms){
 stopAll();reset();clearTimeout(historyTimer)
 movie.seek(ms)
 s=movie.state;view='';lastLog='';clue=-1
 update({type:'seek'})
 const recent=movie.effect
 if(s.phase==='play'&&recent){
  audioRate(0)
  if(recent.e.type==='Fail')fail(recent.e.w,recent.at)
  else if(!personal.includes(s.cfg.mode)||recent.e.id===shown().id)reveal(recent.e,s,wordReveals.includes(s.cfg.mode),recent.at)
  frame(ms,$('#word'),prompt(),s)
 }
 setPlayback()
}
function advanceReplay(now){
 if(!movie.paused){
  const delta=Math.max(0,now-movie.stamp)
  movie.stamp=now
  movie.advance(movie.time+delta*movie.speed,renderEvent)
  if(movie.paused)setPlayback()
 }
 $('#timeline').value=movie.time
 const label=replay.elapsed(movie.time)+' / '+replay.elapsed(replay.duration(movie.file))
 if($('#transport output').textContent!==label)$('#transport output').textContent=label
}
function closeReplay(){
 movie=null;s=null;watch=null;lastLog='';historyAt=0;offset=0;clue=-1
 stopAll();audioRate(1);reset();clearTimeout(historyTimer)
 $('#transport').remove();$('#entry').hidden=false
 modal.close();lobby()
}
function animate(now){
 requestAnimationFrame(animate)
 if(movie)advanceReplay(now)
 if(!movie?.paused)syncMusic(s,clock())
 if(view!=='play'||!s)return
 const t=clock(),left=s.phase==='play'?roundLeft(s,t):s.phase==='over'?0:s.cfg.time
 const turn=s.phase!=='play'?0:s.hold?s.turnLeft:Math.max(0,(s.deadline-t)/1000)||0
 for(const [key,value,max] of [['turn',turn,s.turnLen||1],['round',left,s.cfg.time]]){
  const b=$('#'+key+'bar'),width=Math.min(100,100*value/max)+'%'
  b.firstChild.style.width=width;b.lastChild.style.left='max(42px,'+width+')';b.lastChild.textContent=value.toFixed(1)+'s'
 }
 $('#roundbar').classList.toggle('urgent',s.phase==='play'&&left<=5)
 if(movie){
  if(historyAt&&t>=historyAt)renderHistory(s.cfg.mode,shown(),boards.includes(s.cfg.mode))
  if(s.cfg.mode==='word_rain')for(const b of main.querySelectorAll('#rain b:not(.hit)'))b.style.animationDelay=Number(b.dataset.drop)-t+'ms'
 }
 frame(movie?movie.time:now,$('#word'),prompt(),s)
}
function update(e={},at){
 if(!s||!local())return
 if(!movie){
  predictionEvent(e)
  replay.record(s,e,clock(),id,pictures)
  renderRoom(s,id,issue,icon)
 }
 if(e.type==='stopped'){reset();stopAll();clearTimeout(historyTimer)}
 if(e.type==='RoundStart'){reset();view='intro';clue=-1;prev=null}
 if(e.type==='GameStart'||e.type==='RoundStart'){
  stopAll();cue(e.type,'intro')
 }else if(e.type==='Timeout')cue('Timeout')
 else if(e.type==='over'&&!turns.includes(s.cfg.mode))cue(s.example&&s.last?'Success':'RoundOver')
 else if(e.type==='results'&&Math.floor(local().xp/250)>Math.floor(me.xp/250))cue('Level')
 if(e.type==='Fail'){
  if(movie||e.id===id||turns.includes(s.cfg.mode)){
   fail(e.w,at)
   if(boards.includes(s.cfg.mode))status('Invalid: '+e.w)
  }
  return
 }
 if(e.type==='word'&&(!personal.includes(s.cfg.mode)||e.id===shown().id)){
  reveal(e,s,wordReveals.includes(s.cfg.mode),at)
 }
 if(e.type==='chat'){messages();return}
 if(s.phase==='waiting')waiting()
 else if(s.phase==='results')results()
 else stage()
 if(e.type==='word'&&view==='play'){
  const player=[...$('#players').children].find(row=>row.dataset.id===e.id)
  if(player){
   const gain=document.createElement('output')
   gain.textContent='+'+e.score
   player.append(gain)
   gain.addEventListener('animationend',()=>gain.remove(),{once:true})
  }
 }
}


const bodies=new Map()
function broadcast(e){
 if(!game)return
 answer=game.answer||''
 for(const p of s.players){
  if(p.bot!=null||p.id===id)continue
  net.send(p.id,{type:'state',s,answer:p.id===s.artist?answer:'',time:Date.now(),e})
 }
 net.listing={playing:s.phase!=='waiting',mission:s.cfg.mission,double:s.cfg.double,multi:s.cfg.multi,fixed:s.cfg.fixed,short:s.cfg.short,long:s.cfg.long,singleOnly:s.cfg.singleOnly,bots:s.players.some(p=>p.bot!=null&&!p.spec),num:s.num,name:s.cfg.title,mode:s.cfg.mode,count:s.players.length,capacity:s.cfg.capacity,time:s.cfg.time,rounds:s.cfg.rounds,locked:!!secret}
 if(s.phase==='waiting'||e.type==='GameStart')net.announce()
 update(e)
}
function host(cfg){
 if(s)return
 botNo=0
 pictures={[id]:myPicture()}
 game=new Match(cfg,[{...me,gm:hasDevAccess()}],broadcast)
 s=game.s;s.roomId=crypto.randomUUID();s.num=nextRoomNumber();offset=0
 notice(me.name+' opened the room.')
 net.open(null);game.emit('settings')
}
function sharePictures(){
 for(const p of s.players)if(p.id!==id&&p.bot==null)net.send(p.id,{type:'pictures',pictures})
}
function notice(text){
 s.chat.push({name:'Notice',system:true,text,at:Date.now()})
 if(s.chat.length>50)s.chat.shift()
}
function send(data){if(game)receive(id,data);else if(net.host)net.send(net.host,data)}
function remove(who){
 if(!game||who===id)return
 const idx=s.players.findIndex(p=>p.id===who)
 if(idx<1)return
 const [p]=s.players.splice(idx,1)
 delete pictures[who]
 tickets.delete(who)
 notice(p.name+' left the room.')
 if(p.bot==null)net.send(who,{type:'exit'})
 if(s.phase==='play'&&(s.artist===who||s.players.filter(x=>!x.spec).length<2))game.finish(Date.now())
 game.emit('settings')
}
function offerWords(to){
 const version=admin.wordVersion()
 if(version)net.send(to,{type:'wordVersion',version})
}
let lastWordCheck=0
function checkWords(version){
 if(!Number.isSafeInteger(version)||version<=admin.wordVersion()||Date.now()-lastWordCheck<1500)return
 lastWordCheck=Date.now()
 admin.refreshWords().catch(()=>{})
}
function authChanged(){
 if(!s)return lobby()
 headers()
 if(movie)return
 if(admin.unlocked())issue('identify').catch(err=>status(err.message))
 else if(!account.owner())send({type:'lockAdmin'})
}
admin.onRemoteLock(()=>{
 if(modal.querySelector('#admin'))modal.close()
 authChanged()
})
async function issue(action,target){
 const room=s?.roomId
 if(!room)throw Error('Room unavailable.')
 const packet=await admin.command(room,id,action,target)
 if(s?.roomId===room)send({type:'admin',packet})
}
async function moderate(actor,packet){
 const match=game
 const cmd=await admin.checkCommand(packet,s.roomId,actor)
 if(!cmd||game!==match||!s.players.includes(actor))return
 const player=s.players.find(p=>p.id===cmd.target)
 switch(cmd.action){
  case 'mission':
   if(cmd.target&&typeof cmd.target==='object')match.setMission(cmd.target)
   return
  case 'identify':
   actor.gm=true
   break
  case 'mute':
   if(!player||player===actor||player.bot!=null)return
   player.muted=!player.muted
   notice(player.name+(player.muted?' was muted.':' was unmuted.'))
   break
  case 'kick':
   if(!player||player===actor||player.id===id)return
   return remove(player.id)
  case 'clearChat':
   s.chat=[]
   return game.emit('chat')
  case 'endRound':
   if(s.phase==='play')game.finish(Date.now())
   return
  case 'stop':
   if(!['start','intro','play','over'].includes(s.phase))return
   s.phase='waiting';s.turn=null;s.hold=0
   for(const p of s.players){p.ready=false;p.lost=false}
   notice('Game stopped by admin.')
   return game.emit('stopped')
  case 'closeRoom':
   return leave()
  default:return
 }
 game.emit('settings')
}
let pendingOwner,transferTimer
const tickets=new Map()
function transfer(who){
 const p=s?.players.find(q=>q.id===who&&q.bot==null)
 if(!game||s.phase!=='waiting'||!p||who===id||pendingOwner||tickets.size)return
 if(!confirm('Make '+p.name+' the owner of this room?'))return
 pendingOwner=who
 status('Transferring ownership...')
 net.send(who,{type:'prepareOwner',online:net.online})
 transferTimer=setTimeout(()=>{pendingOwner=null;status('Could not reach the new owner.')},14000)
}
async function prepareOwner(host,online){
 const room=s
 try{
  if(online)await net.listen()
  if(s?.roomId===room.roomId&&net.host===host)net.send(host,{type:'ownerReady'})
 }catch{net.send(host,{type:'ownerFailed'})}
}
// Every previous member gets a one-use ticket. Only the new owner receives the password.
function changeOwner(target){
 clearTimeout(transferTimer);pendingOwner=null
 const rest=s.players.filter(p=>p!==target)
 const passes=rest.filter(p=>p.bot==null).map(p=>[p.id,crypto.randomUUID()])
 const state={...s,players:[target,...rest]}
 net.send(target.id,{type:'promote',state,secret,pictures,passes})
 for(const [who,ticket] of passes)if(who!==id)net.send(who,{type:'move',owner:target.id,ticket})
 followOwner(target.id,passes.find(([who])=>who===id)[1])
}
function followOwner(owner,ticket){
 game=null;secret='';modal.close()
 net.move(owner,ticket).catch(()=>{if(net.host===owner){leave();status('Could not reconnect to the new owner.')}})
 waiting()
}
function becomeOwner(d){
 if(d.state?.roomId!==s.roomId||d.state.players[0]?.id!==id)return
 s=d.state;secret=d.secret;pictures=d.pictures
 game=new Match(s.cfg,s.players,broadcast)
 game.s=s;offset=0
 botNo=Math.max(0,...s.players.filter(p=>p.bot!=null).map(p=>Number(p.id.slice(3))||0))
 local().ready=false
 tickets.clear()
 for(const [who,ticket] of d.passes)tickets.set(who,ticket)
 const match=game
 setTimeout(()=>{
  if(game===match)for(const who of [...tickets.keys()])remove(who)
 },16000)
 notice(me.name+' is now the room owner.')
 modal.close();net.open(null);game.emit('settings')
}
function receive(from,d){
 if(movie)return
 if(d.type==='lobby'){
  if(!s&&typeof d.text==='string'){
   lobbyChat.push({at:Date.now(),name:people.get(from)?.name||d.name||'Player',text:d.text.slice(0,280)})
   if(lobbyChat.length>50)lobbyChat.shift()
   messages()
  }
  return
 }
 if(!game){
  if(from!==net.host)return
  if(s?.phase==='waiting'){
   if(d.type==='prepareOwner')return prepareOwner(from,d.online)
   if(d.type==='promote')return becomeOwner(d)
   if(d.type==='move')return followOwner(d.owner,d.ticket)
  }
  if(d.type==='pictures'){
   pictures=Object.fromEntries(Object.entries(d.pictures||{}).slice(0,10).filter(([,v])=>pictureOK(v)))
   if(s?.phase==='waiting')waiting()
   return
  }
  if(d.type==='wordVersion')return checkWords(d.version)
  if(d.type==='exit'){leave();status('Room closed.');return}
  if(d.type==='deny'){leave();status(d.reason);return}
  if(d.type==='line'&&s){
   replay.recordStroke(d.line,clock())
   if(d.line)s.strokes.push(d.line);else s.strokes=[]
   paintAll();return
  }
  if(d.type!=='state'||!d.s?.players?.some(p=>p.id===id))return
  const joining=!s
  if(joining){offset=d.time-Date.now();sessionStorage.uwgLastRoom=from}
  s=d.s;answer=d.answer;update(d.e)
  if(joining){
   offerWords(from)
   if(admin.unlocked())issue('identify').catch(err=>status(err.message))
  }
  return
 }
 const p=s.players.find(p=>p.id===from)
 if(d.type==='join'&&p&&tickets.has(from)&&tickets.get(from)===d.ticket){
  tickets.delete(from)
  return game.emit('settings')
 }
 if(tickets.has(from))return
 if(s.phase==='waiting'&&pendingOwner===from&&p){
  if(d.type==='ownerReady')return changeOwner(p)
  if(d.type==='ownerFailed'){clearTimeout(transferTimer);pendingOwner=null;return status('Could not transfer ownership.')}
 }
 if(d.type==='join'&&!p){
  if(s.phase!=='waiting'||secret!==d.password||s.players.length>=s.cfg.capacity){
   net.send(from,{type:'deny',reason:secret!==d.password?'Incorrect password.':'Room unavailable.'});return
  }
  if(typeof d.user?.name!=='string')return
  if(pictureOK(d.picture))pictures[from]=d.picture
  const player={id:from,name:d.user.name.slice(0,20),xp:Math.max(0,Math.min(1e12,Number(d.user.xp)||0))}
  s.players.push(player)
  if(d.user.owner)account.checkBadge(from,player.name).then(ok=>{
   if(ok&&game&&s.players.includes(player)&&!player.gm){player.gm=true;game.emit('settings')}
  })
  sharePictures()
  notice(s.players.at(-1).name+' joined the room.')
  offerWords(from)
  game.emit('settings')
  return
 }
 if(!p||p.bot!=null)return
 if(d.type==='picture'&&s.phase==='waiting'&&(!d.picture||pictureOK(d.picture))){
  pictures[from]=d.picture||'';sharePictures();return waiting()
 }
 if(d.type==='team'&&s.phase==='waiting'&&teams.includes(d.team)&&!p.spec){
  p.team=d.team;p.ready=false;return game.emit('settings')
 }
 if(d.type==='wordVersion')return checkWords(d.version)
 if(d.type==='admin')return moderate(p,d.packet)
 if(d.type==='lockAdmin'){p.gm=false;game.emit('settings');return}
 if(d.type==='leave')return remove(from)
 if(d.type==='ready'&&s.phase==='waiting'){p.ready=!p.ready;game.emit('settings')}
 if(d.type==='spectate'&&s.phase==='waiting'){p.spec=!p.spec;p.ready=false;game.emit('settings')}
 if(d.type==='stroke'&&from===s.artist&&s.phase==='play'){
  const l=d.line
  if(l==null)s.strokes=[]
  else if(s.strokes.length<9000&&Array.isArray(l)&&l.length===6&&l.slice(0,4).every(Number.isFinite)&&/^#[a-f0-9]{6}$/i.test(l[4])&&l[5]>=1&&l[5]<=25)s.strokes.push(l)
  else return
  replay.recordStroke(l,clock())
  for(const player of s.players)if(player.id!==id&&player.bot==null)net.send(player.id,{type:'line',line:l})
  paintAll();return
 }
 if(d.type==='submit'&&d.predicted){
  if(d.round!==s.round||d.game!==s.game||s.turn!==from||!chain.includes(s.cfg.mode)||typeof d.text!=='string'||d.text.length>1500)return
  if(!valid(wordKey(d.text),s,p,game.used))return
  return game.submit(from,d.text)
 }
 if(from!==id){
  let now=Date.now()
  if(now-(bodies.get(from)||0)<65)return
  bodies.set(from,now)
 }
 if(d.type==='chat'&&!p.muted&&typeof d.text==='string'){
  s.chat.push({name:p.name,at:Date.now(),text:d.text.slice(0,280)})
  if(s.chat.length>50)s.chat.shift()
  game.emit('chat')
 }
 if(d.type==='submit')game.submit(from,d.text,Date.now(),d.clue)
}
async function join(k,lock=''){
 if(s)return
 if(/^\d{1,3}$/.test(k)){
  const room=[...rooms].find(([,r])=>r.num===Number(k))
  if(!room)return status('Room not found.')
  k=room[0]
  if(room[1].locked&&!lock)return code(roomNumber(room[1].num))
 }
 status('Joining room…')
 try{await net.join(k,lock,myPicture())}catch(e){net.close();status(e.message)}
}
function code(key=''){
 popup('Join by code','<form id="join"><label>Room code<input required value="'+esc(key)+'" placeholder="Room code or invite link"></label><label>Password<input type="password" placeholder="Optional"></label><button class="blue">Join room</button></form>')
 $('#join').onsubmit=e=>{
  e.preventDefault();modal.close()
  join(e.target[0].value.trim().split('#room=').at(-1).toLowerCase(),e.target[1].value)
 }
}
async function invite(){
 popup('Invite players','<p>Room code: <b>'+id+'</b></p><div id="link">Connecting…</div>')
 try{
  const link=await net.invite()
  if($('#link'))$('#link').innerHTML='<input readonly value="'+esc(link)+'">'+btn('copy','','blue','Copy','Copy invite link')
 }catch(e){if($('#link'))$('#link').textContent=e.message+'. Local tabs can still join by code.'}
}
function leave(){
 if(movie)return closeReplay()
 replay.discard()
 if(game){
  for(const p of s.players)if(p.bot==null&&p.id!==id)net.send(p.id,{type:'exit'})
 }else if(s)send({type:'leave'})
 game=s=null;watch=null;offset=0;secret='';chatMode=false;input.value=''
 pictures={};queued='';played.clear()
 tickets.clear();clearTimeout(transferTimer);pendingOwner=null
 stopAll();clearTimeout(historyTimer);net.close();reset();modal.close();lobby()
}
function updateBotSlots(){
 const form=$('#botSettings'),slots=s.cfg.capacity-s.players.length
 const count=form.elements.botCount,max=$('#maxBots')
 count.max=slots
 max.disabled=slots<1
 if(max.ariaPressed==='true')count.value=slots
 form.querySelector('[type=submit] span').textContent=count.valueAsNumber>1?'Add bots':'Add bot'
 $('#botSlots').textContent='('+slots+' available)'
 form.querySelector('[type=submit]').disabled=slots<1
}
function addBot(){
 if(!game||s.phase!=='waiting')return
 if(s.players.length>=s.cfg.capacity)return status('Room full.')
 const match=game
 popup('Bot settings','<form id="botSettings">'+
  '<label>Bot name<input name="botName" maxlength="20" required pattern="[A-Za-z0-9_ ]+" value="Bot '+(botNo+1)+'"></label>'+
  '<div class="botQuantity"><label for="botCount">Bot count <small id="botSlots"></small></label>'+
  '<input id="botCount" name="botCount" type="number" value="1" min="1" step="1" inputmode="numeric" required>'+
  '<button type="button" id="maxBots" aria-pressed="false" title="Fill all available seats">Max</button></div>'+
  '<label>Difficulty<select name="difficulty">'+botOptions(0)+'</select></label>'+
  '<label>Team<select name="team">'+teams.map(t=>option(t,t,'Solo')).join('')+'</select></label>'+
  '<div class="adminNav">'+btn('close','Cancel')+'<button type="submit" class="green">'+icon('Plus')+'<span>Add bot</span></button></div></form>')
 const form=$('#botSettings'),f=form.elements
 updateBotSlots()
 const max=$('#maxBots')
 max.onclick=()=>{max.ariaPressed='true';updateBotSlots()}
 f.botCount.oninput=()=>{max.ariaPressed='false';updateBotSlots()}
 f.difficulty.onchange=()=>{f.team.disabled=levels[f.difficulty.value]==='Spectator'}
 form.onsubmit=e=>{
  e.preventDefault()
  if(game!==match||s.phase!=='waiting'){modal.close();return}
  if(s.players.length>=s.cfg.capacity){modal.close();return status('Room full.')}
  updateBotSlots()
  if(!f.botCount.reportValidity())return
  const count=f.botCount.valueAsNumber
  const bot=Number(f.difficulty.value),spec=levels[bot]==='Spectator'
  const name=f.botName.value.trim()||f.botName.defaultValue
  const custom=name!==f.botName.defaultValue,base=custom?name:'Bot'
  const taken=new Set(s.players.map(p=>p.name.toLowerCase()))
  let number=custom?1:botNo+1
  for(let i=0;i<count;i++){
   let label=name
   if(count>1||!custom){
    do{
     const suffix=' '+number++
     label=base.slice(0,20-suffix.length).trimEnd()+suffix
    }while(taken.has(label.toLowerCase()))
    taken.add(label.toLowerCase())
   }
   s.players.push({id:'bot'+(++botNo),name:label,xp:0,bot,spec,team:spec?'Solo':f.team.value})
  }
  modal.close()
  notice((count===1?levels[bot]+' '+s.players.at(-1).name:count+' '+levels[bot]+' bots')+' joined the room.')
  game.emit('settings')
 }
}
const actions={
 account:()=>{if(!s)account.accountDialog(ui,me,changeAccount)},
 transfer,
 team:team=>send({type:'team',team}),
 picture:()=>editPicture(ui,me.name,()=>{
  syncProfile()
  if(s?.phase==='waiting')send({type:'picture',picture:myPicture()})
  if(!s||s.phase==='waiting')renderProfile()
 }),
 replays:()=>replay.library(ui,playReplay),saveReplay:()=>replay.download(movie?.file),
 info,prefs,online,rank:()=>ranking(ui,me),history:historyView,quick:()=>quick(ui),book:()=>wordbook(ui),
 admin:()=>panel({popup,icon,room:()=>movie?null:s,self:id,authChanged,issue},!movie&&s&&admin.unlocked()?'room':'words'),
 offlineStorage:()=>offlineStorage(popup),
 showAnnouncement:()=>{announcements.restore();modal.close()},
 motion:()=>{localStorage.uwgCalm=localStorage.uwgCalm==='1'?'0':'1';prefs()},
 soundPref:()=>{toggle();headers();prefs()},
 sort:()=>{az=!az;list()},playerSort:()=>{playerSort=!playerSort;list()},
 refresh:()=>{net.announce();list();status('Room list refreshed.')},
 profile,create:settings,settings,dict:()=>dictionary(ui),invite,leave,code:()=>code(),close:()=>modal.close(),
 audio:()=>{toggle();headers()},add:addBot,
 start:()=>{
  if(!game||s.phase!=='waiting')return
  if(pendingOwner||tickets.size)return status('Waiting for the ownership transfer.')
  if(!ready)return status('Still indexing the dictionary.')
  if(s.players.some(p=>p.id!==id&&!p.spec&&p.bot==null&&!p.ready))return status('Waiting for players to ready up.')
  if(!game.start(Date.now(),introDurations()))status('At least 2 active players required.')
 },
 ready:()=>send({type:'ready'}),watch:()=>send({type:'spectate'}),
 remove,copy:async()=>{
  const box=$('#link input')
  box.select()
  try{await navigator.clipboard.writeText(box.value);$('#link button').innerHTML=icon('Check')}catch{document.execCommand('copy')}
 },
 join:k=>rooms.get(k)?.locked?code(k):join(k),
 view:k=>{watch=k;stage()},
 erase:()=>color='#ffffff',clear:()=>send({type:'stroke',line:null}),
 clue:i=>{clue=Number(i);updateBoard(s.cfg.mode,shown());input.focus()},
 cell:i=>{
  let ids=s.board.clues.flatMap((c,j)=>c.cells.includes(+i)&&!c.solved?[j]:[])
  if(ids.length)actions.clue(ids.find(x=>x!==clue)??ids[0])
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act],[data-color]')
 if(!el)return
 if(el.dataset.color){color=el.dataset.color;return}
 const [key,arg]=el.dataset.act.split(':')
 if(Object.hasOwn(actions,key))actions[key](arg)
})
main.onchange=e=>{
 if(e.target.dataset.team&&game&&s.phase==='waiting'&&teams.includes(e.target.value)){
  const bot=s.players.find(p=>p.id===e.target.dataset.team&&p.bot!=null)
  if(bot){bot.team=e.target.value;game.emit('settings')}
  return
 }
 if(!e.target.dataset.bot||!game||s.phase!=='waiting')return
 const p=s.players.find(x=>x.id===e.target.dataset.bot)
 p.bot=Number(e.target.value);p.spec=levels[p.bot]==='Spectator';game.emit('settings')
}
$('#channel').onclick=()=>{chatMode=!chatMode;controls();input.focus()}
$('#predict').onclick=()=>{
 predict=!predict
 localStorage.uwgPredict=predict?'1':'0'
 if(predict)chatMode=false
 else queued=''
 controls();input.focus()
}
$('#send').textContent='Send'
$('#entry').onsubmit=e=>{
 if(movie){e.preventDefault();return}
 e.preventDefault()
 let text=input.value.trim()
 input.value='';input.focus()
 if(!text)return
 if(!s){
  text=text.slice(0,280)
  lobbyChat.push({at:Date.now(),name:me.name,text})
  if(lobbyChat.length>50)lobbyChat.shift()
  messages();net.lobby(text)
 }else if(chatMode||!canAnswer()){
  if(local()?.muted)return status('You are muted in this room.')
  send({type:'chat',text})
 }
 else if(s.phase==='play'){
  if(predict&&canPredict()&&(s.turn!==id||s.hold)){
   queued=wordKey(text)
   controls()
  }else send({type:'submit',text,clue})
 }
}
// Local tabs hand off immediately. The account service covers other browser profiles.
let tabKey,disconnected=false,checking=false
function disconnectTab(){
 if(disconnected)return
 disconnected=true
 leave()
 location.replace('disconnected.html')
}
function claimTab(start){
 const key=account.profileKey('uwgActiveTab')
 if(key===tabKey)return
 tabKey=key
 const previous=Number(localStorage[key]?.split(':')[0])
 if(previous>start)return disconnectTab()
 localStorage[key]=start+':'+id
}
function checkTab(){
 if(disconnected)return
 const current=localStorage[tabKey]
 if(current&&!current.endsWith(':'+id))disconnectTab()
}
async function checkConnection(){
 checkTab()
 if(disconnected||checking||!account.signedIn())return
 checking=true
 try{if(!await account.stillActive(id))disconnectTab()}
 catch(err){
  // Only an explicit expiry can prompt a sign-in. Do not interrupt a match.
  if(err.status===401&&!s&&account.signedIn())location.reload()
 }
 finally{checking=false}
}
addEventListener('storage',e=>{if(e.key===tabKey)checkTab()})
addEventListener('pageshow',e=>{if(e.persisted)checkConnection()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkConnection()})
setInterval(checkConnection,20000)
net.start(()=>({...me,owner:account.owner(),hostedRoom:game?.s.num}),receive,()=>{
 if(!s){list();if(!errorTimer)status()}
 else if(game&&[...people].some(([key,p])=>p.hostedRoom===s.num&&key<id)){
  // Break ties if two hosts opened rooms before receiving each other's presence.
  s.num=nextRoomNumber()
  game.emit('settings')
 }
},who=>{if(game)remove(who);else if(net.host===who){leave();status('Room owner disconnected.')}},status)
claimTab(performance.timeOrigin)
lobby()
setInterval(()=>game?.tick(),25)
requestAnimationFrame(animate)
const loading=$('#loading')
$('#skip').onclick=()=>loading.hidden=true
syncProfile()
addEventListener('online',syncProfile)
addEventListener('pagehide',syncProfile)
addEventListener('pageshow',e=>{if(e.persisted)syncProfile()})
setInterval(syncProfile,60000)
if(loginError){
 account.accountDialog(ui,me,changeAccount)
 $('#login [role=alert]').textContent=loginError
}
announcements.startAnnouncements(icon)
if(location.hash==='#ranking')ranking(ui,me)
const roomLink=new URLSearchParams(location.hash.slice(1)).get('room')
if(roomLink){history.replaceState(null,'',location.pathname);code(roomLink)}
load(msg=>loading.firstChild.textContent=msg).then(async()=>{
 loading.firstChild.textContent='Updating dictionary…'
 await admin.startWords(()=>{
  if(game){
   for(const p of s.players)if(p.id!==id&&p.bot==null)offerWords(p.id)
  }else if(net.host)offerWords(net.host)
 })
 ready=true;loading.firstChild.textContent='Finished loading.'
 if(lex.chemistryUnavailable)status('Chemistry expansion unavailable. Refresh to retry.')
 loading.classList.add('finished')
 setTimeout(()=>loading.hidden=true,1480)
}).catch(err=>{
 console.error(err);loading.hidden=true;status('Dictionary failed to load. Please refresh.')
})
