export function wordInfo(word){
 const counts=new Map()
 let letters=0
 for(const ch of word.toLowerCase()){
  if(!/\p{L}/u.test(ch))continue
  letters++
  counts.set(ch,(counts.get(ch)||0)+1)
 }
 return {letters,words:word.trim().split(/\s+/).length,characters:[...word].length,counts}
}

export function showWordInfo(element,word){
 element.replaceChildren()
 if(!word)return
 const {letters,words,characters,counts}=wordInfo(word)
 const summary=document.createElement('div')
 for(const [name,n] of [['Letter',letters],['Word',words],['Character',characters],['Unique',counts.size]]){
  const label=document.createElement('span'),value=document.createElement('b')
  value.textContent=n
  label.append(value,' '+name+(n===1||name==='Unique'?'':'s'))
  summary.append(label)
 }
 const frequency=document.createElement('div')
 frequency.className='frequencies'
 for(const [letter,n] of [...counts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b))){
  const item=document.createElement('span')
  item.textContent=letter.toUpperCase()+' \u00d7 '+n
  frequency.append(item)
 }
 element.append(summary,frequency)
}
