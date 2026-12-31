import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync,inflateRawSync} from 'node:zlib'
import {inflateSync} from '../inflate.js'
import {cleanWord,stripTert,chemistrySpelling} from '../word-form.js'
import {lex,changeEntry,removeEntries,has,wordKey,dictionaryEntry} from '../dictionary.js'
import {Match,defaults,valid} from '../game.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const load=name=>JSON.parse(gunzipSync(read(name+'.gz')))

test('only a leading symbol protects the entire spelling',()=>{
 for(const [word,expected] of [
  ['mother-in-law','mother in law'],["can't",'cant'],['x–ray','x ray'],
  ['1-2-3','1 2 3'],['rock & roll','rock roll'],['café','café'],
  ['and/or','and or'],['can\u2019t','cant'],['week...end!','week end'],
  ["'em","'em"],['$100-a-plate dinner','$100-a-plate dinner'],['.38-caliber','.38-caliber']
 ])assert.equal(cleanWord(word),expected)
})

test('tert modifiers are removed from dictionary spellings, not from unrelated substrings',()=>{
 for(const word of ['tert butyl','tert-butyl','tertbutyl'])assert.equal(stripTert(word),'butyl')
 assert.equal(stripTert('ditertbutylphenyltertbutoxy'),'dibutylphenylbutoxy')
 assert.equal(stripTert('methyl tert butyl ether'),'methyl butyl ether')
 assert.equal(stripTert('tertbutoxide'),'butoxide')
 assert.equal(stripTert('tertamyl'),'amyl')
 for(const w of ['tertiary','aftertaste','arndt eistert synthesis','deuteratedwatertetradeuterio'])assert.equal(stripTert(w),w)
 for(const list of [load('words').topics.Chemistry,load('chem10').tags,load('english')]){
  for(const w of list)if(w.includes('tert'))assert.equal(stripTert(w),w)
 }
})

test('Chemistry uses aluminium without changing unrelated English or Roblox words',()=>{
 const {base,topics}=load('words'),pack=load('chem10')
 const chemistry=[...topics.Chemistry,...pack.tags]
 assert.equal(new Set(chemistry).size,chemistry.length)
 assert.ok(chemistry.every(w=>!w.includes('aluminum')))
 for(const w of ['aluminium','aluminiumhydroxide','ethylaluminium','heterometalliccopperaluminiumsuperatom'])
  assert.ok(chemistry.includes(w),w)
 assert.ok(base.includes('aluminum'))
 assert.ok(topics.Roblox.includes('aluminumquality'))
 assert.equal(chemistrySpelling('Aluminum, ALUMINUM, dialuminum'),'Aluminium, ALUMINIUM, dialuminium')
 changeEntry('testmetal',['Chemistry'],['an aluminum alloy'])
 changeEntry('testother',[],['an aluminum alloy'])
 try{
  assert.equal(dictionaryEntry('testmetal').definitions[0],'an aluminium alloy')
  assert.equal(dictionaryEntry('testother').definitions[0],'an aluminum alloy')
 }finally{removeEntries(['testmetal','testother'])}
})

test('all built-in topic words keep punctuation only on symbol-leading entries',()=>{
 const sources=[...Object.values(load('words').topics),load('geography').words,load('chem10').tags]
 for(const file of ['colors','ipa','geometry-dash','etoh-fan-creations'])sources.push(Object.keys(load(file)))
 for(const words of sources)for(const word of words)assert.equal(cleanWord(word),word)
})

test('EToH fan names, project aliases and chart terms are searchable',()=>{
 const terms=load('etoh-fan-creations')
 for(const word of ['ejt','jjt','eht','jht','eet','jet','eth','jth','ewth','jwth',
  'atos','tbp','cscd','tower of ten loops','tower of a down','tower of reddish monolith',
  'the final difficulty','difficulty fling','ultra high platform','coil 15']){
  assert.ok(terms[word],word)
 }
 assert.equal(terms.tbp,'The Baseplate Project')
 assert.equal(terms.ewth,"EToH's Way Too Hard")
 assert.ok(Object.keys(terms).length>25000)
})

