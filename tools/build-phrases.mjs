// From the Pages root: node tools/build-phrases.mjs KAIKKI_DIR BOOK_DIR CHEERIO_DIR [--write]
// See credits.txt for book IDs. Rebuild the glosses after writing English data.
import {readFileSync,createReadStream,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createInterface} from 'node:readline'
import {join,resolve} from 'node:path'
import {createGunzip,gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {cleanWord,stripTert} from '../word-form.js'

const [dump,books,deps]=process.argv.slice(2)
const {load}=createRequire(resolve(deps,'package.json'))('cheerio')
const read=name=>JSON.parse(gunzipSync(readFileSync(name+'.gz')))
const {base,topics}=read('words'),english=read('english'),more=read('senses').words
const known=new Set([...base,...english,...more])
const single=[...known].filter(w=>!w.includes(' ')).length
const before=known.size-single
for(const list of Object.values(topics))for(const w of list)known.add(w)
for(const name of ['ipa','colors','geometry-dash','etoh-fan-creations'])for(const w of Object.keys(read(name)))known.add(w)
const additions=new Map(),counts={}
const tidy=s=>s.replace(/\s+/g,' ').trim()
function spelling(raw){
 const word=tidy(raw.normalize('NFKC').toLowerCase().replace(/\u00ad/g,''))
 if(!word.includes(' ')||word.length>300||/https?:|www\.|[<>{}[\]@=|]/.test(word))return ''
 const key=cleanWord(word.replace(/^["\u201c\u201d]+/,''))
 if(!key.includes(' ')||!/\p{L}{2}/u.test(key)||key!==stripTert(key)||!/^['\u2019]?[\p{Script=Latin}\p{M}0-9]+(?: [\p{Script=Latin}\p{M}0-9]+)+$/u.test(key))return ''
 return key
}
function offer(raw,source,gloss='',part='phr',form=false){
 const key=spelling(raw)
 if(!key||known.has(key)||additions.has(key)&&(form||!additions.get(key).form))return
 additions.set(key,{source,gloss:gloss.length<650?gloss:'',part,form})
}
const exclude=new Set(['misspelling','error-misspelling','error','typo','incorrect','no-gloss','romanization','reconstruction','reconstructed','Internet-Slang'])
const pos={phrase:'phr',proverb:'prov',verb:'v',prep_phrase:'prep',intj:'int',adv:'r',adj:'a',prep:'prep',conj:'conj'}
for(const [file,code,label] of [['kaikki-en-202610','en','English'],['en-middle','enm','Middle English'],['en-old','ang','Old English']]){
 const input=createReadStream(join(dump,file+'.jsonl.gz')).pipe(createGunzip({chunkSize:1<<18}))
 for await(const line of createInterface({input,crlfDelay:Infinity})){
  const e=JSON.parse(line)
  if(e.lang_code!==code||!e.word?.includes(' ')||e.pos==='name')continue
  const senses=e.senses?.filter(s=>s.glosses?.length&&!s.tags?.some(t=>exclude.has(t))&&!s.topics?.includes('Internet'))
  if(!senses?.length)continue
  const tags=new Set(senses.flatMap(s=>s.tags||[]))
  const categories=[...e.categories||[],...senses.flatMap(s=>s.categories||[])].map(c=>c.name||c)
  const idiom=tags.has('idiomatic')||categories.some(c=>/idiom|simile|phrasal|catchphrase|proverb|saying|aphorism|euphemism|rhetorical|binomial|phrasebook/i.test(c))
  if(code==='en'&&!idiom&&!Object.hasOwn(pos,e.pos))continue
  const title=spelling(e.word)
  if(!title)continue
  const prefix=code==='en'?'':label+': '
  const part=pos[e.pos]||'phr'
  offer(e.word,label,prefix+tidy(senses[0].glosses.at(-1)),part)
  if(tags.has('form-of'))continue
  for(const {form,tags:ft} of e.forms||[]){
   if(!form?.includes(' ')||!ft?.some(t=>['alternative','plural','past','participle','present','singular','archaic','obsolete','rare','dialectal'].includes(t))||ft.some(t=>exclude.has(t)))continue
   offer(form,label+' variants',prefix+(ft.includes('alternative')?'Alternative':'Inflected')+' form of '+title+'.',part,true)
  }
 }
 console.log(label,additions.size)
}

// Select entry headings in each edition, not the surrounding commentary.
for(const id of [39281,26150,63190,42108,47018,5402,77369,18362]){
 const $=load(readFileSync(join(books,'pg'+id+'.html'),'utf8'))
 $('header,footer,.pagenum,.footnote,.fnanchor,sup,script,style').remove()
 const term=(value,gloss='',part='phr')=>{
  if(!value)return
  const name=tidy(value.replace(/\[[^\]]*\]/g,'')).replace(/[.!?,;:]+$/,'')
  if(!name||name.length>185||/^\d|^preposition |^section |gutenberg|copyright|\bpage \d|\bvol\.|[|_]/i.test(name))return
  offer(name,String(id),gloss,part)
 }
 if(id===39281)$('p.hang:has(a[id^="proverb_"])').each((_,el)=>{
  $(el).children('.smcap').first().remove()
  term($(el).text().replace(/^\s*\d+\.\s*/,''),'','prov')
 })
 if(id===26150)$('h2,h3').filter((_,e)=>$(e).text().includes('Scottish Proverbs.')).nextUntil('h2,h3','p').each((_,e)=>term($(e).text(),'','prov'))
 if(id===63190)$('blockquote b').each((_,e)=>term($(e).text(),'','prov'))
 if(id===42108)$('p>b:first-child').each((_,e)=>term($(e).text()))
 if(id===47018||id===5402)$('p').each((_,e)=>{
  const re=id===47018?/^([A-Z][A-Z '-]{2,70}), /:/^([A-Z][A-Z '-]{2,70})\. /
  term(tidy($(e).text()).match(re)?.[1])
 })
 if(id===77369)$('p>b').each((_,e)=>term($(e).text()))
 if(id===18362)$('p[id]').each((_,e)=>{
  const n=Number(e.id||$(e).attr('id').slice(2))
  if(n<74||n>15969||$(e).find('br').length)return
  const text=tidy($(e).text())
  if(!/[a-z]/.test(text)||/\w-$/.test(text))return
  term(text)
 })
}
const notes=read('english-notes'),classes=read('word-classes')
const existing=new Set(Object.keys(read('definitions')))
let defined=0
for(const [word,{source,gloss,part}] of additions){
 counts[source]=(counts[source]||0)+1
 english.push(word)
 if(!gloss||existing.has(word)||Object.hasOwn(notes,word))continue
 notes[word]=[gloss]
 classes[word]=part
 defined++
}
assert(before+additions.size<single)
assert(known.has('what you dont know cant hurt you')||additions.has('what you dont know cant hurt you'))
console.log({counts,added:additions.size,defined,single,phrases:before+additions.size})
if(additions.size&&process.argv.includes('--write')){
 const save=(name,data)=>writeFileSync(name+'.gz',gzipSync(JSON.stringify(data),{level:8}))
 save('english',english.sort())
 save('english-notes',notes)
 save('word-classes',classes)
}
