import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rankLetter,scanWords} from '../letter-rank.js'

const empty=()=>({longest:[],shortest:[]})
const names=rows=>rows.map(r=>r.word)
test('A-Z only filters original spellings before paging, exporting and ranking',async()=>{
 const words=['after blessing','after-blessing','abc123',"'akohekohe",'caf\u00e9','UWG','afterblessing','blessing','blessings']
 const all=[],letters=[]
 await scanWords(words,{},w=>all.push(w),()=>true)
 assert.deepEqual(all,words)
 await scanWords(words,{lettersOnly:true},w=>letters.push(w),()=>true)
 assert.deepEqual(letters,['UWG','afterblessing','blessing','blessings'])
 const filters={lettersOnly:true,contains:'bless',suffix:'ing'}
 const result=await rankLetter(words,'s',40,empty(),()=>true,filters)
 assert.deepEqual(names(result.longest),['afterblessing','blessing'])
 assert.equal(result.total,2)
})
test('suffix filtering applies before ranking and page limits',async()=>{
 const words=['abandon','abandonment','ablebodiedness','ableness','absent','absentmindedness']
 const page=[]
 await scanWords(words,{suffix:'ness'},w=>page.push(w)<2,()=>true)
 assert.deepEqual(page,['ablebodiedness','ableness'])
 const result=await rankLetter(words,'n',40,empty(),()=>true,{suffix:'ness'})
 assert.equal(result.total,3)
 assert.deepEqual(names(result.shortest),['absentmindedness','ableness','ablebodiedness'])
})
test('contains uses a literal substring together with the suffix',async()=>{
 const words=['afterblessing','afterblessings','afterglow','blessing','dressing']
 const result=await rankLetter(words,'s',20,empty(),()=>true,{contains:'bless',suffix:'ing'})
 assert.deepEqual(names(result.longest),['afterblessing','blessing'])
 const matches=[]
 await scanWords(words,{contains:'b.ess'},w=>matches.push(w),()=>true)
 assert.deepEqual(matches,[])
})
test('frequency before length, then alphabetical for both orders',async()=>{
 const words=['cat','aba','bananas','baa','cacao','papaya','aardvark','empty']
 const result=await rankLetter(words,'a',40,empty(),()=>true)
 assert.deepEqual(names(result.longest),['aardvark','bananas','papaya','cacao','aba','baa','cat'])
 assert.deepEqual(names(result.shortest),['papaya','bananas','aardvark','aba','baa','cacao','cat'])
 assert.deepEqual(result.longest.map(r=>r.count),[3,3,3,2,2,2,1])
 assert.equal(result.total,7)
})
test('bounded pages preserve all ties without skipping or repeating a word',async()=>{
 const words=Array.from({length:503},(_,i)=>'a'.repeat(i%4+1)+i).reverse()
 const pages=empty()
 for(let i=0;i<words.length;i+=40){
  const next=await rankLetter(words,'a',40,pages,()=>true)
  pages.longest.push(...next.longest)
  pages.shortest.push(...next.shortest)
 }
 for(const order of ['longest','shortest']){
  const sign=order==='longest'?-1:1
  const expected=words.slice().sort((a,b)=>b.split('a').length-a.split('a').length||
   sign*(a.length-b.length)||(a<b?-1:a>b?1:0))
  assert.deepEqual(names(pages[order]),expected)
 }
})