test('Studio difficulties and portal titles are included in EToH Fan Creations',()=>{
 const terms=load('etoh-fan-creations')
 const places=JSON.parse(read('tools/etoh-studio.json'))
 for(const words of Object.values(places)){
  assert.deepEqual(words,[...new Set(words)].sort())
  for(const word of words){
   assert.equal(wordKey(word),word)
   assert.match(word,/[a-z0-9]/)
   assert.ok(Object.hasOwn(terms,word),word)
  }
 }
 assert.ok(terms.delete)
 assert.match(terms['unknown super ultra hyper massive galaxy error'],/Advanced Obby Practice/)
 assert.match(terms['zenith mega great combination'],/Great Showcase/)
 assert.match(terms['zeta side b'],/GCoCIaND/)
 assert.ok(!Object.hasOwn(terms,'floor 159 universal error'))
})

test('medical vocabulary preserves typed forms, topics, and surgical definitions',()=>{
 const {topics,glosses}=load('medicine')
 const word=wordKey('HEPATICOCHOLECYSTOSTCHOLECYSTENTEROSTOMY')
 assert.ok(!Object.hasOwn(glosses,word))
 const part=load('senses').parts.find(p=>p.blocks.some(([lo,hi])=>lo<=word&&word<=hi))
 const [,,start,size]=part.blocks.find(([lo,hi])=>lo<=word&&word<=hi)
 const senses=JSON.parse(inflateRawSync(read(part.file).subarray(start,start+size)))
 assert.match(senses[word][1],/hepatic duct/i)
 for(const [topic,entries] of Object.entries(topics)){
  for(let i=0;i<entries.length;i++){
   assert.equal(wordKey(entries[i]),entries[i])
   if(i&&entries[i-1]>=entries[i])assert.fail(topic+' not strictly sorted at '+i)
  }
 }
 for(const w of [word,'hepaticocholecystostenterostomy','hepatocholangiocystoduodenostomy',
  'laryngohypopharyngoesophagectomy','cystic fibrosis','galactorrhea','pneumonia','hemophilia']){
  assert.ok(topics.Medicine.includes(w),w)
 }
 assert.ok(!topics.Medicine.includes('rhinocerotidae'))
 for(const w of ['arachnophobia','lexidactylophobia','hemophilia','pseudoneutrophilia']){
  assert.ok(topics['Phobias and Philias'].includes(w),w)
 }
 assert.ok(topics.Biology.length>190000)
 assert.ok(topics.Anatomy.length>9000)
})

test('English compounds and apostrophe spellings are playable on an A turn',()=>{
 const words=load('english')
 const examples=['afterblessing','ablebodiedness','aspergers',"'akohekohe",'akohekohe']
 for(const w of examples){
  assert.ok(words.includes(w),w)
  changeEntry(w,[],[])
 }
 try{
  for(const raw of [...examples,"Asperger's",'Asperger\u2019s','\u02bb\u0101kohekohe']){
   const match=new Match({...defaults},[{id:1,points:0,done:0}],()=>{})
   const s=match.s
   Object.assign(s,{phase:'play',req:'a',turn:1,deadline:1000,turnLen:1,turnRemaining:1,end:1000,chain:0,history:[]})
   match.used=new Set()
   assert.equal(match.submit(1,raw,100),true,raw)
   assert.equal(s.last.w,raw.startsWith('Asp')?'aspergers':raw.startsWith('\u02bb')?"'akohekohe":raw)
   assert.equal(s.req,s.last.w.at(-1))
   assert.ok(match.used.has(wordKey(raw)))
  }
 }finally{removeEntries(examples)}
})

test('All words requires opting into phrases and Word Chain stays single-word',()=>{
 const english=load('english')
 const examples=["what you don't know can't hurt you",'if the cap fits you wear it',
  'a child may have too much of its mothers blessing','a camel is a horse designed by committee',
  'all is not gold that glitters','got up on the wrong side of bed'].map(wordKey)
 const spaced=english.reduce((n,w)=>n+Number(w.includes(' ')),0)
 assert.ok(spaced>300000&&spaced<english.length/2)
 try{
  for(const w of examples){
   assert.ok(english.includes(w),w)
   changeEntry(w,[],[])
   const cfg={...defaults,mode:'all_words'}
   assert.equal(valid(w,{cfg},{},new Set()),false)
   cfg.singleOnly=false
   assert.equal(valid(w,{cfg},{},new Set()),true)
   assert.equal(valid(w,{cfg:{...cfg,mode:'normal'},req:w[0]},{},new Set()),false)
  }
 }finally{removeEntries(examples)}
})

