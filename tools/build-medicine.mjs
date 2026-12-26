// node tools/build-medicine.mjs SOURCE_DIR KAIKKI_DIR [--prepare] [--write]
// SOURCE_DIR contains the files in credits.txt. --prepare refreshes the
// intermediate word lists from Kaikki and MeSH (fast-xml-parser, cheerio).
import {readFileSync,writeFileSync,createReadStream} from 'node:fs'
import {createRequire} from 'node:module'
import {createGunzip,gunzipSync,gzipSync,inflateRawSync} from 'node:zlib'
import {createInterface} from 'node:readline'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {cleanWord,stripTert} from '../word-form.js'
import {load,lex,has} from '../dictionary.js'

const [source,dump]=process.argv.slice(2)
const require=createRequire(resolve(dump,'package.json'))
const file=name=>join(source,name)
const text=name=>readFileSync(file(name),'utf8')
const read=name=>JSON.parse(gunzipSync(readFileSync(name+'.gz')))
const terms='Phobias and Philias'
const clinical=new Set(['medicine','physiology','pathology','pharmacology','surgery','psychiatry','neurology','dentistry','immunology','oncology','cardiology','ophthalmology','orthopedics','dermatology','hematology','obstetrics','gynaecology'])
const fear=/ph(?:ob|il)ia$/
const surgery=/(?:stomy|otomy|ectomy|ectomies|rrhaphy|plasty|centesis|scopy|desis|pexy|tripsy|tomies|plasties)$/

async function extractWiktionary(){
 const rows=[]
 const input=createReadStream(join(dump,'kaikki-en-202610.jsonl.gz')).pipe(createGunzip({chunkSize:1<<18}))
 for await(const line of createInterface({input,crlfDelay:Infinity})){
  const e=JSON.parse(line)
  if(e.lang_code!=='en'||!['noun','adj','verb','adv'].includes(e.pos))continue
  const senses=e.senses?.filter(s=>s.glosses?.length&&!s.tags?.some(t=>['misspelling','error-misspelling','typo','incorrect','reconstructed','no-gloss'].includes(t)))
  if(!senses?.length)continue
  const medical=senses.find(s=>s.topics?.some(t=>clinical.has(t)))
  const bio=senses.find(s=>s.topics?.includes('biology'))
  if(!medical&&!bio&&!fear.test(e.word)&&!surgery.test(e.word))continue
  const topics=(medical||bio)?.topics||[]
  const topic=topics.includes('anatomy')?'Anatomy':medical?'Medicine':bio?'Biology':''
  const gloss=(medical||bio||senses[0]).glosses.at(-1)
  rows.push([e.word,topic,gloss])
 }
 writeFileSync(file('wiktionary.json'),JSON.stringify(rows))
 console.log('Wiktionary',rows.length)
}

async function extractMesh(){
 const {XMLParser}=require('fast-xml-parser')
 const parser=new XMLParser({parseTagValue:false,ignoreAttributes:false,isArray:name=>['TreeNumber','Concept','Term'].includes(name)})
 const rows=[]
 let block=''
 for await(const line of createInterface({input:createReadStream(file('desc2027.xml')),crlfDelay:Infinity})){
  if(line.startsWith('<DescriptorRecord '))block=line
  else if(block)block+=line
  if(!line.trim().startsWith('</DescriptorRecord>'))continue
  const d=parser.parse(block).DescriptorRecord
  block=''
  const trees=d.TreeNumberList?.TreeNumber||[]
  const categories=new Set(trees.map(x=>x[0]))
  const topic=trees.some(code=>/^(C|E0[123467]|F0[34])/.test(code))?'Medicine':
   categories.has('A')?'Anatomy':categories.has('G')||categories.has('B')?'Biology':categories.has('D')?'Substance':''
  if(!topic)continue
  for(const c of d.ConceptList.Concept)for(const t of c.TermList.Term){
   if(t['@_IsPermutedTermYN']!=='Y'&&t.String&&!t.String.includes(','))rows.push([t.String,topic])
  }
 }
 assert.ok(rows.length>50000)
 writeFileSync(file('mesh.json'),JSON.stringify(rows))
 console.log('MeSH',rows.length)
}
if(process.argv.includes('--prepare'))await extractWiktionary()
if(process.argv.includes('--prepare')||process.argv.includes('--mesh'))await extractMesh()

