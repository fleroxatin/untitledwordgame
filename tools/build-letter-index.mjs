// Run from the Pages root with Node 22+ after updating Geography or Chemistry.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync,inflateRawSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {windowFor} from '../letter-rank.js'

const limit=256
const giants=new Set()
function build(name){
 const bytes=gunzipSync(readFileSync(name+'.gz'))
 const manifest=JSON.parse(bytes)
 const letters=Array.from('abcdefghijklmnopqrstuvwxyz',ch=>({ch,long:windowFor(limit,-1),short:windowFor(limit,1)}))
 const lengths=()=>[-1,1].map(direction=>windowFor(limit,direction,null,true))
 const all=lengths(),az=lengths()
 const freq=new Uint16Array(26)
 let count=0
 function add(block){
  for(const word of block.toString().split('\n')){
   if(!word)continue
   if(word.length>1000&&word.replace(/[^a-z]/g,'').length>1000)giants.add(word)
   count++
   for(const order of all)order.offer(word,word.length)
   if(/^[a-z]+$/i.test(word))for(const order of az)order.offer(word,word.length)
   freq.fill(0)
   for(let j=0;j<word.length;j++){
    const index=word.charCodeAt(j)-97
    if(index>=0&&index<26)freq[index]++
   }
   for(let j=0;j<26;j++){
    if(!freq[j])continue
    letters[j].long.offer(word,freq[j])
    letters[j].short.offer(word,freq[j])
   }
  }
 }
 if(name==='chem10'){
  for(const part of manifest.parts){
   const data=readFileSync(part.file)
   for(const [,,start,length] of part.blocks)add(inflateRawSync(data.subarray(start,start+length)))
  }
 }else{
  for(const block of manifest.blocks)add(gunzipSync(readFileSync(block.name+'.gz')))
 }
 const words={},keys=orders=>orders.map(set=>set.rows.map(row=>row.word))
 for(const {ch,long,short} of letters){
  words[ch]=keys([long,short])
 }
 console.log(name,count)
 return {hash:createHash('SHA-256').update(bytes).digest('hex'),count,words,length:keys(all),azLength:keys(az)}
}
const index={Chemistry:build('chem10'),Geography:build('geography')}
writeFileSync('letter-index.gz',gzipSync(JSON.stringify(index),{level:9}))
writeFileSync('giants.gz',gzipSync(JSON.stringify([...giants]),{level:9}))
