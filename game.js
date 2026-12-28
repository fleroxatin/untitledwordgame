import {common,lex,norm,wordKey,has,choice,random,shuffle,range,target,candidate,topicsFor} from './dictionary.js'
import {elements,roman,problem,crossword} from './quiz.js'

export const modes={normal:'Word Chain',word_battle:'Word Battle',all_words:'All words',reverse_chain:'Reverse Word Chain',middle_chain:'Middle Letter Chain',first_letter:'First Letter Rush',last_letter:'Last Letter Rush',typing_battle:'Word Typing Battle',chain_battle:'Chain Battle',scramble:'Scramble',initial_quiz:'Initial Quiz',panel_flip:'Word Panel Flip',word_rain:'Word Rain',five_letter_relay:'Five Letter Relay',drawing_quiz:'Drawing Quiz',word_mix:'Word Mix',word_overlap:'Word Overlap',reverse_overlap:'Reverse Word Overlap',speed_quiz:'Speed Quiz',calculation_battle:'Calculation Battle',calculation_relay:'Calculation Relay',calculation_crossword:'Calculation Crossword','369':'369'}
export const order=[...Object.keys(modes).slice(1),'369']
// Keep the numeric IDs used by existing rooms and replays.
export const levels=['New','Beginner','Average','Pro','Ultra','Apex','Infinite','Spectator','Elite','Omnipotent']
const elite=levels.indexOf('Elite'),omnipotent=levels.indexOf('Omnipotent')
export const levelOrder=[0,1,2,3,elite,4,5,6,omnipotent,7]
export const times=[1,2,3,5,10,15,30,45,60,90,120,150,180,240,300]
export const defaults={title:'Word Chain',capacity:10,rounds:5,time:60,mode:'normal',mission:true,double:false,multi:false,fixed:false,short:false,long:false,singleOnly:true,allowCopyPaste:false,topics:[],quiz:'elements'}
export const missionRules=[['mission','Mission'],['double','Golden mission'],['multi','Multi-mission'],['fixed','Fixed mission'],['short','No long words'],['long','No short words'],['singleOnly','Single words only']]
export const missions=m=>Array.isArray(m)?m:m?[m]:[]
export const boards=['word_mix','drawing_quiz','calculation_crossword','word_rain','panel_flip']
export const personal=['calculation_relay','chain_battle','word_rain']
export const chain=['normal','word_battle','all_words','reverse_chain','middle_chain','word_overlap','reverse_overlap']
export const turns=chain.concat('five_letter_relay','calculation_battle','369')
export const wordReveals=turns.concat('first_letter','last_letter')
export const roundLeft=(s,t)=>Math.max(0,s.end-Math.max(t,s.pauseUntil||0))/1000
export const colors=['#4697eb','#e66779','#5bb774','#b47edf','#e8a33e','#39b9ba','#e174cc','#94a246','#ed7c41','#5b68ea']
export const segment=t=>[95,81,68,56,45,35,26,18,11,5].filter(x=>t<x).length
export const seconds=t=>(150-14*segment(t))/10