// Always compare against the unexpanded game, including packed dictionaries.
globalThis.fetch=async url=>{
 const path=url.split('?')[0]
 return path==='medicine.gz'?new Response('null'):new Response(readFileSync(path))
}
await load(()=>{})
assert.ok(lex.ready&&!lex.chemistryUnavailable&&lex.topics.Geography?.length)
const known=new Set(lex.keys)
const added=new Set(),sources=new Map(),glosses=Object.create(null)
const groups={Medicine:new Set(),Biology:new Set(),Anatomy:new Set(),[terms]:new Set()}
const {load:html}=createRequire(resolve(dump,'lex-tools/package.json'))('cheerio')
function spelling(raw){
 if(!raw||raw.length>180||/[,;=|<>{}[\]():/\\?]/.test(raw))return ''
 const label=raw.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replaceAll('\u00e6','ae').replaceAll('\u0153','oe')
 const w=stripTert(cleanWord(label))
 if(!/^[a-z][a-z0-9]*(?: [a-z0-9]+)*$/.test(w)||!/[a-z]{3}/.test(w)||w.length<4)return ''
 if(/\b(?:obsolete|deprecated|unspecified|unknown|other specified|not elsewhere classified|nos|nec|has material basis|caused by mutation|characterized by)\b/.test(w))return ''
 if(!w.includes(' ')&&/[0-9]/.test(w)&&w!=='covid19')return ''
 return w
}
function offer(raw,topic,origin){
 const word=spelling(raw)
 if(!word||!topic)return
 if(!known.has(word)&&!added.has(word)){
  if(has(word))return // Preserve the membership of packed entries.
  added.add(word)
  sources.set(origin,(sources.get(origin)||0)+1)
 }
 if(!lex.tags.get(word)?.includes(topic))groups[topic].add(word)
 if(fear.test(word))groups[terms].add(word)
 return word
}
for(const w of known)if(/^[a-z]+ph(?:ob|il)ia$/.test(w))offer(w,terms,'UWG')

