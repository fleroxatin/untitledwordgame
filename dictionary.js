import {inBiology,packSample,packCount,addPlaces,geographyCount,inGeography} from './biology.js'
import {inChemistry,loadChemistry,chemistryCount,chemistrySample} from './chemistry.js'
import {inflateSync} from './inflate.js'
import {cleanWord,chemistrySpelling} from './word-form.js'
export const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\u00ad/g,'').trim().replace(/\s+/g,' ')
export const choice=a=>a[Math.floor(Math.random()*a.length)]
export const range=n=>Array.from({length:n},(_,i)=>i)
export const random=(a,b)=>a+Math.floor(Math.random()*(b-a+1))
export const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=random(0,i);[a[i],a[j]]=[a[j],a[i]]}return a}
export const lex={tags:new Map(),topics:{},keys:[],roundWords:{},targets:{},index:[{},{}],giants:new Set()}
function indexGiant(w){
 if(w.length>1000&&w.length<=1500&&w.replace(/[^a-z]/g,'').length>1000)lex.giants.add(w)
}
// Keep the sorted source arrays for lookups. A separate Set only holds live additions.
const english=[],added=new Set()
function isBase(w){
 if(removed.has(w))return false
 if(added.has(w))return true
 for(const list of english){
  let lo=0,hi=list.length
  while(lo<hi){
   const mid=(lo+hi)>>>1
   if(list[mid]<w)lo=mid+1
   else hi=mid
  }
  if(list[lo]===w)return true
 }
 return false
}
export const common=('apple arrow angel apron ant attic axe bear bridge boat brush bed ball book bell bird bottle bread '+
'cloud clock candle crown cheese cat car chair cake door desk dog duck drum diamond dragon dress egg eagle elephant earth eye engine envelope fish flower fork flag fire foot farm fruit glass guitar gift gold grape glove gate house heart hill hammer hat horse hand honey ice island iron igloo insect ink jam jacket jet jelly jar juice kite knife key king kettle lemon light leaf lake ladder lamp letter moon mouse money mirror mountain milk mask mushroom nose night nail nest needle net notebook orange ocean onion owl octopus oven pencil piano pizza paper pear planet pearl plate queen quilt quail question rabbit ring robot rocket rain rose river rainbow snake sun star stone snow shoe spoon ship sock tree train turtle tiger table tooth tomato truck umbrella uniform unicorn violin vase volcano village wind water whale window wheel watch xylophone yacht yarn zebra zoo zipper').split(' ')
async function compressed(name,plain=false){
 const version=['english','glosses'].includes(name)?'?v=phrases':['words','chem10'].includes(name)?'?v=aluminium':name==='senses'?'?v=chem-forms':''
 const res=await fetch(name+'.gz'+version)
 if(!res.ok)throw Error(name+' unavailable')
 const b=new Uint8Array(await res.arrayBuffer())
 const body=b[0]===31?new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')):b
 const response=new Response(body)
 return plain?new Uint8Array(await response.arrayBuffer()):response.json()
}
let sharedNames=[]
const glossaryTopics=['IPA','Colors','Geometry Dash','EToH Fan Creations']
const sharedPlaces=new Set(),localBiologyTags=new Set()
const retiredChemistry=new Map()
// Each cleanup suppresses only its own historical imports, never later admin edits.
export const retiredImport=(word,revision)=>revision<=(retiredChemistry.get(word)??-1)
async function loadPlaces(parts){
 // Keep this separate from the English lookup tables and load each part in order.
 for(const {name,count} of parts){
  const bytes=await compressed(name,true)
  if(bytes.at(-1)!==10)throw Error('Incomplete Geography data')
  addPlaces(bytes,count)
 }
}
export async function load(progress,{supplements=true}={}){
 const loadingGlossaries=Promise.all(glossaryTopics.map(async topic=>{
  try{return [topic,await compressed(topic.toLowerCase().replaceAll(' ','-'))]}
  catch(err){console.warn(topic+' dictionary unavailable:',err);return [topic,null]}
 }))
 const {base,topics,expanded}=await compressed('words')
 const loadingMedicine=expanded?compressed('medicine').catch(err=>{
  console.warn('Medical vocabulary unavailable:',err)
  return null
 }):null
 const more=expanded&&supplements?compressed('senses').catch(()=>null):null
 const geography=expanded?await compressed('geography').catch(()=>null):null
 if(geography){
  topics.Geography=geography.words
  sharedNames=geography.biology
  topics.Biology.push(...sharedNames)
 }
 const chemistry=expanded?await compressed('chem10').catch(()=>null):null
 if(chemistry){
  retiredChemistry.clear()
  for(const {through,retired} of [chemistry,...(chemistry.cleanups??[])]){
   for(const word of retired)retiredChemistry.set(word,through)
  }
  topics.Chemistry=topics.Chemistry.filter(w=>!retiredChemistry.has(w)).concat(chemistry.tags)
  if(chemistry.biology?.length){
   sharedNames.push(...chemistry.biology)
   topics.Biology.push(...chemistry.biology)
  }
 }
 const extra=expanded?await compressed('english'):[]
 const index=await more
 glossaries=await loadingGlossaries
 for(const [topic,entries] of glossaries){
  if(entries)topics[topic]=[...new Set([...(topics[topic]||[]),...Object.keys(entries)])]
 }
 const medicine=await loadingMedicine
 if(medicine){
  // The builder excludes existing memberships, not words with other tags.
  for(const [topic,words] of Object.entries(medicine.topics)){
   topics[topic]=(topics[topic]||[]).concat(words)
  }
  sharedNames=sharedNames.concat(medicine.topics.Biology)
  glossaries.push(['Medicine',medicine.glosses])
 }
 if(!topics.Chemistry.includes('cyclotetradecaheptaene'))topics.Chemistry.push('cyclotetradecaheptaene')
 lex.topics=topics
 progress('Indexing words…')
 let yieldAt=performance.now()+16
 let processed=0
 async function pause(){
  await new Promise(r=>setTimeout(r,0))
  yieldAt=performance.now()+16
 }
 for(const [name,words] of Object.entries(topics)){
  const single=[name]
  for(const w of words){
   if(++processed%4096===0&&performance.now()>=yieldAt)await pause()
   const tags=lex.tags.get(w)
   lex.tags.set(w,tags?tags.concat(name):single)
  }
 }
 // All English sources share the main index. Topic words are indexed separately.
 for(const [i,list] of [[0,base],[0,extra],[0,index?.words||[]],[1,lex.tags.keys()]]){
  const index=lex.index[i]
  for(const w of list){
   if(++processed%4096===0&&performance.now()>=yieldAt)await pause()
   if(isBase(w))continue
   lex.keys.push(w)
   indexGiant(w)
   if(!/^[a-z0-9]+$/.test(w))continue
   const first=w[0],end='-'+w.at(-1)
   ;(index[first]??=[]).push(w)
   ;(index[end]??=[]).push(w)
   if(!/^[a-z]+$/.test(w))continue
   ;(lex.roundWords[w.length]??=[]).push(w)
   if(!i&&w.length>=3&&w.length<=12){
    ;(lex.targets[first]??=[]).push(w)
   }
  }
  if(!i&&list.length)english.push(list)
 }
 progress('Loading definitions…')
 await loadGlosses()
 if(geography){
  progress('Loading Geography...')
  await loadPlaces(geography.blocks).catch(err=>console.warn('Some Geography names unavailable:',err))
  // The packed place names are not part of the regular topic index.
  for(const topic of glossaryTopics)for(const w of topics[topic]||[]){
   if(!inGeography(w)||lex.tags.get(w).includes('Geography'))continue
   lex.tags.set(w,lex.tags.get(w).concat('Geography'))
   topics.Geography.push(w)
   sharedPlaces.add(w)
   coveredPack.add(w)
  }
 }
 if(chemistry){
  progress('Loading Chemistry...')
  await loadChemistry(chemistry).catch(err=>console.warn('Chemistry expansion unavailable:',err))
  // Packed words are not in lex.keys. Avoid scanning millions of them during a turn.
  if(chemistryCount())try{
   for(const word of await compressed('giants'))indexGiant(word)
  }catch(err){console.warn('Long-word index unavailable:',err)}
 }
 lex.chemistryUnavailable=expanded&&!chemistryCount()
 senseBlocks=blockIndex(index?.parts||[])
 lex.ready=true
}

