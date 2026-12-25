// From the Pages root: node tools/fetch-etoh.mjs <cache directory> [wiki subdomains...]
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

const [dir,...only]=process.argv.slice(2)
mkdirSync(dir,{recursive:true})
const sites=[
 'jtohs-joke-towers','jtohs-hardest-towers','jtohs-easiest-towers','atos','tbp','cscdroblox',
 'jth-revamp','jjts-too-hard-revamped','too-hard-return','jtohs-waywaytoohard',
 'jtthrevamped','jjt-all-charts','etohs-difficulty-collections','jtohs-postfinality-difficulties',
 'jtohs-custom-chart','jtohs-impossible-towers','jtohs-infinitely-hard-towers',
 'jtohs-too-easy-the-squeakquel','jtohs-way-too-easy','tower-omniverse','tower-omniverse-reborn',
 'jjts-way-too-truest-harder','cscd','calebs-soul-crushing-domain','difficulty-fling'
]
async function query(site,params){
 const url=new URL('https://'+site+'.fandom.com/api.php')
 url.search=new URLSearchParams({action:'query',format:'json',...params})
 for(let i=0;i<4;i++){
  await wait(i?2000*i:300)
  const response=await fetch(url,{signal:AbortSignal.timeout(18000)})
  if(response.status===429||response.status>=500)continue
  if(!response.ok)throw Error(site+' '+response.status)
  const data=await response.json()
  if(data.error)throw Error(data.error.info)
  return data
 }
 throw Error(site+' unavailable')
}
if(!only.length){
 for(const name of ['List of EJT Related Wikis','List of EToH Fangame Wikis']){
  const data=await query('jtohs-joke-towers',{prop:'revisions',rvprop:'content',rvslots:'main',titles:name})
  const text=Object.values(data.query.pages)[0].revisions[0].slots.main['*']
  for(const line of text.split('\n')){
   if(!line.startsWith('*')||/closed|<s>/i.test(line))continue
   const id=line.match(/(?:w:c:|https:\/\/)([a-z0-9-]+)(?:\.fandom\.com|[|:\]])/i)?.[1]
   if(id&&!['jtoh','support','retro-dev','roblox-find-the-games','tower'].includes(id))sites.push(id)
  }
 }
}
for(const site of new Set(only.length?only:sites)){
 if(!/^[a-z0-9-]+$/.test(site))throw Error('Invalid wiki name')
 const file=join(dir,site+'.json')
 if(existsSync(file))continue
 try{
  const pages=new Map()
  let cursor,main,rightsinfo
  do{
   const result=await query(site,{generator:'allpages',gapnamespace:0,gaplimit:500,gapfilterredir:'nonredirects',
    prop:'redirects',rdnamespace:0,rdlimit:500,...(cursor||{meta:'siteinfo',siprop:'general|rightsinfo|statistics'})})
   main??=result.query.general.mainpage
   rightsinfo??=result.query.rightsinfo
   if(result.query.statistics?.articles>20000)throw Error('Check site identity')
   for(const p of Object.values(result.query?.pages||{})){
    if(!pages.has(p.title))pages.set(p.title,new Set())
    for(const r of p.redirects||[])pages.get(p.title).add(r.title)
   }
   cursor=result.continue
  }while(cursor)
  if(!pages.size)throw Error('Empty wiki: '+site)
  const titles=[...pages].map(([title,aliases])=>[title,...aliases]).sort(([a],[b])=>a<b?-1:a>b?1:0)
  writeFileSync(file,JSON.stringify({site,main,rightsinfo,titles}))
  console.log(site,titles.length,'pages,',titles.flat().length-titles.length,'redirects')
 }catch(error){console.error(site,error.message);process.exitCode=1}
}
