// From the Pages root: node tools/expand-english.mjs <Kaikki dump folder> <SCOWL folder>
// Inspect the counts, then repeat with --write and rebuild with tools/build-glosses.mjs.
import {createReadStream,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createGunzip,gunzipSync,gzipSync} from 'node:zlib'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {has,load,lex,norm} from '../dictionary.js'

const [dump,scowl]=process.argv.slice(2)
globalThis.fetch=async file=>new Response(readFileSync(file.split('?')[0]))
await load(()=>{})
assert.ok(!lex.chemistryUnavailable&&lex.topics.Geography?.length)
const known=new Set(lex.keys),newWords=new Map()
const parts=new Set('noun verb adj adv pron prep conj det intj interj particle postp num article numeral contraction name'.split(' '))
const ignore=new Set('misspelling typo error-misspelling incorrect no-gloss romanization reconstruction reconstructed Internet-Slang'.split(' '))
const inflections=new Set('plural past present participle comparative superlative alternative archaic obsolete rare dated dialectal accusative dative genitive nominative imperative subjunctive'.split(' '))
// Use keyboard spellings of actual entries, never join words across spaces.
function key(text){
 const w=norm(text).normalize('NFD').replace(/\p{M}/gu,'').replace(/[\u2018\u2019\u02bb\u02bc]/g,"'")
  .replaceAll('\u00e6','ae').replaceAll('\u0153','oe').replace(/[\u00f0\u00fe]/g,'th').replaceAll('\u01bf','w')
 if(!/^'?[a-z]+(?:[-'][a-z]+)*$/.test(w))return ''
 return w[0]==="'"?w:w.replace(/[-']/g,'')
}
function offer(word,kind,gloss=''){
 if(!word||word.length>1500||known.has(word))return
 if(!newWords.has(word)||kind==='entry'&&newWords.get(word).kind==='form')newWords.set(word,{kind,gloss})
}
for(const [file,code,label] of [['kaikki-en-202610','en',''],['en-middle','enm','Middle English: '],['en-old','ang','Old English: ']]){
 const input=createReadStream(join(dump,file+'.jsonl.gz')).pipe(createGunzip({chunkSize:1<<18}))
 for await(const line of createInterface({input,crlfDelay:Infinity})){
  const e=JSON.parse(line)
  if(e.lang_code!==code||!parts.has(e.pos))continue
  const root=key(e.word)
  if(!root)continue
  const sense=e.senses?.find(s=>s.glosses?.length&&!s.tags?.some(t=>ignore.has(t))&&!s.topics?.includes('Internet'))
  if(!sense)continue
  const gloss=sense.glosses.at(-1).replace(/\s+/g,' ').trim()
  offer(root,label?'historical':'entry',gloss.length<=500?label+gloss:'')
  if(e.pos==='name')continue
  for(const {form,tags} of e.forms||[]){
   if(!form||!tags?.some(t=>inflections.has(t))||tags.some(t=>ignore.has(t)))continue
   const word=key(form)
   if(!word||word===root)continue
   const type=tags.includes('alternative')?'Alternative':tags.includes('plural')?'Plural':'Inflected'
   offer(word,label?'historical':'form',label+type+' form of '+e.word+'.')
  }
 }
 console.log(file,newWords.size,'candidates')
}
for(const file of readdirSync(join(scowl,'final')).sort()){
 if(!/-words\.\d+$/.test(file))continue
 for(const raw of readFileSync(join(scowl,'final',file),'latin1').split(/\r?\n/)){
  if(/^[a-z]+$/.test(raw))offer(raw,'scowl')
 }
}
const read=name=>JSON.parse(gunzipSync(readFileSync(name+'.gz')))
const english=read('english'),notes=read('english-notes'),counts={}
let added=0,defined=0
for(const w of [...newWords.keys()].sort()){
 if(has(w))continue // Includes the large packed dictionaries.
 const {kind,gloss}=newWords.get(w)
 counts[kind]=(counts[kind]||0)+1
 english.push(w);added++
 if(gloss&&!Object.hasOwn(notes,w)){notes[w]=[gloss];defined++}
}
for(const w of ['afterblessing','ablebodiedness',"'akohekohe",'aspergers'])assert.ok(english.includes(w))
console.log({added,defined,counts})
if(added&&process.argv.includes('--write')){
 const save=(name,data)=>writeFileSync(name+'.gz',gzipSync(JSON.stringify(data),{level:8}))
 save('english',english.sort())
 save('english-notes',notes)
 writeFileSync('SCOWL-license.txt',readFileSync(join(scowl,'Copyright')))
}
