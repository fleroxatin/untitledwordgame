import {localData} from './storage.js'
import {chemistryWords} from './chemistry.js'
import {cleanWord} from './word-form.js'
import {deflateSync,inflateSync} from './inflate.js'

// Both large dictionaries use a small index over sorted text instead of one object per word.
const storageKey='uwg-biology-pack-v1'
let blocks=[],count=0,busy=false
const places=[]
const decoder=new TextDecoder(),recent=new Map()
let placeCount=0
export const packCount=()=>count
export const geographyCount=()=>placeCount
function indexBytes(bytes,result,compress=false){
 let start=0
 while(start<bytes.length){
  const boundary=bytes.indexOf(10,start+(compress?8192:4096))
  const end=boundary===-1?bytes.length:boundary+1
  const first=decoder.decode(bytes.subarray(start,bytes.indexOf(10,start)))
  const chunk=bytes.subarray(start,end)
  result.push(compress?{first,packed:deflateSync(chunk,{level:1,mem:4})}:{first,bytes:chunk})
  start=end
 }
}
export function addPlaces(bytes,n){
 indexBytes(bytes,places)
 placeCount+=n
}
function textOf(block){
 if(recent.has(block))return recent.get(block)
 const text='\n'+decoder.decode(block.bytes||inflateSync(block.packed))
 if(recent.size>=16)recent.delete(recent.keys().next().value)
 recent.set(block,text)
 return text
}
function blockIndex(blocks,word){
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(blocks[mid].first<=word)lo=mid+1
  else hi=mid
 }
 return lo-1
}
function contains(blocks,word){
 if(!blocks.length||!word||word.includes('\n'))return false
 const block=blocks[blockIndex(blocks,word)]
 return !!block&&textOf(block).includes('\n'+word+'\n')
}
export const inBiology=word=>contains(blocks,word)
export const inGeography=word=>contains(places,word)
// Seek into the block index without materializing millions of names.
function* words(blocks,prefix,after){
 const start=after>prefix?after:prefix
 for(let i=Math.max(0,blockIndex(blocks,start));i<blocks.length;i++){
  for(const word of textOf(blocks[i]).split('\n')){
   if(!word||word<=after||word<prefix)continue
   if(!word.startsWith(prefix))return
   yield word
  }
 }
}
export function* packWords(topic,prefix,after,phrasesOnly=false){
 const sources=[]
 if(!topic||topic==='Biology')sources.push(words(blocks,prefix,after))
 if(!topic||topic==='Geography')sources.push(words(places,prefix,after))
 // The compressed Chemistry list contains only single words.
 if(!phrasesOnly&&(!topic||topic==='Chemistry'))sources.push(chemistryWords(prefix,after))
 if(sources.length===1){yield* sources[0];return}
 const next=sources.map(s=>s.next().value)
 while(true){
  let first
  for(const word of next)if(word&&(!first||word<first))first=word
  if(!first)return
  yield first
  for(let i=0;i<next.length;i++)if(next[i]===first)next[i]=sources[i].next().value
 }
}
export function packSample(topic){
 const pool=topic==='Geography'?places:blocks
 if(!pool.length)return ''
 const text=textOf(pool[Math.floor(Math.random()*pool.length)])
 const pos=1+Math.floor(Math.random()*(text.length-1))
 const start=text.lastIndexOf('\n',pos-1)+1
 return text.slice(start,text.indexOf('\n',pos))
}
async function parse(blob,existing,progress){
 const parts=[]
 let added=0,duplicates=0,tail='',prev='',pending=[],size=0,yieldAt=performance.now()+25
 const flush=()=>{
  if(!pending.length)return
  parts.push(new Blob([pending.join('\n')+'\n']))
  pending=[];size=0
 }
 const reader=blob.stream().pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
 try{
  while(true){
   const {done,value}=await reader.read()
   const lines=(tail+(value||'')).split('\n')
   tail=done?'':lines.pop()
   if(tail.length>1501)throw Error('Biology pack line is too long.')
   for(let word of lines){
    word=word.trim().toLowerCase()
    if(/[^a-z0-9 ]/.test(word))word=cleanWord(word)
    if(!word)continue
    if(word.length>1500||!/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(word))throw Error('Invalid Biology pack line: '+(added+duplicates+1))
    if(word<prev)throw Error('Large Biology files must be sorted alphabetically (ASCII).')
    if(word===prev||existing(word)){prev=word;duplicates++;continue}
    prev=word
    pending.push(word)
    added++
    size+=word.length+1
    if(size>=262144)flush()
   }
   if(done)break
   if(performance.now()>=yieldAt){
    progress?.(added)
    await new Promise(resolve=>setTimeout(resolve,0))
    yieldAt=performance.now()+25
   }
  }
 }finally{await reader.cancel().catch(()=>{})}
 flush()
 return {blob:new Blob(parts),added,duplicates}
}
// Installed packs are already sorted and newline-terminated. Read through
// the last complete line in each slice, never a second copy of the whole pack.
async function readBiology(blob){
 const result=[]
 let start=0,n=0
 while(start<blob.size){
  const bytes=new Uint8Array(await blob.slice(start,start+1048576).arrayBuffer())
  const end=bytes.lastIndexOf(10)+1
  if(!end)throw Error('Incomplete Biology pack.')
  for(let i=0;i<end;i++)if(bytes[i]===10)n++
  indexBytes(bytes.subarray(0,end),result,true)
  start+=end
 }
 return {blocks:result,count:n}
}
export async function restoreBiology(){
 busy=true
 try{
  const blob=await localData(storageKey)
  if(blob)({blocks,count}=await readBiology(blob))
 }finally{busy=false}
}
export async function installBiology(file,existing,progress){
 if(busy)throw Error('Biology is still loading.')
 if(file?.size>256*1024*1024)throw Error('Biology packs are limited to 256 MB.')
 busy=true
 try{
  const {blob,added,duplicates}=file?await parse(file,existing,progress):{blob:null,added:0,duplicates:0}
  if(file&&!added)throw Error('No new Biology entries.')
  // Save the compact, validated data before switching the active index.
  const pack=blob?await readBiology(blob):{blocks:[],count:0}
  await localData(storageKey,blob)
  blocks=pack.blocks;count=pack.count
  return {added,duplicates}
 }finally{busy=false}
}
