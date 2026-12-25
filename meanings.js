import {dictionaryEntry,definitionCodes} from './dictionary.js'
import {esc} from './effects.js'

// Theme codes in the supplied dictionary format. These are labels, not gameplay topics.
const englishThemes={e03:'\u2605',e05:'Animal',e08:'Body',e12:'Feeling',e13:'Food',e15:'Place',e18:'Person',e20:'Plant',e43:'Weather'}
const themes={...englishThemes,
 10:'Catholicism',20:'Construction',30:'Economics',40:'Historic sites',50:'Proper names',60:'Industry',
 70:'Mining',80:'Education',90:'Transport',100:'Military',110:'Machinery',120:'Christianity',130:'Logic',
 140:'Agriculture',150:'Literature',160:'Physics',170:'Fine arts',180:'Folklore',190:'Animal',200:'Law',
 210:'Buddhism',220:'Society',230:'Biology',240:'Mathematics',250:'Fisheries',260:'Handicrafts',270:'Plant',
 280:'Psychology',290:'Pharmacy',300:'Journalism',310:'Language',320:'History',330:'Theatre and film',
 340:'Art',350:'Sports',360:'Music',370:'Medicine',380:'Personal names',390:'Electricity',400:'Politics',
 410:'Religion',420:'Geography',430:'Place',440:'Book titles',450:'Astronomy',460:'Philosophy',470:'Publishing',
 480:'Communications',490:'Computing',500:'Korean medicine',510:'Aviation',520:'Oceans',530:'Chemistry',
 1001:'Countries and capitals',
 IMS:'The Idolmaster',VOC:'Vocaloid',KRR:'Sgt. Frog',KTV:'Korean TV',NSK:'Nisekoi',KOT:'Korean railway stations',
 DOT:'Dota 2',DRR:'Durarara!!',DGM:'Digimon',RAG:'Ramen and snacks',LVL:'Love Live!',LOL:'League of Legends',
 MRN:'Magical Girl Lyrical Nanoha',MMM:'Puella Magi Madoka Magica',MAP:'MapleStory',MKK:'Mekakucity Actors',
 MNG:'Monogatari',MOB:'Mobile games',HYK:'Hyouka',CYP:'Cyphers',HRH:'Haruhi Suzumiya',STA:'StarCraft',
 OIJ:'Neologisms',KGR:'Kagerou Project',ESB:'Ensemble Stars!',ELW:'Elsword',OIM:'Oreimo',OVW:'Overwatch',
 NEX:'Online games',WMV:'International films',WOW:'World of Warcraft',YRY:'YuruYuri',KPO:'Celebrities',
 JLN:'Light novels',JAN:'Comics and animation',ZEL:'The Legend of Zelda',POK:'Pok\u00e9mon',HAI:'Haikyu!!',
 HSS:'Hearthstone',KMV:'Korean films',HDC:'Kantai Collection',HOS:'Heroes of the Storm'
}
const parts={
 n:'Noun',v:'Verb',a:'Adjective',r:'Adverb',vi:'Intransitive verb',vt:'Transitive verb',p:'Pronoun',
 prop:'Proper noun',prov:'Proverb',contr:'Contraction',
 int:'Interjection',prep:'Preposition',aux:'Auxiliary verb',num:'Numeral',det:'Determiner',conj:'Conjunction',
 art:'Article',part:'Particle',postp:'Postposition',phr:'Phrase',aff:'Affix',bn:'Bound noun',aa:'Auxiliary adjective',end:'Ending'
}
const short={a:'adj',r:'adv',p:'pron',int:'interj'}
const legacyParts=['','n','p','num','part','v','a','det','r','int','aff','bn','aux','aa','end',
 'det n','num det','n r','int n','p r','p int','v a','det int','r int','bn part','num det n','p det']
const themeName=t=>Object.hasOwn(themes,t)?themes[t]:t
const tag=t=>'<span class="tag"><span class="openAngle">\u3008</span>'+esc(t)+'<span class="closeAngle">\u3009</span></span>'