// Read only live terms in each project's own namespace, not imported classes.
for(const prefix of ['MONDO','DOID','SYMP']){
 for(const record of text(prefix.toLowerCase()+'.obo').split(/\r?\n\[Term\]\r?\n/)){
  if(!record.startsWith('id: '+prefix+':')||/^is_obsolete: true/m.test(record))continue
  const label=record.match(/^name: (.+)$/m)?.[1]
  if(!label||/^obsolete /i.test(label))continue
  offer(label,'Medicine',prefix)
  for(const [,alias] of record.matchAll(/^synonym: "([^"]+)" EXACT\b/gm)){
   if(!/^[A-Z0-9 -]+$/.test(alias)||alias.length>=10)offer(alias,'Medicine',prefix)
  }
 }
}
for(const [word,topic] of JSON.parse(text('mesh.json'))){
 if(topic==='Substance'){
  if(/^[a-z]{6,}$/i.test(word))offer(word,'Medicine','MeSH')
 }else offer(word,topic,'MeSH')
}
const existingDefs=new Set([...Object.keys(read('definitions')),...Object.keys(read('english-notes'))])
// The supplemental word list contains only new keys, but its definition
// blocks also cover words in the main dictionary.
for(const part of read('senses').parts){
 const data=readFileSync(part.file)
 for(const [,,start,size] of part.blocks){
  const block=JSON.parse(inflateRawSync(data.subarray(start,start+size)))
  for(const w of Object.keys(block))existingDefs.add(w)
 }
}
for(const [raw,field,gloss] of JSON.parse(text('wiktionary.json'))){
 const topic=field||(fear.test(raw)?terms:/ectomy$|ostomy$|rrhaphy$|plasty$|centesis$|pexy$|tripsy$/.test(raw)?'Medicine':'')
 const w=offer(raw,topic,'Wiktionary')
 if(!w||existingDefs.has(w)||glosses[w]||gloss.length>440)continue
 glosses[w]=gloss.replace(/\s+/g,' ').trim()
}
// The SPECIALIST Lexicon also includes general English. Use only attested
// spellings with medical morphology, not newly assembled roots and endings.
const suffix=/(?:aemia|algia|algesia|aplasia|asthenia|atresia|blastoma|carcinoma|cele|centesis|cholia|cyte|cytosis|dactyly|dipsia|dynia|ectomy|ectasia|edema|emesis|emia|encephaly|esthesia|fibrosis|genesis|glycemia|graphy|haemia|iasis|itis|lithiasis|lysis|malacia|megaly|mycosis|necrosis|nephrosis|neuralgia|nosia|odynia|oma|opathy|opsia|orrhea|orrhoea|osis|ostomy|otomy|paresis|pathy|penia|pepsia|pexy|phagia|phasia|phobia|philia|phrenia|plasia|plasty|plegia|pnea|pnoea|ptosis|rrhage|rrhagia|rrhaphy|sclerosis|scopy|spasm|stenosis|therapy|tripsy|trophy|uria)$/
const root=/^(?:adreno|angio|arterio|arthro|broncho|cardio|cephalo|cerebro|cheilo|cholangio|cholecyst|choledocho|chondro|colpo|costochondr|cranio|cysto|dacryo|dermato|duodeno|encephalo|entero|epididymo|erythro|esophag|gastro|glosso|haemato|hemato|hepato|hepatico|histio|hystero|ileoco|immuno|laparo|laryngo|leuko|lymph|masto|myelo|nephro|neuro|oesophag|ophthalmo|osteo|otorhino|pancreato|parathyro|pathophysio|pharmaco|pharyngo|pneumo|procto|psycho|pulmono|reno|rhino|salpingo|spleno|thoraco|thyro|tracheo|uretero|urethro|ventriculo)/
for(const [,raw] of text('LEXICON').matchAll(/^(?:\{base|spelling_variant)=([a-z]{5,})$/gim)){
 const w=raw.toLowerCase()
 if(fear.test(w))offer(w,terms,'SPECIALIST')
 if(w.length<7)continue
 if(known.has(w)){
  if(/(?:ostomy|ectom(?:y|ies)|rrhaphy|plasty|centesis|pexy|tripsy|aemia|carcinoma|orrhoea|orrhea|opathy|plegia|therapy|fibrosis|sclerosis|pneumonoconiosis|silicovolcanoconiosis)$/.test(w))offer(w,'Medicine','SPECIALIST')
 }else if(w.length>=20||surgery.test(w)||root.test(w)||suffix.test(w))offer(w,'Medicine','SPECIALIST')
}
for(const name of ['wikiPhobia','wikiPhilia','wikiSurgery','wikiEctomy']){
 const $=html(text(name+'.html'))
 $('sup,.reference,.navbox').remove()
 if(name==='wikiPhobia'||name==='wikiPhilia'){
  $('table.wikitable tr > td:first-child').each((_,e)=>{
   for(const w of $(e).text().match(/[a-z]+ph(?:ob|il)ia\b/gi)||[])offer(w,terms,'Wikipedia')
  })
 }else $('table.wikitable a,section li a').each((_,e)=>{
  const w=$(e).text().trim().toLowerCase()
  if(surgery.test(w))offer(w,'Medicine','Wikipedia')
 })
}
// Both spellings are attested in Halsted's 1899 description.
offer('hepaticocholecystostenterostomy','Medicine','Halsted')
const example='hepaticocholecystostcholecystenterostomy'
assert.ok(groups.Medicine.has(example)&&(existingDefs.has(example)||glosses[example]))
const biology=join(dump,'biology-build','Biology.uwgdxe')
const overlap=new Set([...added].filter(w=>!groups.Biology.has(w)))
const biologySource=readFileSync(biology,'utf8')
for(const w of biologySource.match(/^[a-z]{3,}a$/gm)||[]){
 offer(w,'Biology','Biology pack')
}
// Retain topic membership when upgrading an installed pre-expansion pack.
for(const match of biologySource.matchAll(/^.+$/gm)){
 const w=match[0]
 if(overlap.has(w))groups.Biology.add(w)
}
const topics={}
for(const [name,set] of Object.entries(groups)){
 topics[name]=[...set].sort()
 console.log(name,set.size)
}
console.log('New:',added.size,Object.fromEntries(sources),'glosses',Object.keys(glosses).length)
for(const ending of ['phobia','philia','ia','ea','a','stomy','ectomy']){
 const hits=[...added].filter(w=>w.endsWith(ending)&&!w.includes(' '))
 console.log(ending,hits.length,hits.sort((a,b)=>b.length-a.length).slice(0,3))
}
if(process.argv.includes('--write')){
 const $=html(text('terms.html'))
 const conditions=$('.MsoPlainText').toArray().map(e=>$(e).text().replace(/\s+/g,' ').trim()).filter(Boolean)
 assert.ok(conditions.some(line=>line.startsWith('a. Redistributions'))&&conditions.some(line=>line.startsWith('e. Neither')))
 writeFileSync('SPECIALIST-terms.txt',conditions.join('\n\n')+'\n')
 writeFileSync('medicine.gz',gzipSync(JSON.stringify({topics,glosses}),{level:9}))
}
