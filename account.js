import {esc} from './effects.js'
import * as admin from './admin.js'
import {localData} from './storage.js'
import {ProfileData} from './profile-data.js'

const endpoint='https://uwg-rankings.russet-sugar-9640.chatgpt.site/account'
const encoder=new TextEncoder()
let user,token,progress
export const signedIn=()=>!!user
export const owner=()=>!!user?.gm
export const profileKey=key=>user?key+':'+user.identity:key
export const profile=()=>progress
export function guest(){
 progress=new ProfileData()
 return current()
}
function current(){
 return {name:user?.name||localStorage.uwgName,xp:progress.xp}
}
function restore(data,secret,actor,register=false){
 const next=new ProfileData(data,register)
 user={...data,actor}
 token=secret
 progress=next
}

// The revocable login session is separate from the optional browser admin key.
const sessionKey='uwg-account-session-v1'
async function remember(secret){
 try{
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(secret))
  await localData(sessionKey,{key,iv,data})
  sessionStorage.removeItem('uwgSession')
 }catch{sessionStorage.uwgSession=secret}
}
async function remembered(){
 try{
  const record=await localData(sessionKey)
  if(!record)return
  const {key,iv,data}=record
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data))
 }catch{return}
}
async function forget(secret){
 sessionStorage.removeItem('uwgSession')
 if(await remembered()===secret)await localData(sessionKey,null)
}

async function request(action,params){
 let r,data
 try{
  const body=JSON.stringify({action,...params})
  r=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   body,keepalive:action==='logout'||action==='sync'&&body.length<60000,signal:AbortSignal.timeout(10000)})
  data=await r.json()
 }catch{throw Error('Account service unavailable. Try again.')}
 if(!r.ok)throw Object.assign(Error(data.error||'Unable to connect.'),{status:r.status})
 return data
}
export async function resume(actor){
 const legacy=sessionStorage.uwgSession
 const saved=legacy||await remembered()
 if(saved){
  try{
   restore(await request('resume',{token:saved,actor}),saved,actor)
   if(legacy)await remember(saved)
  }catch(err){
   if(err.status===401)await forget(saved)
   throw err
  }
 }
 await admin.restoreAccess(profileKey('admin'))
 return user?current():guest()
}
export function saveProfile(){
 const account=user,session=token
 if(!account)return
 // Serialize edits so a slow picture upload cannot overwrite a newer change.
 return account.saving??=progress.sync(account,async changes=>{
  const result=await request('sync',{token:session,actor:account.actor,...changes})
  if(account===user)return result
 }).finally(()=>{account.saving=null})
}
export const checkBadge=(actor,username)=>request('badge',{actor,username}).then(r=>r.gm===true,()=>false)
export async function stillActive(actor){
 const session=token
 if(!session)return true
 const result=await request('active',{token:session,actor})
 return session!==token||result.active
}

// Only the login proof is sent; the worker salts and stretches it again.
async function derive(username,password){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits'])
 const salt=encoder.encode('uwg-login-v1:'+username.toLowerCase())
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
export function accountDialog({popup,icon},me,change){
 const $=q=>document.querySelector('#login '+q)
 const message=text=>{if($('[role=alert]'))$('[role=alert]').textContent=text}
 function show(register=false){
  const title=register?'Create account':'Log in'
  const suggested=register&&/^[A-Za-z0-9_]{3,20}$/.test(me.name)?me.name:''
  popup(title,'<form id="login">'+
   '<label>Username<input name="username" value="'+esc(suggested)+'" autocomplete="username" pattern="[A-Za-z0-9_]{3,20}" maxlength="20" required title="3 to 20 letters, digits or underscores"></label>'+
   '<label>Password<input type="password" name="password" autocomplete="'+(register?'new':'current')+'-password" minlength="12" maxlength="128" required placeholder="12 or more characters"></label>'+
   (register?'<label>Confirm password<input type="password" name="confirm" autocomplete="new-password" required maxlength="128"></label>':'')+
   '<div role="alert"></div><div class="buttons"><button type="button">'+(register?'Back to login':'Create account')+'</button><button type="submit" class="blue">'+title+'</button></div></form>')
  const form=document.querySelector('#login'),fields=form.elements
  $('button[type=button]').onclick=()=>show(!register)
  form.onsubmit=async e=>{
   e.preventDefault()
   if(form.ariaBusy==='true')return
   if(register&&fields.password.value!==fields.confirm.value)return message('The passwords do not match.')
   const username=fields.username.value
   form.ariaBusy='true'
   for(const b of form.querySelectorAll('button'))b.disabled=true
   message('')
   try{
    const proof=await derive(username,fields.password.value)
    if(!form.closest('dialog[open]'))return
    const {token:secret,...profile}=await request(register?'register':'login',{username,proof,actor:me.id,...(register?{xp:me.xp}:{})})
    if(!form.closest('dialog[open]')){request('logout',{token:secret}).catch(()=>{});return}
    if(admin.unlocked())await admin.lock().catch(()=>{})
    await remember(secret)
    restore(profile,secret,me.id,register)
    await admin.restoreAccess(profileKey('admin'))
    change(current())
    form.closest('dialog').close()
   }catch(err){if(form.isConnected)message(err.message)}
   finally{
    form.ariaBusy='false'
    for(const b of form.querySelectorAll('button'))b.disabled=false
   }
  }
 }
 if(!user)return show()
 popup('Account','<section id="login"><div class="loginName">'+icon('UserRound')+'<strong>'+esc(user.name)+'</strong><span>'+(owner()?'DEV':'Level '+Math.floor(me.xp/250))+'</span></div>'+
  (!owner()?'<details><summary>Link DEV badge</summary>'+(admin.unlocked()?'':'<label>Owner key<input type="file" accept=".uwgkey"></label>')+
   '<button type="button" class="green" id="linkDev">'+icon('KeyRound')+'Link DEV to '+esc(user.name)+'</button></details>':'')+
  '<div role="alert"></div><div class="buttons"><button type="button" id="logout">Log out</button></div></section>')
 const out=$('#logout'),link=$('#linkDev')
 if(link)link.onclick=async()=>{
  const session=token
  link.disabled=out.disabled=true
  try{
   const file=$('input')?.files[0]
   if(!admin.unlocked()&&!file)throw Error('Select your UWG admin key.')
   const certificate=await admin.ownerCertificate(user.identity,file)
   if(!link.closest('dialog[open]')||session!==token)return
   const updated=await request('claim',{token,certificate})
   if(session!==token)return
   user.gm=updated.gm
   change(current())
   if(link.isConnected)link.closest('dialog').close()
  }catch(err){if(link.isConnected)message(err.message.replace(/\bGM\b/g,'DEV'))}
  finally{link.disabled=out.disabled=false}
 }
 out.onclick=async()=>{
  out.disabled=true
  if(link)link.disabled=true
  const old=token
  try{await saveProfile()}catch{
   if(!confirm('Changes have not synced yet. Log out anyway?')){out.disabled=false;if(link)link.disabled=false;return}
  }
  if(token!==old)return
  await forget(old)
  token=user=null
  await admin.lock().catch(()=>{})
  change(guest())
  out.closest('dialog').close()
  await request('logout',{token:old}).catch(()=>{})
 }
}
