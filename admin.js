import {norm,wordKey,has,hasStandard,inMain,dictionaryEntry,changeEntry,removeEntries,recountPack,retiredImport} from './dictionary.js'
import {restoreBiology} from './biology.js'
import {stripTert,chemistrySpelling} from './word-form.js'
import {localData} from './storage.js'

const publicKey='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBuSXyBZuCslFLaCBnwRR+7XCuIPFLO3RSdXPPL5Tj5p6PXjJMXJw0iO3YwnKml9z4pgq/5mo3sOGq0SM6q34Iw=='
const curve={name:'ECDSA',namedCurve:'P-256'}
const algorithm={name:'ECDSA',hash:'SHA-256'}
const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const encode=s=>new TextEncoder().encode(s)
const verifier=crypto.subtle.importKey('spki',bytes(publicKey),curve,false,['verify'])
const accessKey='uwg-admin-access-v1'
let signer,sequence=0,revision=0
export const unlocked=()=>!!signer
export async function lock(){
 signer=null
 revision++
 try{await localData(accessKey,null)}finally{
  try{localStorage.setItem('uwgAdminLock',crypto.randomUUID())}catch{}
 }
}
export function onRemoteLock(refresh){
 addEventListener('storage',event=>{
  if(event.key!=='uwgAdminLock'&&event.key!==null)return
  revision++
  if(!signer)return
  signer=null
  refresh()
 })
}

// Challenge both newly imported and restored keys. A saved flag cannot unlock Admin.
async function checkedSigner(key){
 if(key.type!=='private'||key.extractable)throw Error()
 const challenge=crypto.getRandomValues(new Uint8Array(32))
 const proof=await crypto.subtle.sign(algorithm,key,challenge)
 if(!await crypto.subtle.verify(algorithm,await verifier,proof,challenge))throw Error()
 return key
}
export async function restoreAccess(profile){
 const attempt=++revision
 signer=null
 try{
  const saved=await localData(accessKey)
  if(!saved||saved.profile!==profile)return
  const key=await checkedSigner(saved.key)
  if(attempt===revision)signer=key
 }catch{} // Storage unavailable, malformed record, or the owner key changed.
}
async function readKey(file){
 if(!file||file.size>1024)throw Error('Invalid admin key.')
 try{
  const key=await crypto.subtle.importKey('pkcs8',await file.arrayBuffer(),curve,false,['sign'])
  return await checkedSigner(key)
 }catch{throw Error('Invalid admin key.')}
}
export async function unlock(file,remember,profile){
 if(!/\.uwgkey$/i.test(file?.name||''))throw Error('Choose a .uwgkey file.')
 const attempt=++revision
 const key=await readKey(file)
 if(attempt!==revision)throw Error('Admin access changed. Try again.')
 let saved=false
 try{
  await localData(accessKey,remember?{profile,key}:null)
  saved=remember
 }catch{} // Still allow this tab to use a verified key in private browsing.
 if(attempt!==revision)throw Error('Admin access changed. Try again.')
 signer=key
 if(loaded&&pendingLegacy.size)refreshWords().catch(()=>{})
 return saved
}
export async function ownerCertificate(identity,file){
 return sign({kind:'uwg-gm-v1',identity},signer||await readKey(file))
}
async function sign(data,key=signer){
 if(!key)throw Error('Admin access required.')
 const payload=JSON.stringify(data)
 const proof=await crypto.subtle.sign(algorithm,key,encode(payload))
 return {payload,signature:btoa(String.fromCharCode(...new Uint8Array(proof)))}
}
async function verify(packet,limit){
 if(typeof packet?.payload!=='string'||packet.payload.length>limit||typeof packet.signature!=='string'||packet.signature.length!==88)return
 try{
  if(await crypto.subtle.verify(algorithm,await verifier,bytes(packet.signature),encode(packet.payload)))return JSON.parse(packet.payload)
 }catch{return}
}

// Bind every command to one connection in one particular room, never a display name.
export function command(room,actor,action,target){
 return sign({kind:'room',room,actor,action,target,seq:++sequence})
}
export function signAnnouncement(message,version){
 return sign({kind:'uwg-announcement-v1',message,version})
}
const received=new WeakMap()
export async function checkCommand(packet,room,player){
 const cmd=await verify(packet,1024)
 if(cmd?.kind!=='room'||cmd.room!==room||cmd.actor!==player.id||!Number.isSafeInteger(cmd.seq)||cmd.seq<=(received.get(player)||0))return
 received.set(player,cmd.seq)
 return cmd
}

