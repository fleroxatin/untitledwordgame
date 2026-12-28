
import {esc} from './effects.js'
import {profile} from './account.js?v=profiles'
import {pictureOK} from './profile-data.js'

export {pictureOK}
export const myPicture=()=>profile().picture
const graphemes=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null
export function portrait(value,name='',bot=false){
 if(!bot&&pictureOK(value))return '<img alt="" src="'+value+'">'
 const text=name.trim()||(bot?'B':'U')
 const initial=graphemes?graphemes.segment(text).containing(0).segment:String.fromCodePoint(text.codePointAt(0))
 return '<span class="initial'+(bot?' botInitial':'')+'">'+esc(initial.toUpperCase())+'</span>'
}
export const profileArt=name=>'<button type="button" class="avatar" data-act="picture" title="Change profile picture" aria-label="Change profile picture">'+portrait(myPicture(),name)+'</button>'

async function thumbnail(file){
 if(file.size>25*1024*1024)throw Error('Choose an image under 25 MB.')
 const image=new Image(),url=URL.createObjectURL(file)
 try{
  image.src=url
  try{await image.decode()}catch{throw Error('Cannot open this image. Try PNG, JPEG, WebP or ICO.')}
  const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h)
  if(!side)throw Error('Image has no visible size.')
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  for(const size of [192,128,96]){
   canvas.width=canvas.height=size
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,size,size)
   const data=canvas.toDataURL('image/webp',.88)
   if(pictureOK(data))return data
  }
  throw Error('Unable to resize this picture.')
 }finally{URL.revokeObjectURL(url)}
}
export function editPicture({popup,icon},name,done){
 let data=myPicture()
 popup('Profile picture','<form id="pictureForm"><div class="preview"></div>'+
  '<input hidden type="file" accept="image/*,.ico,.jfif,.avif,.bmp,.svg,.webp"><button type="button" class="blue">'+icon('Upload')+'Choose image</button>'+
  '<div role="alert"></div><div class="buttons"><button type="button">Reset</button><button type="submit" class="green">Save picture</button></div></form>')
 const form=document.querySelector('#pictureForm'),file=form.querySelector('input'),error=form.querySelector('[role=alert]')
 const [choose,reset,save]=form.querySelectorAll('button')
 const preview=()=>{
  form.querySelector('.preview').innerHTML=portrait(data,name)
  reset.disabled=!data
  save.disabled=data===myPicture()
 }
 preview()
 choose.onclick=()=>file.click()
 file.onchange=async()=>{
  if(!file.files[0])return
  choose.disabled=reset.disabled=save.disabled=true
  error.textContent=''
  try{data=await thumbnail(file.files[0])}catch(err){error.textContent=err.message}
  file.value='';choose.disabled=false;preview()
 }
 reset.onclick=()=>{error.textContent='';data='';preview()}
 form.onsubmit=e=>{
  e.preventDefault()
  if(save.disabled)return
  try{profile().setPicture(data)}catch(err){error.textContent=err.message;return}
  form.closest('dialog').close()
  done()
 }
}
export const disc=(id,name)=>'<div id="'+id+'" role="group" aria-label="'+name+'"><strong></strong></div>'
