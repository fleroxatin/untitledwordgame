// Run from the Pages root after updating definitions, english-notes or word-classes.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync,deflateRawSync} from 'node:zlib'
import {createHash} from 'node:crypto'

const load=name=>JSON.parse(gunzipSync(readFileSync(name+'.gz')))
const definitions=load('definitions'),notes=load('english-notes'),classes=load('word-classes')
const words=[...new Set([...Object.keys(definitions),...Object.keys(notes)])].sort()
const parts=[]
let blocks=[],chunks=[],bytes=0
function flush(){
 const data=Buffer.concat(chunks)
 const hash=createHash('sha256').update(data).digest('hex').slice(0,12)
 const file='glosses-'+hash+'.bin'
 writeFileSync(file,data)
 parts.push({file,bytes,blocks})
 blocks=[];chunks=[];bytes=0
}
for(let i=0;i<words.length;i+=96){
 const keys=words.slice(i,i+96)
 const rows=keys.map(w=>{
  const base=Object.hasOwn(definitions,w)?definitions[w]:null
  const extra=Object.hasOwn(notes,w)?notes[w]:null
  const defs=base&&extra?[...new Set([...base,...extra])]:base||extra
  return [w,[defs,Object.hasOwn(classes,w)?classes[w]:'']]
 })
 const chunk=deflateRawSync(JSON.stringify(Object.fromEntries(rows)),{level:9})
 if(bytes+chunk.length>7500000)flush()
 blocks.push([keys[0],keys.at(-1),bytes,chunk.length])
 chunks.push(chunk)
 bytes+=chunk.length
}
if(bytes)flush()
writeFileSync('glosses.gz',gzipSync(JSON.stringify(parts),{level:9}))
console.log(words.length,'headwords;',parts.map(p=>p.file+' '+p.bytes))
