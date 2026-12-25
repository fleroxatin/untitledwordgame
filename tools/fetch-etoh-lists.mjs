// Additional named entries inside charts, game indexes and badge lists.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const root=process.argv[2],dir=join(root,'lists')
mkdirSync(dir,{recursive:true})
const charts={
 'difficulty-fling':['High platforms, levels and dimensions','Coils','Cosmetic Shop','Drip shop','Drip Shop Zone II','Badge list','Maps/Locations','Pet Egg','Easter event 2025','Secret zones','Titles'],
 'jtohs-joke-towers':[
  'List of EToH Fangame Wikis','List of EJT Related Wikis','All EJT Terms','List of Gameplay Styles','List Of Killbricks',
  'Tower Types','Custom Tower Types','Tower Types (SDC)','List of Games','Difficulty Types','Difficulty Fling Game','Difficulty Fling X',
  'Main Difficulty Chart','Extended Difficulty Chart','Community Difficulty Chart/Main','Community Difficulty Chart/Extended',
  'Tower List Remastered','Tower List (Archived)','Simplified Difficulty Chart','Simplified Difficulty Chart/Extended'],
 'jth-revamp':['The Grand JTH Difficulty Chart Archive','Difficulty Chart'],
 'jjts-too-hard-revamped':['Difficulty Chart','Extended Difficulty Chart','Main Difficulty Chart','Beyond Difficulty Chart'],
 'jtohs-waywaytoohard':['Difficulty Chart'],
 'jjt-all-charts':['JAC’s Way Too Hard Wiki','Chart Hub','EJT all lists too hard wiki'],
 'too-hard-return':['Difficulty Chart','Difficulty Chart 2023','Difficulty Chart Remake'],
 'jtthrevamped':['Main Difficulty Chart','Extended Difficulty Chart','Chain Difficulties Archive'],
 'etohs-difficulty-collections':['Full Difficulty Chart','Official Difficulty Chart/Beyond','Official Difficulty Chart/Below','Official Difficulty Chart/Main'],
 'jtohs-hardest-towers':['Difficulties','List of Informationless Towers',"JToH's Hardest Towers (Difficulty Chart)"],
 'jtohs-easiest-towers':['Difficulty Chart'],
 'tbp':['Difficulties','Difficulty Chart'],
 'atos':['Difficulties','Badges'],
 'cscdroblox':['Difficulties','Badges'],
 'jtohs-custom-chart':['Difficulty Chart'],
 'jtohs-too-easy-the-squeakquel':['JTE Difficulty Chart','Extended Difficulty Chart','Old Difficulty Chart'],
 'jtohs-postfinality-difficulties':['Difficulty Chart','Beyond Difficulty Chart']
}
async function json(url){
 await wait(400)
 const r=await fetch(url,{signal:AbortSignal.timeout(35000)})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
for(const id of [7238462719,13203194261,8295824211,15588832832,6672054933,15957446104,
 7809570930,13984052401,135296412558829,88351141825812,14190510175,13299552415,2830417603,10283991824]){
 const file=join(dir,id+'.json')
 if(existsSync(file))continue
 try{
  const {universeId}=await json('https://apis.roblox.com/universes/v1/places/'+id+'/universe')
  const badges=[]
  let cursor=''
  do{
   const page=await json('https://badges.roblox.com/v1/universes/'+universeId+'/badges?'+new URLSearchParams({limit:100,sortOrder:'Asc',cursor}))
   badges.push(...page.data.map(x=>x.name))
   cursor=page.nextPageCursor
  }while(cursor)
  writeFileSync(file,JSON.stringify({id,badges}))
  console.log(id,badges.length)
 }catch(e){console.error(id,e.message)}
}
for(const [site,titles] of Object.entries(charts)){
 const pages=new Map(JSON.parse(readFileSync(join(root,site+'.json'))).titles.map(([title])=>[title,true]))
 for(const title of titles){
  const file=join(dir,site+'_'+encodeURIComponent(title)+'.json')
  if(existsSync(file))continue
  try{
   if(!pages.has(title))throw Error('Check title')
   const result=await json('https://'+site+'.fandom.com/api.php?'+new URLSearchParams({
    action:'parse',page:title,format:'json',prop:'text|links|iwlinks|externallinks',disableeditsection:1
   }))
   if(!result.parse)throw Error(result.error?.info)
   writeFileSync(file,JSON.stringify({site,title,...result.parse}))
  }catch(e){console.error(site,title,e.message)}
 }
}
