// Run from the Pages root after both fetch scripts. See EToH-sources.txt.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {cleanWord} from '../word-form.js'

const dir=process.argv[2]
const {load}=createRequire(resolve(process.argv[3]||'.','package.json'))('cheerio')
const read=(root,f)=>JSON.parse(readFileSync(join(root,f)))
const entries=new Map(),sources=new Map(),coverage=[]
const text=s=>s.replace(/\s+/g,' ').trim()
const skip=/^(?:wiki(?: rules)?|home|main page|index|navigation|gallery|trivia|templates?|untitled|n\/a|none|unknown|logs?|untitled page|rules|contributors|staff|admins?|announcements?|community|guidelines|update log|changelog|test page|contents|todo|credits|delete|important pages?|introduction|how to edit|more information|page|other \(unplaced\))$|\b(?:wiki rules|wiki staff|manual of style|candidate for deletion|pages? under construction|page construction|skeleton page|copyright policy|user blog|sandbox|thread:|https?:|www\.|discord\.gg|template:|mediawiki:|special:|file:|category:|user:|defaultsort:)/i
const subpage=/\/(?:gallery|images|trivia|walkthrough|tutorial|audio|music|videos?|credits|history|quotes|dialogue|floor overview|soundtrack|transcript|archive|strategies|badges)$/i
function add(raw,source,note=''){
 const name=text(raw)
 if(!name||skip.test(name)||name.length>1500||/[<>{}]/.test(name))return
 if(/\b(?:the class is|this wiki|the wiki|wiki link|wiki revamping|class expectations|permission to|this article|difficulty here|placeholder here|read at the top|how to (?:build|calculate|make|create)|enter a title|^if you|fandom team)\b/i.test(name))return
 if(/\b(?:\d+px|png|jpe?g|webp|revision latest|wiki rules|please|click on this link|you must|you can|you want to|how to make|deletion|staff|template|moderators|fandom team|under construction)\b|^(?:\d+[,. ]*)+gems$|^(?:[\w ]* )?page(?:s| examples)?$|^(?:file|user|blog|rules|category|list) | gallery$/i.test(name))return
 const w=cleanWord(name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/\bclass\s*[-\u2212](?=\d)/g,'class negative ')
  .replace(/['\u2018\u2019\u02bb\u02bc]/g,'').replace(/[^a-z0-9]+/g,' ').trim())
 if(!/[a-z]/.test(w)||w.length>1500)return
 if(!entries.has(w))entries.set(w,{sources:new Set(),note})
 const item=entries.get(w)
 item.sources.add(source)
 if(!item.note&&note&&!item.canonical)item.note=note
 if(!note){
  item.canonical=true
  if(item.note.startsWith('See '))item.note=''
 }
}
const labels={
 'jtohs-joke-towers':'EToH’s Joke Towers (EJT)','jtohs-hardest-towers':'EToH’s Hardest Towers (EHT)',
 'jtohs-easiest-towers':'EToH’s Easiest Towers (EET)',atos:'Another’s Towers of Stupidity (AToS)',
 tbp:'The Baseplate Project (TBP)',cscdroblox:'Caleb’s Soul Crushing Domain (CSCD)',
 'difficulty-fling':'Difficulty Fling',gnzt:'GreatBear’s Noob Zone Towers'
}
const keyProjects={
 'jtohs-joke-towers':['EJT','JJT',"JToH's Joke Towers","EToH's Joke Towers",'Eternal Joke Towers'],
 'jtohs-hardest-towers':['EHT','JHT',"JToH's Hardest Towers","EToH's Hardest Towers"],
 'jtohs-easiest-towers':['EET','JET',"JToH's Easiest Towers","EToH's Easiest Towers"],
 'jth-revamp':['ETH','JTH',"JToH's Too Hard","EToH's Too Hard"],
 'jtohs-waywaytoohard':['EWTH','JWTH',"JToH's Way Too Hard","EToH's Way Too Hard","JToH's Way Too Hard Towers"],
 'jjts-too-hard-revamped':['JTHR',"EJT's Too Hard","JJT's Too Hard"],
 'jtthrevamped':['JTTH','ETTH',"EToH's Too Too Hard","JToH's Too Too Hard"],
 atos:['AToS'],tbp:['TBP'],cscdroblox:['CSCD'],
 'difficulty-fling':['Difficulty Fling','Difficulty Fling Classic','Difficulty Fling Hard Mode','Difficulty Fling Practice',
  'Difficulty Chart Fling','Difficulty Fling Game','Difficulty Fling X','Universal Fling Game','Difficulty Push Fling','Custom Difficulties Fling Game']
}
const sites=readdirSync(dir).filter(f=>f.endsWith('.json')).sort()
for(const file of sites){
 const {site,main,titles,rightsinfo}=read(dir,file)
 assert.equal(rightsinfo.text,'CC-BY-SA')
 const project=main.replace(/\s+Wiki$/i,'')
 const label=labels[site]||project
 sources.set(site,label)
 add(project,label)
 for(const name of keyProjects[site]||[])add(name,label)
 for(const [page,...aliases] of titles){
  if(page===main||skip.test(page)||subpage.test(page))continue
  const name=page.replace(/\s+\(disambiguation\)$/i,'')
  add(name,label)
  for(const alias of aliases)if(!subpage.test(alias))add(alias,label,'See '+name)
  // Subpages often contain the only separate title for a tower or subrealm.
  if(name.includes('/')){
   const child=name.split('/').at(-1)
   if(/\b(?:tower|realm|zone|steeple|ring|spire|citadel|room|difficulty|obby|floor|island|palace|hallway)\b/i.test(child))add(child,label)
  }
  const bare=name.replace(/\s+\((?:difficulty|sub-difficulty|tower|area|realm|event|structure|item|location|badge|game|discontinued|removed)\)$/i,'')
  if(bare!==name)add(bare,label)
 }
 coverage.push([site,titles.length,titles.flat().length-titles.length])
}
const games={15957446104:'tbp',2830417603:'atos',10283991824:'cscdroblox'}
const listDir=join(dir,'lists'),indexes=[],badges=[]
for(const file of readdirSync(listDir).sort()){
 const d=read(listDir,file)
 if(d.id){
  const source=sources.get(games[d.id]||'difficulty-fling')
  for(const badge of d.badges){
   const name=badge.replace(/^Completed /i,'').replace(/(?: - All Jumps|: Mastery Completed)$/i,'')
   add(name,source,'Badge')
  }
  badges.push([d.id,d.badges.length])
  continue
 }
 const {site,title}=d,source=sources.get(site)
 indexes.push([site,title])
 const $=load(d.text['*'])
 $('style,script,sup,noscript,.toc,#toc,.mw-editsection,.reference,.navbox,.mw-empty-elt').remove()
 const plain=el=>text($(el).text())
 const term=(name,kind='')=>add(name,source,kind)
 if(title==='List of EToH Fangame Wikis'){
  for(const el of $('li a').toArray()){
   const match=plain(el).match(/^(.+?)\s*\[([a-z0-9-]+)\]$/i)
   if(!match)continue
   term(match[1],'Fangame')
   term(match[2],'See '+match[1])
  }
  continue
 }
 if(title==='List of EJT Related Wikis'){
  for(const el of $('li a').toArray())term(plain(el).replace(/ Wiki$/i,''),'Related project')
  continue
 }
 // Include red-linked chart entries too: many named difficulties have no article.
 for(const link of d.links)if(link.ns===0&&!subpage.test(link['*']))term(link['*'])
 for(const link of d.iwlinks||[]){
  const name=link['*'].match(/^(?:w:)?c:[\w-]+:([^:]+)$/i)?.[1]
  if(name)term(name)
 }
 const df=site==='difficulty-fling'
 if(df||title==='All EJT Terms'){
  for(const h of $('h2,h3,h4,h5').toArray()){
   const name=plain(h)
   if(!/\b(?:table|trivia|gallery|contents|audio|pre-update|npc dialouge)\b/i.test(name))term(name)
  }
 }
 for(const table of $('table').toArray()){
  if($(table).find('table').length)continue
  const rows=$(table).find('tr').toArray().map(tr=>$(tr).children('th,td').toArray().map(plain))
  const heading=rows.findIndex(row=>row.some(cell=>/^difficulty name$/i.test(cell)))
  if(heading>=0){
   const col=rows[heading].findIndex(cell=>/^difficulty name$/i.test(cell))
   for(const row of rows.slice(heading+1)){
    if(row.length>col&&row.length>=2)term(row[col],'Difficulty')
   }
  }else if(df&&rows.length){
   const columns=rows[0].map((name,i)=>/^(?:title|pet|coil(?: \+ inventory image)?|trail \/ sparkle|(?:coil )?badge name|which dimension\?)$/i.test(name)?i:-1)
   for(const row of rows.slice(1))for(const col of columns)if(col>=0&&row[col])term(row[col])
  }else if(['List Of Killbricks','List of Gameplay Styles','Difficulty Types'].includes(title)){
   for(const row of rows.slice(1))if(row.length>=2&&!/^name$/i.test(row[0]))term(row[0])
  }
 }
 if(title==='Tower List (Archived)'){
  for(const line of $('p').text().split('\n'))if(/\s\([^)]+\)\s*$/.test(line))term(line.split(' (')[0])
 }
 for(const li of $('li').toArray()){
  const raw=text($(li).clone().children('ul,ol').remove().end().text())
  if(!raw||raw.length>260||/^(?:https?|previous version|estimated |update date|credits|user:|add |put |please |you |this |ask |do not |rules|[0-9]+ towers:)/i.test(raw))continue
  if(title==='Tower List Remastered'){
   const pair=raw.match(/^([a-z0-9]{2,24})\s+[-\u2013]\s+(.+)/i)
   if(!pair)continue
   const name=pair[2].split(' (')[0]
   term(name)
   term(pair[1],'See '+name)
  }else if(/^(?:Custom Tower Types|Tower Types|Tower Types \(SDC\)|List of Games)$/.test(title)){
   const name=raw.split(/\s+(?:\(|\[| - |: |\u2013 |\/ )/)[0]
   if(!/^\d| (?:is|are|will|can|must|has|should) /i.test(name))term(name)
  }else if(/chart|way too hard|too hard wiki/i.test(title)&&!['tbp','jtohs-joke-towers'].includes(site)){
   if(/^(?:class\b|see |if |how |there |note|make |don['’]t|these |all |click |welcome |no |please |when |after )|https?:|\. [A-Z]/i.test(raw))continue
   const name=raw.split(/\s+(?:\(|\[|KM |-|:|\u2013|(?:new |old )?\d{8,})/i)[0].replace(/\s+-$/,'')
   if(/^\d{8,}|^(?:read|add|dont|please|my|your)\b/i.test(name))continue
   if(name.length<=120)term(name,'Difficulty')
  }
 }
}
// Reviewed place names bypass the wiki page filters: DELETE is a real difficulty.
const studio=JSON.parse(readFileSync(new URL('./etoh-studio.json',import.meta.url)))
for(const [place,words] of Object.entries(studio)){
 for(const word of words){
  assert.ok(word && cleanWord(word)===word && word.toLowerCase()===word,word)
  if(!entries.has(word))entries.set(word,{sources:new Set()})
  entries.get(word).sources.add(place)
 }
}
const result=Object.create(null)
// Several project abbreviations are also unrelated tower redirects.
const projects={
 ejt:"EToH's Joke Towers",jjt:"JToH's Joke Towers",eht:"EToH's Hardest Towers",jht:"JToH's Hardest Towers",
 eet:"EToH's Easiest Towers",jet:"JToH's Easiest Towers",eth:"EToH's Too Hard",jth:"JToH's Too Hard",
 ewth:"EToH's Way Too Hard",jwth:"JToH's Way Too Hard",atos:"Another's Towers of Stupidity",
 tbp:'The Baseplate Project',cscd:"Caleb's Soul Crushing Domain"
}
for(const word of [...entries.keys()].sort()){
 const {note,sources}=entries.get(word)
 const names=[...sources].slice(0,3)
 result[word]=Object.hasOwn(projects,word)?projects[word]:
  [note,...names].filter(Boolean).join(' \u00b7 ')+(sources.size>3?' +'+(sources.size-3):'')
}
for(const w of ['ejt','eht','eet','eth','ewth','atos','tbp','cscd','difficulty fling','ultra high platform','tower of a down','tower of ten loops'])assert.ok(result[w],w)
const data=gzipSync(JSON.stringify(result),{level:9})
writeFileSync('etoh-fan-creations.gz',data)
const totals=coverage.reduce(([a,b],row)=>[a+row[1],b+row[2]],[0,0])
console.log({entries:entries.size,bytes:data.length,wikis:sites.length,pages:totals[0],redirects:totals[1],indexes:indexes.length,badges:badges.reduce((n,r)=>n+r[1],0)})
const link=(site,title='')=>'https://'+site+'.fandom.com/wiki/'+(title?encodeURIComponent(title.replaceAll(' ','_')):'Special:AllPages')
writeFileSync('EToH-sources.txt',[
 'EToH Fan Creations | UWG','',
 'Adapted from Fandom community contributors, CC BY-SA: https://www.fandom.com/licensing',
 'https://creativecommons.org/licenses/by-sa/3.0/ and https://creativecommons.org/licenses/by-sa/4.0/',
 'For attribution and revisions open the listed wiki, select an article and view its history.',
 'Article names, redirects, chart names and selected table labels were normalized and deduplicated.',
 'Roblox experiences: public badge titles. Project abbreviations include older JToH spellings.',
 'Studio names: tools/etoh-studio.json (normalized difficulty folders, portal titles and structure types).',
 ...Object.entries(studio).map(([place,words])=>place+' | '+words.length+' terms before cross-source deduplication'),
 'No article bodies, artwork or audio are distributed.',
 'Discovery: '+link('jtohs-joke-towers','List of EJT Related Wikis'),
 'Discovery: '+link('jtohs-joke-towers','List of EToH Fangame Wikis'),
 'Closed and unavailable wikis are not full archives. Too Hard and Way Too Hard include successor charts.',
 'Rebuild: node tools/fetch-etoh.mjs CACHE; node tools/fetch-etoh-lists.mjs CACHE;',
 'node tools/build-etoh.mjs CACHE CHEERIO_PROJECT (folder with cheerio installed).','',
 'Wiki directories (articles / redirects, before filtering):',
 ...coverage.map(([site,n,r])=>sources.get(site)+' | '+n+' / '+r+' | '+link(site)),
 '','Additional indexes:',...indexes.map(([site,title])=>link(site,title)),
 '','Roblox places (badge count):',...badges.map(([id,n])=>'https://www.roblox.com/games/'+id+' | '+n),''
].join('\n'))
