import {checkBadge} from './account.js?v=profiles'
import {actor,startLobby} from './lobby.js'
const prefix='uwg26-'
const peers=new Map()
let peer,client,timer,roomKey,listener,connecting,directory,roomPublic=false
export const selfID=actor
export const channel=new BroadcastChannel('uwg-lobby-1')
export const people=new Map(),rooms=new Map()

function present(id,user,room,nearby,refresh){
 const old=people.get(id)
 if(!nearby&&old?.nearby)return
 const person={...user,id,nearby,time:Date.now(),gm:false}
 people.set(id,person)
 if(person.owner){
  const cached=old?.name===person.name&&old.badge
  person.badge=cached||checkBadge(id,person.name)
  person.gm=!!cached&&old.gm
  if(!cached)person.badge.then(ok=>{
   const current=people.get(id)
   if(current?.badge===person.badge&&ok){current.gm=true;refresh()}
  })
 }
 if(room)rooms.set(id,room);else rooms.delete(id)
}

export const net={
 start(getMe,receive,refresh,closed,notify=()=>{}){
  const sendPresence=()=>channel.postMessage({from:selfID,type:'present',user:getMe(),room:this.listing})
  this.announce=()=>{sendPresence();directory.wake()}
  this.receive=receive
  this.refresh=refresh
  this.closed=closed
  this.getMe=getMe
  this.notify=notify
  this.local=new Set()
  directory=startLobby(()=>{
   const {name,xp,owner}=getMe()
   return {name,xp,owner,room:roomPublic&&this.online?this.listing:null}
  },(players,chat)=>{
   const seen=new Set()
   for(const {actor,name,xp,owner,room} of players){
    if(actor===selfID)continue
    seen.add(actor)
    present(actor,{name,xp,owner,hostedRoom:room?.num},room,false,refresh)
   }
   // Discovery may expire while a direct game connection is still healthy.
   for(const [id,p] of people)if(!p.nearby&&!seen.has(id)){
    people.delete(id);rooms.delete(id)
   }
   for(const entry of chat)if(entry.actor!==selfID&&!people.get(entry.actor)?.nearby){
    receive(entry.actor,{type:'lobby',text:entry.message,name:entry.name})
   }
   refresh()
  },notify)
  channel.onmessage=({data:d})=>{
   if(!d||d.from===selfID||d.to&&d.to!==selfID)return
   if(d.type==='present'){
    if(!people.get(d.from)?.nearby)sendPresence()
    present(d.from,d.user,d.room,true,refresh)
    refresh()
   }else if(d.type==='bye'){
    people.delete(d.from);rooms.delete(d.from)
    this.disconnect(d.from);refresh()
   }else if(d.type==='lobby')receive(d.from,d)
   else if(d.to===selfID){
    if(d.type==='join'&&roomPublic)this.local.add(d.from)
    if(this.local.has(d.from)||d.from===this.host)receive(d.from,d)
   }
  }
  sendPresence()
  let retry=0
  setInterval(()=>{
   for(const [id,p] of people)if(Date.now()-p.time>(p.nearby?8500:40000)){
    people.delete(id);rooms.delete(id)
    if(p.nearby)this.disconnect(id)
    refresh()
   }
   if(roomPublic&&!this.online&&!connecting&&Date.now()>retry){
    retry=Date.now()+15000
    this.listen().catch(()=>{})
   }
   sendPresence()
  },2500)
  addEventListener('pagehide',()=>channel.postMessage({from:selfID,type:'bye'}))
 },
 disconnect(id){
  this.local.delete(id);peers.delete(id)
  if(this.host===id||roomPublic)this.closed(id)
 },
 open(listing){
  this.host=null;client=null
  roomKey=selfID;roomPublic=true
  this.listing=listing;this.announce()
  this.listen().catch(()=>{if(roomPublic)this.notify('Room not online yet. Retrying...')})
 },
 send(id,data){
  if(id===selfID)return this.receive(id,data)
  if(client?.open&&id===this.host)return client.send(data)
  if(peers.get(id)?.open)return peers.get(id).send(data)
  channel.postMessage({...data,from:selfID,to:id})
 },
 lobby(text){
  channel.postMessage({type:'lobby',from:selfID,text})
  directory.send(text)
 },
 async invite(){
  if(!roomPublic)throw Error('Room closed')
  await this.listen()
  return location.href.split('#')[0]+'#room='+roomKey
 },
 get online(){return !!peer?.open},
 async listen(){
  if(!peer?.open)await this.setup(selfID)
  if(!peer?.open)throw Error('Room connection closed')
  if(listener!==peer){
   listener=peer
   peer.on('connection',c=>{
    const id=c.peer.slice(prefix.length)
    if(!roomPublic||!c.peer.startsWith(prefix)||!/^[a-f0-9]{8}$/.test(id)||id===selfID||peers.size>=12||peers.has(id)){c.close();return}
    peers.set(id,c)
    c.on('data',d=>{if(peers.get(id)===c&&d&&typeof d==='object')this.receive(id,d)})
    const drop=()=>{if(peers.get(id)===c)this.disconnect(id)}
    c.on('close',drop)
    c.on('error',drop)
   })
  }
  if(roomPublic)directory.wake()
 },
 setup(id){
  if(connecting)return connecting
  if(!window.Peer)return Promise.reject(Error('Online rooms unavailable'))
  if(!peer||peer.destroyed){
   const current=peer=new window.Peer(prefix+id,{debug:0})
   current.on('disconnected',()=>{if(current===peer&&roomPublic)directory.wake()})
   current.on('open',()=>{if(current===peer&&roomPublic)directory.wake()})
  }
  const current=peer
  const attempt=new Promise((resolve,reject)=>{
   const finish=err=>{
    clearTimeout(timeout)
    current.off('open',opened)
    current.off('error',failed)
    current.off('close',closed)
    if(err)reject(err);else resolve()
   }
   const opened=()=>finish(),failed=err=>finish(Error('Connection failed: '+err.type))
   const closed=()=>finish(Error('Room connection closed'))
   const timeout=setTimeout(()=>finish(Error('Signaling timed out')),9000)
   current.on('open',opened)
   current.on('error',failed)
   current.on('close',closed)
   if(current.disconnected)current.reconnect()
  }).finally(()=>{if(connecting===attempt)connecting=null})
  return connecting=attempt
 },
 async move(id,ticket){
  roomPublic=false
  this.listing=null;this.local.clear();peers.clear()
  const previous=client
  client=null;previous?.close()
  this.announce()
  return this.join(id,null,null,ticket)
 },
 async join(id,password,picture,ticket){
  if(!/^[a-f0-9]{8}$/.test(id)||id===selfID)throw Error('Invalid room code')
  this.host=id
  if(!people.get(id)?.nearby){
   if(!peer?.open)await this.setup(selfID)
   if(this.host!==id)return
   await new Promise((resolve,reject)=>{
    const c=client=peer.connect(prefix+id,{reliable:true})
    timer=setTimeout(()=>reject(Error('Could not reach the room owner')),12000)
    c.on('open',()=>{clearTimeout(timer);resolve()})
    c.on('data',d=>{if(client===c&&d&&typeof d==='object')this.receive(id,d)})
    c.on('error',()=>reject(Error('Connection failed')))
    c.on('close',()=>{if(client===c)this.disconnect(id)})
   })
  }
  this.send(id,{type:'join',user:this.getMe(),password,picture,ticket})
 },
 close(){
  roomPublic=false
  clearTimeout(timer)
  this.listing=null;this.host=null;client=null
  peers.clear();this.local.clear()
  peer?.destroy();peer=listener=connecting=null
  this.announce()
 }
}