const endpoint='https://uwg-rankings.russet-sugar-9640.chatgpt.site/dictionary'
const live=location.origin==='https://fleroxatin.github.io'
const cachePrefix='uwg-dictionary-v2:'
const changed=new Set(),pendingLegacy=new Map(),missingTopic=new Map()
let version=0,loaded=false,queue=Promise.resolve(),notify
export const packChanged=()=>recountPack(changed)
export const wordVersion=()=>version
export const pendingWords=()=>pendingLegacy.size
const validWord=w=>typeof w==='string'&&w.length<=1500&&/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(w)
function rowFor(word,topic,definition){
 if(!validWord(word))throw Error('Use English letters, numbers and spaces only (up to 1,500 characters).')
 if(typeof topic!=='string'||topic.length>48||/[<>\u0000-\u001f]/.test(topic)||Object.hasOwn(Object.prototype,topic))throw Error('Invalid topic.')
 if(typeof definition!=='string'||definition.length>500)throw Error('Definition is too long.')
 const tag=norm(topic)
 return [word,['','custom','extra words'].includes(tag)?'':tag==='plants'?'Biology':topic.trim(),definition]
}
// An explicit empty tag list means "No topic"; a blank text field may
// have been accidental and remains eligible for batch repair.
function submission(word,topic,definition,untagged){
 const row=rowFor(word,topic,definition)
 return untagged?[word,[],definition?[definition]:[]]:row
}
function checkedRow(row){
 const [word,tags,defs]=row
 if(typeof word!=='string'||!word||word.length>1500||word!==word.trim()||/[\u0000-\u001f]/.test(word))throw Error('Invalid dictionary word.')
 if(row.length===1)return row
 if(!Array.isArray(tags))return rowFor(...row)
 if(tags.length>64||!Array.isArray(defs)||defs.length>1024||defs.some(s=>typeof s!=='string'||s.length>4000))throw Error('Use up to 64 topics and 1,024 definitions of up to 4,000 characters each.')
 const names=tags.map(t=>rowFor('a',t,'')[1]).filter(Boolean)
 return [word,[...new Set(names)],defs]
}
function merge(rows,batch=0){
 const deletions=[]
 for(const [word,topics,defs] of rows){
  if(retiredImport(word,batch))continue
  // A later row in this packet can restore the same spelling.
  if(topics!==undefined&&deletions.length){
   removeEntries(deletions)
   deletions.length=0
  }
  // Only originally untagged submissions belong here, never the untagged English dictionary.
  if(topics===undefined||topics.length)missingTopic.delete(word)
  else if(batch&&!Array.isArray(topics)&&(!hasStandard(word)||pendingLegacy.has(word)))missingTopic.set(word,batch)
  pendingLegacy.delete(word)
  changed.add(word)
  if(topics===undefined)deletions.push(word)
  else if(Array.isArray(topics))changeEntry(word,topics,defs)
  else changeEntry(word,topics?[topics]:[],defs?[defs]:[])
 }
 if(deletions.length)removeEntries(deletions)
}
function serial(task){
 const run=queue.then(task)
 queue=run.catch(()=>{})
 return run
}
async function applyPacket(packet,cache){
 const data=await verify(packet,131072)
 if(data?.kind!=='uwg-dictionary-v2'||data.version!==version+1||!Array.isArray(data.rows))throw Error('Invalid dictionary update.')
 const rows=data.rows.map(checkedRow)
 merge(rows,data.version)
 version=data.version
 if(cache)await localData(cachePrefix+version,packet).catch(()=>{})
}
async function request(packet){
 const res=await fetch(endpoint+(packet?'':'?after='+version),{
  method:packet?'POST':'GET',body:packet?JSON.stringify(packet):undefined,
  cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)
 })
 if(res.status===409)throw Error('Dictionary changed. Refresh and retry.')
 if(!res.ok)throw Error('Dictionary service unavailable. Please retry.')
 return res.json()
}
async function pull(){
 if(!live)return
 let more
 do{
  const page=await request()
  for(const packet of page.packets)await applyPacket(packet,true)
  more=page.more&&page.packets.length
 }while(more)
}
// Bound each signed transfer, not the size of the dictionary.
async function publish(rows,progress){
 let batch=[],size=0,added=0
 async function flush(){
  if(!batch.length)return
  const packet=await sign({kind:'uwg-dictionary-v2',version:version+1,rows:batch})
  if(live){
   const result=await request(packet)
   if(result.version!==version+1)throw Error('Unexpected dictionary revision.')
  }
  await applyPacket(packet,true)
  added+=batch.length
  progress?.(added)
  batch=[];size=0
 }
 try{
  for(const row of rows){
   const len=JSON.stringify(row).length+1
   if(len>125000)throw Error('This entry is too large to save.')
   if(size+len>125000)await flush()
   batch.push(row);size+=len
  }
  await flush()
 }catch(err){
  if(added)throw Error(added.toLocaleString('en-US')+' saved before the interruption. Retry to continue. '+err.message)
  throw err
 }
}
async function updateWords(task){
 return serial(async()=>{
  const old=version
  try{
   await pull()
   if(unlocked()&&pendingLegacy.size)await publish(pendingLegacy.values())
   if(task)return await task()
  }finally{if(version!==old)notify?.(version)}
 })
}
export function refreshWords(){
 if(!loaded)return Promise.resolve()
 return updateWords()
}
export function missingBatches(){
 const batches=new Map()
 for(const [word,id] of missingTopic){
  if(!batches.has(id))batches.set(id,[])
  batches.get(id).push(word)
 }
 return batches
}
export async function tagBatches(batches,topic,progress){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 const tag=rowFor('a',topic,'')[1]
 if(!tag)throw Error('Choose a topic.')
 return updateWords(async()=>{
  let tagged=0
  function* changes(){
   for(const [id,words] of batches)for(const word of words){
    // Another admin may have edited, removed or re-added the word since the preview.
    if(missingTopic.get(word)!==id||!hasStandard(word))continue
    const {topics,definitions}=dictionaryEntry(word)
    if(!topics.length)yield checkedRow([word,[tag],definitions])
   }
  }
  await publish(changes(),n=>{tagged=n;progress?.(n)})
  return tagged
 })
}
export async function saveEntry(original,topics,definitions){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 const w=original.word
 return updateWords(async()=>{
  if(!has(w)||JSON.stringify(original)!==JSON.stringify(dictionaryEntry(w)))throw Error('This word changed. Select it again before saving.')
  await publish([checkedRow(topics===undefined?[w]:[w,topics,definitions])])
 })
}
export function importKey(raw,topic){
 const word=stripTert(wordKey(raw))
 return topic==='Chemistry'?chemistrySpelling(word):word
}
export async function addWords(words,topic,definition,untagged=false){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 if(!words.length)throw Error('Enter at least one word.')
 return updateWords(async()=>{
  const rows=[...new Set(words)].filter(word=>!inMain(word)).map(word=>submission(word,topic,definition,untagged))
  if(rows.length)await publish(rows)
  return rows.length
 })
}
export async function importWords(file,topic,progress,untagged=false){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 if(!/\.uwgdxe$/i.test(file.name))throw Error('Choose a .uwgdxe file.')
 return updateWords(async()=>{
  const seen=new Set()
  let added=0,duplicates=0,invalid=0,firstInvalid=0,line=0,tail=''
  function* rows(){for(const w of seen)yield submission(w,topic,'',untagged)}
  const reader=file.stream().pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
  try{
   while(true){
    const {done,value}=await reader.read()
    const lines=(tail+(value||'')).split('\n')
    if(!done)tail=lines.pop()
    for(const raw of lines){
     line++
     const word=importKey(raw,topic)
     if(!word)continue
     if(!validWord(word)){invalid++;firstInvalid||=line;continue}
     if(seen.has(word)||inMain(word)){duplicates++;continue}
     seen.add(word)
    }
    if(seen.size&&(done||seen.size>=10000)){
     await publish(rows(),n=>progress?.(added+n))
     added+=seen.size
     seen.clear()
    }
    if(done)break
   }
  }catch(err){
   if(added)throw Error('Earlier batches were saved. Reimport to skip duplicates. '+err.message)
   throw err
  }finally{await reader.cancel().catch(()=>{})}
  if(!added&&!duplicates&&!invalid)throw Error('The file contains no words.')
  return {added,duplicates,invalid,firstInvalid}
 })
}
export async function startWords(change){
 notify=change
 // Read the old signed snapshots without deleting the user's original backup.
 let local
 try{local=JSON.parse(localStorage.uwgSignedWords1)}catch{}
 const legacy=await verify(local,Infinity)
 if(legacy?.kind==='dictionary'&&Array.isArray(legacy.rows)){
  const rows=legacy.rows.filter(r=>!hasStandard(r.word)&&!retiredImport(r.word,0)).map(r=>rowFor(r.word,r.topic,r.definition))
  merge(rows)
  for(const row of rows)pendingLegacy.set(row[0],row)
 }
 try{
  while(true){
   const packet=await localData(cachePrefix+(version+1))
   if(!packet)break
   await applyPacket(packet,false)
  }
 }catch{} // Re-fetch missing or invalid cache entries from the verified feed.
 try{await updateWords()}catch(err){console.warn('Dictionary update pending:',err.message)}
 try{await restoreBiology();packChanged()}catch(err){console.warn('Biology pack unavailable',err)}
 loaded=true
 const refresh=()=>{if(!document.hidden)refreshWords().catch(()=>{})}
 addEventListener('online',refresh)
 document.addEventListener('visibilitychange',refresh)
 if(live)setInterval(refresh,60000)
}