const alphabet='abcdefghijklmnopqrstuvwxyz'
function initialMission(cfg){
 if(!cfg.mission)return ''
 return cfg.multi?shuffle([...alphabet]).slice(0,3):choice(alphabet)
}
function claimMission(s,word){
 const slots=[...missions(s.mission)]
 let hits=0
 for(const [i,text] of slots.entries()){
  const count=word.split(text).length-1
  if(!count)continue
  hits+=count
  if(!s.cfg.fixed){
   slots[i]=choice([...alphabet].filter(c=>!slots.includes(c)))
  }
 }
 if(hits&&!s.cfg.fixed)s.mission=slots.length===1?slots[0]:slots
 return hits*(s.cfg.double?40:20)
}
const waits=[[6,8],[4,6],[3,4],[2,3],[0,0],[0,0],[0,0]]
const caps=[9,11,14,29,99,299,Infinity]
// A leading apostrophe stays in the displayed headword but is not a chain letter.
const lettersOf=w=>w[0]==="'"?w.slice(1):w
const next=(m,w)=>{
 w=lettersOf(w)
 if(m==='middle_chain')return [...new Set([w[Math.floor((w.length-1)/2)],w[Math.floor(w.length/2)]])].join('')
 if(m==='word_overlap')return w.slice(-3)
 if(m==='reverse_overlap')return w.slice(0,3)
 if(m==='reverse_chain')return w[0]
 return w.at(-1)
}
const mixFits=(w,letters)=>{
 let rest=letters
 for(const c of w){if(!rest.includes(c))return false;rest=rest.replace(c,'')}
 return true
}
function fitsChain(w,s,p){
 const m=s.cfg.mode,r=m==='chain_battle'?p.req:s.req
 w=lettersOf(w)
 if(m==='word_mix')return mixFits(w,s.letters)
 if(m==='middle_chain')return r.includes(w[0])
 if(m==='last_letter'||m==='reverse_chain'||(m==='reverse_overlap'&&s.chain>0))return w.endsWith(r)
 return w.startsWith(r)
}
export function valid(w,s,p,used){
 const {mode:m,short,long,singleOnly}=s.cfg
 const free=m==='all_words'||m==='word_battle'
 if(!w||(singleOnly&&w.includes(' '))||used.has(w))return false
 // Check the chain before decompressing a dictionary block for a possible answer.
 if(!free&&(!/^'?[a-z0-9]+$/.test(w)||!fitsChain(w,s,p)))return false
 const length=w.replace(/[^a-z0-9]/g,'').length
 if(!length||(long&&length<10)||(short&&length>9))return false
 return has(w)&&(m!=='word_battle'||topicsFor(w).includes(s.topic))
}
export class Match {
 constructor(cfg,players,notify){
  this.s={cfg,players,phase:'waiting',chat:[],serial:0,round:0}
  this.notify=notify
  this.seq=0
  this.eliteCaps=new Map()
 }
 get active(){return this.s.players.filter(p=>!p.spec&&!p.lost)}
 get mode(){return this.s.cfg.mode}
 emit(type,data={}){
  this.s.serial++
  this.notify({type,...data})
 }
 start(t=Date.now(),durations={game:2532,round:2428}){
  let s=this.s
  if(s.phase!=='waiting'||s.players.filter(p=>!p.spec).length<2||!lex.ready)return false
  if(!Number.isSafeInteger(s.cfg.rounds)||s.cfg.rounds<1)return false
  const headers=lex.roundWords[s.cfg.rounds]
  s.players.forEach((p,i)=>Object.assign(p,{points:0,color:colors[i],lost:false,wpm:0,done:0}))
  s.header=headers?.length?choice(headers):''
  s.game=crypto.randomUUID()
  this.durations=durations
  s.phase='start';s.until=t+durations.game;s.round=0;s.history=[];s.chain=0;s.mission='';s.turn=null
  this.emit('GameStart')
  return true
 }
 intro(t){
  let s=this.s
  // Capture the timeout before resetting the previous round's turn and loss flags.
  this.nextStarter=s.players.find(p=>p.id===s.turn&&p.lost)?.id
  s.round++
  const letter=s.header[s.round-1]||choice(alphabet)
  const mission=s.cfg.fixed&&s.round>1?s.mission:initialMission(s.cfg)
  Object.assign(s,{phase:'intro',until:t+this.durations.round,req:letter,letter,history:[],chain:0,example:'',last:null,turn:null,artist:null,topic:null,board:null,hold:0,prompt:'',letters:'',strokes:[],mission})
  this.used=new Set();this.own=new Map();this.due=new Map();this.answers=new Map();this.answer=null
  for(const p of s.players){
   Object.assign(p,{req:letter,done:0,tiles:0,hp:100,lost:false,wpm:0,rain:[],problem:'',last:null})
   this.own.set(p.id,new Set())
  }
  this.emit('RoundStart')
 }
 launch(t){
  const s=this.s,m=this.mode,l=s.letter
  s.phase='play';s.end=t+s.cfg.time*1000;s.pauseUntil=0;s.began=t;s.turnLen=seconds(s.cfg.time)
  const active=this.active
  if(!active.length)return this.finish(t)
  if(m==='word_battle')s.topic=choice(s.cfg.topics.length?s.cfg.topics:Object.keys(lex.topics))
  if(m==='panel_flip'){
   const used=new Set()
   s.board=range(50).map(i=>{const w=target(l,5,used)||target(choice(alphabet),5,used);used.add(w);return {w}})
  }
  if(m==='word_mix'){
   let letters=l
   while(letters.length<100)letters+=choice(common)
   s.letters=shuffle([...letters.slice(0,100)]).join('')
  }
  if(m==='word_rain'){
   this.dropAt=t+1750
   for(const p of active)this.drop(p,t)
  }
  if(m==='drawing_quiz'){
   const humans=active.filter(p=>p.bot==null)
   const artists=humans.length?humans:active
   s.artist=artists[(s.round-1)%artists.length].id
   this.answer=choice(common.filter(w=>w[0]===l))||target(l)
   s.prompt='Drawing Quiz'
  }
  if(m==='calculation_crossword'){
   const b=crossword(random)
   this.solutions=b.clues.map(c=>{const a=c.ans;delete c.ans;return a})
   s.board=b
  }
  if(m==='calculation_relay')for(const p of active)this.math(p)
  if(m==='369')s.count=1
  if(turns.includes(m))this.turn(t,active.find(p=>p.id===this.nextStarter)??active[(s.round-1)%active.length])
  else {
   if(['typing_battle','scramble','initial_quiz','speed_quiz'].includes(m))this.question(t)
   for(const p of active)this.schedule(p,t)
  }
  this.emit('play')
 }
 math(p){
  const [q,a]=problem(random)
  p.problem=q;this.answers.set(p.id,String(a))
 }
 drop(p,t){
  const w=target(this.s.letter,0,new Set(p.rain.map(r=>r.w)),this.s.cfg.long,this.s.cfg.short)||choice(common)
  p.rain.push({id:++this.seq,w,x:random(12,88),t,end:t+random(8000,11000)})
 }
 question(t){
  const s=this.s,m=this.mode
  s.asked=t
  if(m==='calculation_battle'){
   const [q,a]=problem(random);s.prompt=q;this.answer=String(a)
  }else if(m==='369'){
   s.prompt=String(s.count);this.answer=s.count%3?String(s.count):'-'
  }else if(m==='speed_quiz'){
   const n=random(2,30)
   if(s.cfg.quiz==='elements'){
    const match=elements.filter(x=>x[1][0]===s.letter)
    ;[s.prompt,this.answer]=choice(match.length?match:elements)
   }else if(s.cfg.quiz==='roman'){s.prompt=roman(n);this.answer=String(n)}
   else {s.prompt=n+'²';this.answer=String(n*n)}
  }else{
   let relay=m==='five_letter_relay'
   const w=target(s.letter,relay?5:0,this.used,!relay&&s.cfg.long,s.cfg.short)||target(s.letter,relay?5:0)||Object.keys(lex.targets).map(c=>target(c,relay?5:0)).find(Boolean)
   if(!w)return this.finish(t)
   this.answer=w
   if(relay)s.prompt=w.slice(0,3)+'○○'
   if(m==='typing_battle')s.prompt=w
   if(m==='scramble'){
    s.prompt=shuffle([...w]).join('')
    if(s.prompt===w)s.prompt=w.slice(1)+w[0]
   }
   if(m==='initial_quiz'){
    this.reveal=shuffle(range(w.length));this.revealed=Math.min(w.length-1,random(1,3))
    this.hint(t)
   }
  }
 }
 hint(t){
  this.s.prompt=[...this.answer].map((x,i)=>this.reveal.slice(0,this.revealed).includes(i)?x:'○').join('')
  this.nextHint=t+Math.max(450,this.s.cfg.time*1000/(this.answer.length+1))
 }
 schedule(p,t){
  if(p.bot==null||p.spec||p.lost||p.id===this.s.artist)return
  // A failed lookup retries the same turn, not the length roll.
  if(p.bot===elite)this.eliteCaps.set(p.id,Math.random()<.8?44:99)
  const [a,b]=waits[p.bot]??[0,0]
  this.due.set(p.id,t+Math.max(turns.includes(this.mode)?0:380,random(a*1000,b*1000)))
 }
 turn(t,p){
  const s=this.s
  if(!p)return this.finish(t)
  s.turnBegan=t;s.turnRemaining=roundLeft(s,t)
  s.turn=p.id;s.turnLen=seconds(s.turnRemaining);s.deadline=Math.min(s.end,t+s.turnLen*1000);s.hold=0
  if(!chain.includes(this.mode))this.question(t)
  this.schedule(p,t)
 }
 pick(p,example=false){
  const s=this.s,m=this.mode,skill=example?1:p.bot===elite?4:p.bot
  if(!example&&p.bot===omnipotent&&m!=='369'&&!m.startsWith('calculation_')){
   if(s.cfg.short||m==='word_rain'||m==='panel_flip'||m==='word_mix'||this.answer!=null)return null
   const used=m==='chain_battle'?this.own.get(p.id):this.used
   const words=Array.from(lex.giants),start=random(0,words.length-1)
   for(let i=0;i<words.length;i++){
    const w=words[(start+i)%words.length]
    if(valid(w,s,p,used))return w
   }
   return null
  }
  if(m==='word_rain')return p.rain[0]?.w
  if(m==='panel_flip')return choice(s.board.filter(c=>c.owner!==p.id))?.w
  if(m==='calculation_relay')return this.answers.get(p.id)
  if(m==='calculation_crossword')return this.solutions[s.board.clues.findIndex(c=>!c.solved)]
  if(this.answer!=null)return this.answer
  const used=m==='chain_battle'?this.own.get(p.id):this.used
  let req=m==='chain_battle'?p.req:s.req
  if(m==='middle_chain')req=choice(req)
  if(['all_words','word_battle','word_mix'].includes(m))req=''
  const cap=example?Infinity:p.bot===elite?this.eliteCaps.get(p.id)??44:caps[skill]
  const opts={required:req,reverse:m==='last_letter'||m==='reverse_chain'||m==='reverse_overlap'&&s.chain>0,topic:s.topic,used,allow:w=>valid(w,s,p,used),cap,skill}
  return candidate(opts)||(m==='middle_chain'&&s.req.length>1?candidate({...opts,required:s.req.replace(req,'')}):null)
 }
 setMission({slot,value,round,game}={}){
  const s=this.s
  if(s.phase!=='play'||s.game!==game||s.round!==round||typeof value!=='string')return false
  const text=norm(value),slots=[...missions(s.mission)]
  if(!text||text.length>64||!Number.isInteger(slot)||slot<0||slot>=Math.max(slots.length,1))return false
  if(slots.some((m,i)=>i!==slot&&m===text))return false
  slots[slot]=text
  s.mission=slots.length===1?text:slots
  this.emit('settings')
  return true
 }
 submit(id,raw,t=Date.now(),clue=-1){
  const s=this.s,m=this.mode,p=this.active.find(x=>x.id===id),turn=turns.includes(m)
  if(!p||typeof raw!=='string'||raw.length>1500||s.phase!=='play'||s.hold||t>=s.end||id===s.artist||turn&&(id!==s.turn||t>=s.deadline))return
  const numeric=m==='369'||m.startsWith('calculation_')||m==='speed_quiz'
  let w=numeric?norm(raw):wordKey(raw),correct=false
  if(!w)return
  const used=m==='chain_battle'?this.own.get(id):this.used
  if(m==='panel_flip'){
   const cell=s.board.find(c=>c.w===w&&c.owner!==id)
   if(cell){
    const old=s.players.find(x=>x.id===cell.owner)
    if(old)old.tiles--
    p.tiles=(p.tiles||0)+1;cell.owner=id;cell.color=p.color
    const exclude=new Set(s.board.map(c=>c.w))
    cell.w=target(s.letter,5,exclude)||target(choice(alphabet),5,exclude)||cell.w
    correct=true
   }
  }else if(m==='word_rain'){
   const i=p.rain.findIndex(x=>x.w===w)
   if(i>=0){p.rain.splice(i,1);p.hp=Math.min(100,p.hp+w.length);correct=true}
  }else if(m==='calculation_crossword'){
   const i=Number.isInteger(clue)&&clue>=0?clue:this.solutions.findIndex((x,i)=>x===w&&!s.board.clues[i].solved)
   const c=s.board.clues[i]
   if(c&&!c.solved&&this.solutions[i]===w){
    c.cells.forEach((j,k)=>s.board.grid[j]=w[k]);c.solved=true;c.color=p.color;correct=true
   }
  }else if(m==='calculation_relay')correct=w===this.answers.get(id)
  else if(this.answer!=null)correct=w===this.answer
  else correct=valid(w,s,p,used)
  if(!correct){
   if(p.bot==null)this.emit('Fail',{id,w})
   return false
  }
  const len=w.replace(/[^a-z0-9]/g,'').length,base=10+3*len+Math.floor(len*len/4)
  const left=roundLeft(s,t),sec=turn?s.turnLen:seconds(left)
  const speed=Math.max(0,Math.min(1,turn?(s.deadline-t)/(sec*1000):left/s.cfg.time))
  const mission=s.mission,bonus=claimMission(s,w)
  const score=base+Math.floor(base*speed*.4)+bonus+Math.min(20,personal.includes(m)?p.done:s.chain)*2
  const entry={w,id,name:p.name,score,bonus,mission,t,sec,left:turn?s.turnRemaining:left,no:++this.seq}
  p.points+=score;p.done++;p.last=entry;s.last=entry;s.chain++
  if(m==='typing_battle')p.wpm=Math.round(12000*w.length/Math.max(100,t-s.asked))
  s.history.unshift(entry);s.history.length=Math.min(50,s.history.length)
  used.add(w)
  if(m==='chain_battle')p.req=next(m,w)
  else if(chain.includes(m))s.req=next(m,w)
  else if(m==='calculation_relay')this.math(p)
  else if(m==='369')s.count++
  else if(m==='word_mix'){
   const letters=[...s.letters]
   for(const c of w)letters[letters.indexOf(c)]=''
   s.letters=letters.map(c=>c||choice(choice(common))).join('')
  }
  if(wordReveals.includes(m)){
   // A new rush answer can replace a reveal. Count overlapping pauses only once.
   const resume=t+sec*1000/6
   const pause=Math.max(0,resume-Math.max(t,s.pauseUntil))
   s.end+=pause
   s.pauseUntil=Math.max(s.pauseUntil,resume)
   if(turn){s.turnLeft=Math.max(0,(s.deadline-t)/1000);s.hold=resume}
   else for(const [bot,at] of this.due)this.due.set(bot,at+pause)
  }
  if(m==='typing_battle')this.question(t)
  if(!turn)this.schedule(p,Math.max(t,s.pauseUntil))
  this.emit('word',entry)
  if(['speed_quiz','scramble','initial_quiz','drawing_quiz'].includes(m)||m==='calculation_crossword'&&s.board.clues.every(c=>c.solved)){
   if(s.artist){const artist=s.players.find(x=>x.id===s.artist);if(artist)artist.points+=score}
   this.finish(t)
  }
  return true
 }
 lose(p){
  if(!p||p.lost)return
  p.lost=true;p.points=Math.max(0,p.points-20)
  this.s.example=this.pick(p,true)||''
  this.emit('Timeout',{id:p.id})
 }
 finish(t){
  let s=this.s
  if(s.phase!=='play')return
  s.phase='over';s.until=t+3000
  if(!s.example&&this.answer!=null)s.example=this.answer
  this.emit('over')
 }
 tick(t=Date.now()){
  const s=this.s,m=this.mode
  if(s.phase==='waiting')return
  if(s.phase!=='play'){
   if(t<s.until)return
   if(s.phase==='intro')return this.launch(t)
   if(s.phase==='results'){
    s.phase='waiting';s.players.forEach(p=>{p.ready=false;p.lost=false})
    return this.emit('waiting')
   }
   if(s.round===s.cfg.rounds){
    s.phase='results';s.until=t+5000
    for(const p of s.players)if(!p.spec)p.xp+=p.points
    return this.emit('results')
   }
   return this.intro(t)
  }
  const active=this.active,turn=turns.includes(m),player=active.find(p=>p.id===s.turn)
  if(t>=s.end||turn&&(!player||!s.hold&&t>=s.deadline)){
   if(turn&&!s.hold)this.lose(player)
   return this.finish(t)
  }
  if(s.hold){
   if(t<s.hold)return
   this.turn(t,active[(active.indexOf(player)+1)%active.length]);this.emit('turn')
  }
  if(m==='initial_quiz'&&t>=this.nextHint&&this.revealed<this.answer.length-1){
   this.revealed++;this.hint(t);this.emit('hint')
  }
  if(m==='word_rain'){
   let change=false
   for(const p of active){
    while(p.rain.some(x=>x.end<=t)){
     p.rain.splice(p.rain.findIndex(x=>x.end<=t),1);p.hp=Math.max(0,p.hp-20);change=true
    }
    if(!p.hp)this.lose(p)
    else if(t>=this.dropAt){this.drop(p,t);change=true}
   }
   if(t>=this.dropAt)this.dropAt=t+1700
   if(change)this.emit('rain')
   if(!this.active.length)return this.finish(t)
  }
  for(const p of this.active){
   if(s.phase!=='play'||s.hold)break
   if(!this.due.has(p.id)||this.due.get(p.id)>t||turn&&p.id!==s.turn)continue
   this.due.delete(p.id)
   const w=this.pick(p)
   if(!w||!this.submit(p.id,w,t))this.due.set(p.id,t+800)
  }
 }
}