// Keep the new glosses compressed until a word is viewed. Simultaneous requests
// for the same range share a download, and only a few decoded blocks stay hot.
let glossBlocks=[],senseBlocks=[],glossaries=[]
const overrides=new Map(),empty=[[],'']
const resolved=new Set(),pending=new Map(),decoded=new Map(),decoder=new TextDecoder()
function blockIndex(parts){
 return parts.flatMap(part=>part.blocks.map(([first,last,start,size])=>({first,last,start,size,part})))
}
function findBlock(blocks,w){
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(blocks[mid].last<w)lo=mid+1
  else hi=mid
 }
 const block=blocks[lo]
 if(block&&w>=block.first)return block
}
async function readPart(part){
 const res=await fetch(part.file,{signal:AbortSignal.timeout(30000)})
 if(!res.ok)throw Error('Dictionary range unavailable')
 const data=new Uint8Array(await res.arrayBuffer())
 if(data.length!==part.bytes)throw Error('Incomplete dictionary range')
 return data
}
async function loadGlosses(){
 const parts=await compressed('glosses')
 await Promise.all(parts.map(async part=>{part.bytesView=await readPart(part)}))
 glossBlocks=blockIndex(parts)
}
function decode(block,bytes){
 if(decoded.has(block))return decoded.get(block)
 const {start,size}=block
 const entries=JSON.parse(decoder.decode(inflateSync(bytes.subarray(start,start+size))))
 if(decoded.size>=8)decoded.delete(decoded.keys().next().value)
 decoded.set(block,entries)
 return entries
}
async function readSenses(block){
 const {part}=block
 part.data??=readPart(part).catch(err=>{delete part.data;throw err})
 return decode(block,await part.data)
}
// Core definitions are already local, but only the viewed blocks become JS objects.
function wordData(w){
 if(overrides.has(w))return overrides.get(w)
 if(removed.has(w))return empty
 const block=findBlock(glossBlocks,w)
 const entries=block&&decode(block,block.part.bytesView)
 let [defs,codes]=entries&&Object.hasOwn(entries,w)?entries[w]:empty
 for(const [,glossary] of glossaries){
  if(!glossary||!Object.hasOwn(glossary,w))continue
  const gloss=glossary[w]
  if(!gloss||defs.includes(gloss))continue
  defs=defs.concat(gloss)
  if(codes)codes+=' -'
 }
 return [defs,codes]
}
export const definitionCodes=w=>wordData(w)[1]
export function expandWord(w){
 if(resolved.has(w)||!senseBlocks.length)return
 if(pending.has(w))return pending.get(w)
 const block=findBlock(senseBlocks,w)
 if(!block)return
 const result=readSenses(block).then(entries=>{
  // A signed admin change can arrive while the range is in flight.
  if(resolved.has(w)||!has(w))return false
  resolved.add(w)
  if(!Object.hasOwn(entries,w))return false
  const [original,classes]=wordData(w)
  const values=entries[w],defs=original.slice()
  const codes=classes?classes.split(' '):Array(defs.length).fill('-')
  for(let i=0;i<values.length;i+=2){
   codes.push(values[i])
   defs.push(values[i+1])
  }
  overrides.set(w,[defs,codes.join(' ')])
  return true
 }).finally(()=>pending.delete(w))
 pending.set(w,result)
 return result
}
export const hasStandard=w=>lex.tags.has(w)||isBase(w)
const removed=new Set(),coveredPack=new Set(),usual=new Set(common)
export const visiblePackWord=(w,checkStandard=true)=>!removed.has(w)&&(!checkStandard||!hasStandard(w))
const builtInPack=w=>inGeography(w)||inChemistry(w)
export const packOnly=w=>visiblePackWord(w)&&inBiology(w)&&!builtInPack(w)
export const inMain=w=>hasStandard(w)||(!removed.has(w)&&builtInPack(w))
export const has=w=>inMain(w)||(!removed.has(w)&&inBiology(w))
// Word inputs share one spelling. Room titles, chat and numeric answers use their own rules.
export function wordKey(text){
 const word=cleanWord(norm(text))
 if(/^['\u2018\u2019\u02bb\u02bc]/u.test(word)&&!has(word)){
  const keyboard="'"+word.slice(1).normalize('NFD').replace(/\p{M}/gu,'')
  if(has(keyboard))return keyboard
 }
 return word
}
export function topicsFor(w){
 if(lex.tags.has(w))return lex.tags.get(w)
 if(!visiblePackWord(w))return []
 if(inGeography(w))return ['Geography']
 if(inChemistry(w))return ['Chemistry']
 return inBiology(w)?['Biology']:[]
}
export const wordCount=()=>lex.keys.length+packCount()+geographyCount()+chemistryCount()-coveredPack.size
export function recountPack(changed){
 coveredPack.clear()
 for(const w of sharedPlaces)coveredPack.add(w)
 // A local Biology pack can predate a built-in glossary. Its tags should
 // follow the pack when it is replaced, without undoing explicit admin edits.
 for(const w of localBiologyTags){
  if(changed.has(w))continue
  lex.tags.set(w,lex.tags.get(w).filter(t=>t!=='Biology'))
  unlink(lex.topics.Biology,w)
 }
 localBiologyTags.clear()
 if(packCount()){
  for(const w of sharedNames)if(inBiology(w))coveredPack.add(w)
  for(const topic of glossaryTopics)for(const w of lex.topics[topic]||[]){
   if(changed.has(w)||!inBiology(w))continue
   coveredPack.add(w)
   const tags=lex.tags.get(w)
   if(tags.includes('Biology'))continue
   lex.tags.set(w,tags.concat('Biology'))
   lex.topics.Biology.push(w)
   localBiologyTags.add(w)
  }
 }
 for(const w of changed)if(inBiology(w)||builtInPack(w))coveredPack.add(w)
}
export function dictionaryEntry(w){
 const topics=topicsFor(w),definitions=wordData(w)[0]
 return {word:w,topics,definitions:topics.includes('Chemistry')&&definitions.length?definitions.map(chemistrySpelling):definitions}
}

function unlink(list,w,affected){
 if(affected){
  if(list?.length)affected.add(list)
  return
 }
 const i=list?.indexOf(w)
 if(i>=0)list.splice(i,1)
}
// Compact each affected index once, in place, instead of shifting millions
// of entries per deletion when a signed import is rolled back.
export function removeEntries(words){
 if(words.length===1)return changeEntry(words[0])
 const affected=new Set(),deleted=new Set(words)
 for(const w of deleted)changeEntry(w,undefined,undefined,affected)
 for(const list of affected){
  let write=0
  for(let i=0;i<list.length;i++){
   if(!deleted.has(list[i]))list[write++]=list[i]
  }
  list.length=write
 }
 for(const [tag,list] of Object.entries(lex.topics)){
  if(!list.length&&affected.has(list))delete lex.topics[tag]
 }
}
// Only membership changes touch the large gameplay indexes. Metadata edits leave them in place.
function membership(w,base,add,affected){
 const update=(obj,key)=>{
  if(add)(obj[key]??=[]).push(w)
  else unlink(obj[key],w,affected)
 }
 if(add)lex.keys.push(w)
 else unlink(lex.keys,w,affected)
 if(base)added[add?'add':'delete'](w)
 if(!/^[a-z0-9]+$/.test(w))return
 const index=lex.index[base?0:1]
 update(index,w[0]);update(index,'-'+w.at(-1))
 if(!/^[a-z]+$/.test(w))return
 update(lex.roundWords,w.length)
 if(base&&w.length>=3&&w.length<=12)update(lex.targets,w[0])
}
export function changeEntry(w,tags,definitions,affected){
 if(tags)indexGiant(w)
 else lex.giants.delete(w)
 resolved.add(w)
 const base=isBase(w),exists=base||lex.tags.has(w)
 // A topic-only edit keeps the original classification. Never label replacement text by position.
 let classes=''
 if(exists&&tags&&definitions.length){
  const [oldText,oldCodes]=wordData(w)
  const codes=oldCodes.split(' ')
  if(oldCodes)classes=definitions.map(text=>codes[oldText.indexOf(text)]||'-').join(' ')
 }
 if(inBiology(w)||builtInPack(w))coveredPack.add(w)
 const old=lex.tags.get(w)||[]
 for(const tag of old){
  if(tags?.includes(tag))continue
  const list=lex.topics[tag]
  unlink(list,w,affected)
  if(!list.length)delete lex.topics[tag]
 }
 if(!tags){
  if(exists)membership(w,base,false,affected)
  removed.add(w)
  unlink(common,w,affected)
  lex.tags.delete(w)
  overrides.delete(w)
  return
 }
 removed.delete(w)
 if(usual.has(w)&&!common.includes(w))common.push(w)
 if(!exists)membership(w,true,true)
 else if(!base&&!tags.length){
  membership(w,false,false)
  membership(w,true,true)
 }
 for(const tag of tags)if(!old.includes(tag))(lex.topics[tag]??=[]).push(w)
 if(tags.length)lex.tags.set(w,tags)
 else lex.tags.delete(w)
 overrides.set(w,definitions.length?[definitions,classes]:empty)
}
export function target(letter,length=0,exclude=new Set(),long=false,short=false){
 const allowed=w=>!exclude.has(w)&&(!length||w.length===length)&&(!long||w.length>=10)&&(!short||w.length<=9)
 const pool=lex.targets[letter]||[]
 const good=common.filter(w=>w.startsWith(letter)&&allowed(w))
 if(good.length&&Math.random()<.65)return choice(good)
 for(let i=0;i<100&&pool.length;i++){
  const w=choice(pool)
  if(allowed(w)&&wordData(w)[0].length)return w
 }
 return choice(good)||pool.find(allowed)
}
const taggedChance=.10
export function candidate({required='',reverse=false,topic='',used,allow,cap,skill=0}){
 const valid=w=>w&&w.length<=cap&&!used.has(w)&&allow(w)
 if(topic==='Chemistry'&&chemistryCount()&&cap>=29&&Math.random()<.75){
  for(let i=0;i<8;i++){
   const w=chemistrySample()
   if(valid(w)&&visiblePackWord(w))return w
  }
 }
 if(((topic==='Biology'&&packCount())||(topic==='Geography'&&geographyCount()))&&Math.random()<.75){
  for(let i=0;i<40;i++){
   const w=packSample(topic)
   if(valid(w)&&visiblePackWord(w))return w
  }
 }
 function pick(list,accept){
  if(!list?.length)return
  let best='',tries=0,score=-1
  for(let i=0;i<120;i++){
   const w=choice(list)
   if(!accept(w))continue
   const rank=(skill<2?12-Math.abs((skill?7:5)-w.length):w.length)*(1+Math.random()*.4)
   if(rank>score){best=w;score=rank}
   if(++tries>=6+skill*3)break
  }
  if(best)return best
  const start=random(0,list.length-1)
  for(let i=0;i<list.length;i++){
   const w=list[(start+i)%list.length]
   if(accept(w))return w
  }
 }
 if(topic)return pick(lex.topics[topic],valid)
 const key=reverse?'-'+required.at(-1):required[0]
 const base=required?lex.index[0][key]:lex.keys
 // Common words and the base index both include some tagged entries.
 function byTag(tagged){
  const accept=w=>lex.tags.has(w)===tagged&&valid(w)
  if(skill===0){
   const easy=common.filter(accept)
   if(easy.length)return choice(easy)
  }
  if(tagged){
   const pool=required?lex.index[1][key]:lex.topics[choice(Object.keys(lex.topics))]
   const word=pick(pool,accept)
   if(word)return word
  }
  return pick(base,accept)
 }
 const tagged=Math.random()<taggedChance
 return byTag(tagged)||byTag(!tagged)
}
