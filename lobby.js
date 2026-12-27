const url='https://uwg-rankings.russet-sugar-9640.chatgpt.site/lobby'
const key=crypto.randomUUID()
const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('uwg-lobby:'+key))
export const actor=Array.from(new Uint8Array(hash,0,4),b=>b.toString(16).padStart(2,'0')).join('')

// Poll the public directory only. Room passwords and game traffic go directly to the host.
export function startLobby(profile,apply,notify){
 let cursor,last='',published=0,timer,busy=false,queued=false,paused=false,failures=0
 const outbox=[]
 function wake(){
  if(paused)return
  if(busy){queued=true;return}
  clearTimeout(timer)
  timer=setTimeout(sync,50)
 }
 async function sync(){
  if(paused||busy)return
  busy=true
  queued=false
  const chat=outbox.shift()
  try{
   const data={key,after:cursor,chat},current=profile(),json=JSON.stringify(current)
   if(chat||last!==json||Date.now()-published>12000)data.profile=current
   const response=await fetch(url,{method:'POST',body:JSON.stringify(data),cache:'no-store',
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!response.ok)throw Error('Lobby unavailable')
   const result=await response.json()
   if(paused)return
   if(data.profile){last=json;published=Date.now()}
   cursor=Math.max(cursor||0,result.after)
   apply(result.players,result.chat)
   if(failures>=2)notify('Lobby reconnected.')
   failures=0
  }catch{
   failures++
   if(chat)notify('Lobby message could not be delivered.')
   else if(failures===2)notify('Lobby unavailable. Reconnecting...')
  }finally{
   busy=false
   if(!paused){
    if(queued||outbox.length)wake()
    else timer=setTimeout(sync,failures?Math.min(20000,3000*failures):document.hidden?8000:2500)
   }
  }
 }
 addEventListener('pagehide',()=>{
  paused=true
  clearTimeout(timer)
  navigator.sendBeacon(url,JSON.stringify({key,leave:true}))
 })
 addEventListener('pageshow',e=>{if(e.persisted){paused=false;published=0;wake()}})
 addEventListener('online',wake)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()})
 wake()
 return {wake,send(text){outbox.push(text.slice(0,280));wake()}}
}