function badges(types){
 const names=new Set()
 for(const type of types){
  const value=/^\d+$/.test(type)?legacyParts[type]||'':String(type)
  for(const part of value.split(' '))names.add(part==='s'?'a':part)
 }
 return [...names].filter(p=>Object.hasOwn(parts,p)).map(p=>
  '<span class="wordClass" title="'+parts[p]+'">'+(short[p]||p)+'.</span>').join('')
}

// The archive marks entries, groups and senses with full-width delimiters.
const entryMark=/\uFF02\d+\uFF02/,groupMark=/\uFF3B\d+\uFF3D/,senseMark=/\uFF08\d+\uFF09/
function splitLevel(text,marker){
 const chunks=text.split(marker)
 if(chunks.length>1&&!chunks[0].trim())chunks.shift()
 return chunks
}
function decode(text,topics){
 let i=0
 return splitLevel(text,entryMark).map(entry=>splitLevel(entry,groupMark).map(group=>
  splitLevel(group,senseMark).map(body=>({body,theme:themeName(topics[i++]),marked:true}))))
}

// Keep source order within each WordNet lexical entry and domain. Unclassified
// definitions remain independent entries, not guesses based on their wording.
function classify(definitions,codes){
 const entries=new Map(),types=[]
 definitions.forEach((body,i)=>{
  const code=codes[i]?.match(/^([a-z]+)(\d\d)?(?::(\d+|w\d+|b))?$/)
  const [,pos,domain,entry]=code||[]
  if(pos)types.push(pos)
  const key=code?pos+':'+(entry||0):i
  if(!entries.has(key))entries.set(key,new Map())
  const groups=entries.get(key)
  if(!groups.has(domain))groups.set(domain,[])
  groups.get(domain).push({body,theme:englishThemes['e'+domain]})
 })
 return {entries:Array.from(entries.values(),groups=>[...groups.values()]),types}
}

function formatted({body,marked}){
 let html=esc(body).replace(/\$\$([^$]+)\$\$/g,(_,expr)=>
  '<span class="equation">'+expr.replace(/\^\{([^}]+)\}/g,'<sup>$1</sup>')
   .replace(/_\{([^}]+)\}/g,'<sub>$1</sub>').replace(/\\geq/g,'\u2265')+'</span>')
 // Plain English glosses also contain literal asterisks (e.g. historical spellings).
 if(marked)html=html.replace(/\*\*([^*]+)\*\*/g,'<sup>$1</sup>').replace(/\*([^*]+)\*/g,'<sub>$1</sub>')
 return html
}
function render(entries,topics){
 const wordTags=new Set(topics)
 const text=entries.map((groups,i)=>{
  const head=entries.length>1?'<span class="index">'+(i+1)+'</span>':''
  return '<span class="wordEntry">'+head+groups.map((senses,j)=>{
   const group=groups.length>1?'<span class="groupIndex">'+(j+1)+'</span>':''
   return group+senses.map((sense,k)=>{
    const index=senses.length>1?'<span class="senseIndex">('+(k+1)+')</span>':''
    if(sense.theme)wordTags.delete(sense.theme)
    const theme=sense.theme?tag(sense.theme):''
    return '<span class="sense">'+index+theme+formatted(sense)+'</span>'
   }).join(' ')
  }).join(' ')+'</span>'
 }).join(' ')
 return [[...wordTags].map(tag).join(' '),text].filter(Boolean).join(' ')
}
export function processWord(mean,theme='',types=[]){
 const topics=Array.isArray(theme)?theme:theme.split(',')
 const entries=decode(mean,topics)
 return {html:render(entries,[]),badges:badges(Array.isArray(types)?types:types.split(','))}
}
function describe(w){
 const {topics,definitions}=dictionaryEntry(w)
 if(definitions.some(d=>entryMark.test(d)))return processWord(definitions.join(' '),topics)
 const codes=definitionCodes(w)?.split(' ')||[]
 const {entries,types}=classify(definitions,codes)
 let html=render(entries,topics.map(themeName))
 if(!definitions.length&&localStorage.uwgNoDefinition==='1')html+=(html?' ':'')+'<em>No definition available</em>'
 return {html,badges:badges(types)}
}
export const meaning=w=>describe(w).html
export function historyContents(w){
 const data=describe(w)
 return '<strong>'+esc(w)+data.badges+'</strong><div>'+data.html+'</div>'
}
