// Only retain a window of leading results. The packed dictionaries can hold
// millions of words, so never expand all matches into individual objects.
export function windowFor(limit,direction,after,byLength=false){
 const rows=[]
 const compare=(word,count,item)=>(byLength?direction*(count-item.count):
  item.count-count||direction*(word.length-item.word.length))||(word<item.word?-1:word>item.word?1:0)
 function offer(word,count){
  if(after&&compare(word,count,after)<=0)return
  if(rows.length===limit&&compare(word,count,rows[limit-1])>=0)return
  let lo=0,hi=rows.length
  while(lo<hi){
   const mid=(lo+hi)>>>1
   if(compare(word,count,rows[mid])<0)hi=mid
   else lo=mid+1
  }
  rows.splice(lo,0,{word,count})
  if(rows.length>limit)rows.pop()
 }
 return {rows,offer}
}

export function parseLetters(input){
 if(!input.trim())return []
 const parts=input.toLowerCase().split(',').map(ch=>ch.trim())
 return parts.every(ch=>/^[a-z]$/.test(ch))?[...new Set(parts)]:null
}

export function containsKey(raw,normalize){
 if(!raw)return ''
 if(!raw.trim())return ' '
 return (/^\s/.test(raw)?' ':'')+normalize(raw)+(/\s$/.test(raw)?' ':'')
}
function compareCount(actual,target,mode){
 return mode==='over'?actual>target:mode==='under'?actual<target:actual===target
}
export function needsPhrase({wordsCount,wordsMode}){
 return !!wordsCount&&wordsMode!=='under'&&!compareCount(1,wordsCount,wordsMode)
}
function matches(word,{suffix,contains,lettersOnly,wordsCount,wordsMode,letterCount,letterMode}){
 if(suffix&&!word.endsWith(suffix))return false
 if(contains&&!word.includes(contains))return false
 if(lettersOnly&&!/^[a-zA-Z]+$/.test(word))return false
 // Stop counting as soon as the comparison is decided, without allocating
 // arrays for millions of normalized dictionary keys.
 if(wordsCount){
  let count=1
  for(let i=word.indexOf(' ');i!==-1&&count<=wordsCount;i=word.indexOf(' ',i+1))count++
  if(!compareCount(count,wordsCount,wordsMode))return false
 }
 if(letterCount==null)return true
 if(lettersOnly)return compareCount(word.length,letterCount,letterMode)
 if(word.length<letterCount)return letterMode==='under'
 let letters=0
 for(const ch of word){
  if(/\p{L}/u.test(ch)&&++letters>letterCount)return letterMode==='over'
 }
 return compareCount(letters,letterCount,letterMode)
}

// Yield even for rare substrings and endings that require scanning entire packs.
export async function scanWords(words,filters,visit,progress){
 if(filters.wordsMode==='under'&&filters.wordsCount===1)return true
 if(filters.letterMode==='under'&&filters.letterCount===0)return true
 let scanned=0,frame=performance.now()
 for(const word of words){
  if(matches(word,filters)&&visit(word)===false)break
  if(++scanned%2048===0&&performance.now()-frame>=12){
   if(!progress(scanned))return false
   await new Promise(done=>setTimeout(done,0))
   frame=performance.now()
  }
 }
 return true
}

// Collect both tie orders together so changing length order is instant.
export async function rankLetter(words,letter,limit,previous,progress,filters={}){
 const letters=parseLetters(letter)
 if(!letters)throw Error('Choose individual letters separated by commas.')
 const byLength=!letters.length
 const selected=new Uint8Array(128)
 for(const c of letters)selected[c.charCodeAt(0)]=1
 const longest=windowFor(limit,-1,previous.longest.at(-1),byLength)
 const shortest=windowFor(limit,1,previous.shortest.at(-1),byLength)
 let total=0
 const done=await scanWords(words,filters,word=>{
  let count=0
  if(byLength)count=word.length
  else if(letters.length===1){
   for(let i=word.indexOf(letters[0]);i!==-1;i=word.indexOf(letters[0],i+1))count++
  }else{
   for(let i=0;i<word.length;i++)count+=selected[word.charCodeAt(i)]||0
  }
  if(count){
   total++
   longest.offer(word,count)
   shortest.offer(word,count)
  }
 },progress)
 if(done)return {longest:longest.rows,shortest:shortest.rows,total}
}

// Each pack stores 256 leaders per order. Once 200 visible leaders remain,
// no unindexed word in that pack can enter the first five pages.
let packIndex
async function unpack(name){
 const response=await fetch(name+'.gz'+(name==='geography'?'':name==='letter-index'?'?v=length':'?v=chem-forms'))
 if(!response.ok)throw Error('Missing '+name)
 const bytes=new Uint8Array(await response.arrayBuffer())
 if(bytes[0]!==31)return bytes
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function loadIndex(){
 const index=await new Response(await unpack('letter-index')).json()
 await Promise.all([['Chemistry','chem10'],['Geography','geography']].map(async ([topic,name])=>{
  const hash=await crypto.subtle.digest('SHA-256',await unpack(name))
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  if(index[topic].hash!==hex)delete index[topic]
 }))
 return index
}
// A word outside every selected letter's list cannot exceed the sum of
// their last scores. Strictly beat that bound so ties are never dropped.
export function combinedLeaders(packs,letters,visible,limit,filters={}){
 const words=new Set()
 let ceiling=0
 for(const pack of packs){
  let bound=0
  for(const ch of letters){
   const list=pack.words[ch]?.[0]
   if(!list)return
   if(list.length)bound+=list.at(-1).split(ch).length-1
   for(const word of list)words.add(word)
  }
  ceiling=Math.max(ceiling,bound)
 }
 const winners=new Set()
 for(const word of words){
  if(!matches(word,filters)||!visible(word))continue
  let score=0
  for(const ch of letters)score+=word.split(ch).length-1
  if(score>ceiling)winners.add(word)
 }
 if(winners.size>=limit)return winners
}
export async function leaders(letter,counts,visible,limit,filters={}){
 packIndex??=loadIndex().catch(()=>null)
 const index=await packIndex
 const letters=parseLetters(letter)
 if(!letters)return
 const packs=[]
 for(const [topic,count] of Object.entries(counts)){
  const pack=index?.[topic]
  if(!pack||pack.count!==count)return
  packs.push(pack)
 }
 if(letters.length>1)return combinedLeaders(packs,letters,visible,limit,filters)
 const words=new Set()
 for(const pack of packs){
  const orders=letters.length?pack.words[letters[0]]:filters.lettersOnly?pack.azLength:pack.length
  if(!orders)return
  for(const order of orders){
   const valid=order.filter(word=>matches(word,filters)&&visible(word))
   if(valid.length<limit)return
   for(const word of valid)words.add(word)
  }
 }
 return words
}
