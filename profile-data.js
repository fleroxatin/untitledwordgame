export const pictureOK=value=>typeof value==='string'&&value.length<=64000&&/^data:image\/(?:webp|png);base64,[a-z0-9+/]+=*$/i.test(value)

function readGames(key){
 try{
  const rows=JSON.parse(localStorage[key]||'[]')
  return rows.filter(r=>typeof r?.game==='string'&&/^[a-z0-9-]{1,64}$/i.test(r.game)&&
   typeof r.mode==='string'&&r.mode.length<=48&&Number.isSafeInteger(r.score)&&r.score>=0&&
   typeof r.date==='string'&&r.date.length<=32).slice(0,50)
   .map(r=>({...r,played:r.played||Date.parse(r.date)||0}))
 }catch{return []}
}

export class ProfileData{
 constructor(remote,register=false){
  this.suffix=remote?':'+remote.identity:''
  const suffix=register?'':this.suffix
  const games=readGames('uwgGames'+suffix),picture=localStorage['uwgPicture'+suffix]
  this.xp=Math.max(remote?.xp||0,Number(localStorage['uwgXP'+suffix])||0)
  this.picture=pictureOK(picture)?picture:''
  this.pictureDirty=false
  this.pending=new Map()
  if(!remote){
   this.games=games
   this.total=Math.max(games.length,Number(localStorage.uwgGameCount)||0)
   return
  }
  // Import old browser-only history once. The server also deduplicates by game ID.
  const saved=new Map(remote.games.map(row=>[row.game,row]))
  for(const row of [...readGames('uwgUnsentGames'+this.suffix),...games])
   if(!saved.has(row.game))this.pending.set(row.game,row)
  this.games=[...saved.values(),...this.pending.values()].sort((a,b)=>b.played-a.played).slice(0,50)
  this.total=remote.gameCount+this.pending.size
  // A blank saved picture is an explicit reset, not an invitation to reimport an old one.
  if(localStorage['uwgPictureDirty'+this.suffix]!=='1'&&remote.picture!=null)
   this.picture=pictureOK(remote.picture)?remote.picture:''
  this.pictureDirty=this.picture!==(remote.picture||'')
  this.cache()
 }
 cache(){
  try{
   localStorage['uwgXP'+this.suffix]=String(this.xp)
   // A second device can have a newer set of 50 recent games. Keep unsent rows
   // until the server acknowledges them, even if the visible history rolls over.
   if(this.suffix){
    const key='uwgUnsentGames'+this.suffix
    if(this.pending.size)localStorage[key]=JSON.stringify([...this.pending.values()])
    else localStorage.removeItem(key)
   }
   localStorage['uwgGames'+this.suffix]=JSON.stringify(this.games)
   localStorage['uwgGameCount'+this.suffix]=String(this.total)
   localStorage['uwgPicture'+this.suffix]=this.picture
   localStorage['uwgPictureDirty'+this.suffix]=this.pictureDirty?'1':'0'
  }catch{
   // Signed-in players can still save to their account when browser storage is full.
   if(!this.suffix)throw Error('Browser storage is full.')
  }
 }
 setPicture(value){
  this.picture=value
  this.pictureDirty=!!this.suffix
  this.cache()
 }
 addGame(game,mode,score){
  if(this.games.some(row=>row.game===game))return false
  const row={game,mode,score,date:new Date().toLocaleDateString('en-US'),played:Date.now()}
  this.games=[row,...this.games.slice(0,49)]
  this.total++
  this.xp+=score
  if(this.suffix)this.pending.set(game,row)
  this.cache()
  return true
 }
 async sync(account,send){
  while(this.xp>account.xp||this.pending.size||this.pictureDirty){
   const games=Array.from(this.pending.values()).slice(0,50)
   const picture=this.pictureDirty?this.picture:undefined
   const result=await send({xp:this.xp,games,picture})
   if(!result)return
   for(const row of games)this.pending.delete(row.game)
   if(picture===this.picture)this.pictureDirty=false
   account.xp=result.xp
   this.xp=Math.max(this.xp,result.xp)
   this.total=result.gameCount+this.pending.size
   this.cache()
  }
 }
}