test('Word Battle applies the room rule to submissions, bot picks and hints',()=>{
 const topic='Test',words=['ice cream','ice']
 for(const w of words)changeEntry(w,[topic],[])
 try{
  const player={id:1,points:0,done:0},bot={id:2,bot:6}
  const match=new Match({...defaults,mode:'word_battle'},[player,bot],()=>{})
  Object.assign(match.s,{phase:'play',topic,turn:1,deadline:1000,turnLen:1,turnRemaining:1,end:1000,chain:0,history:[]})
  match.used=new Set()
  assert.equal(match.submit(1,'ice-cream',100),false)
  assert.equal(match.submit(1,'  ice   cream ',110),false)
  assert.equal(match.submit(1,'  ice   ',120),true)
  assert.equal(match.s.last.w,'ice')
  assert.equal(match.pick(bot),null)
  assert.equal(match.pick(player,true),null)
  match.s.cfg.singleOnly=false
  assert.equal(match.pick(bot),'ice cream')
  assert.equal(match.pick(player,true),'ice cream')
  assert.equal(valid('ice cream',{...match.s,topic:'Other'},player,match.used),false)
 }finally{removeEntries(words)}
})

test('large deletions compact all game indexes and still allow a later restore',()=>{
 const words=['apple','apricot','azalea','a123a','an entry']
 for(const w of words)changeEntry(w,['Test'],[])
 changeEntry('anchor',['Other'],[])
 removeEntries([...words,'apple','absent'])
 assert.deepEqual(lex.keys,['anchor'])
 assert.deepEqual(lex.index[0].a,['anchor'])
 assert.deepEqual(lex.index[0]['-e'],[])
 assert.deepEqual(lex.targets.a,['anchor'])
 assert.deepEqual(lex.roundWords[6],['anchor'])
 assert.equal(lex.topics.Test,undefined)
 assert.ok(words.every(w=>!has(w)))
 changeEntry('apple',['Test'],['restored'])
 assert.deepEqual(lex.targets.a,['anchor','apple'])
 assert.deepEqual(dictionaryEntry('apple'),{word:'apple',topics:['Test'],definitions:['restored']})
})

test('the English sources are strictly sorted for binary search',()=>{
 for(const name of ['words','english','senses']){
  const data=load(name)
  const list=name==='words'?data.base:name==='senses'?data.words:data
  for(const w of list)assert.equal(cleanWord(w),w)
  for(let i=1;i<list.length;i++){
   if(list[i-1]>=list[i])assert.fail(name+' is not strictly sorted at '+i)
  }
 }
})

test('the browser decoder preserves all base, supplemental and classified senses',()=>{
 const defs=load('definitions'),notes=load('english-notes'),classes=load('word-classes')
 const missing=new Set([...Object.keys(defs),...Object.keys(notes)])
 const decoder=new TextDecoder()
 let previous=''
 for(const part of load('glosses')){
  const bytes=read(part.file)
  assert.equal(bytes.length,part.bytes)
  for(const [first,last,start,size] of part.blocks){
   assert.ok(first>previous)
   const rows=JSON.parse(decoder.decode(inflateSync(bytes.subarray(start,start+size))))
   const keys=Object.keys(rows).sort()
   assert.equal(keys[0],first)
   assert.equal(keys.at(-1),last)
   for(const word of keys){
    assert.ok(missing.delete(word),word)
    const base=Object.hasOwn(defs,word)?defs[word]:null
    const extra=Object.hasOwn(notes,word)?notes[word]:null
    const expected=base&&extra?[...new Set([...base,...extra])]:base||extra
    assert.deepEqual(rows[word][0],expected,word)
    assert.equal(rows[word][1],Object.hasOwn(classes,word)?classes[word]:'',word)
   }
   previous=last
  }
 }
 assert.equal(missing.size,0)
})
