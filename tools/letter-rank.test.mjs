import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rankLetter,scanWords,parseLetters,containsKey,combinedLeaders,needsPhrase} from '../letter-rank.js'
import {wordInfo} from '../word-info.js'
import {wordKey} from '../dictionary.js'

const empty=()=>({longest:[],shortest:[]})
const names=rows=>rows.map(r=>r.word)
test('comma-separated letters count together without double counting duplicates',async()=>{
 assert.deepEqual(parseLetters('a, E, a'),['a','e'])
 assert.deepEqual(parseLetters('  '),[])
 for(const raw of ['abc','a,,b','e,1'])assert.equal(parseLetters(raw),null)
 const result=await rankLetter(['aaa','baa','bee','ace','eagle','cab','dry'],'a,E,a',40,empty(),()=>true)
 assert.deepEqual(names(result.longest),['eagle','aaa','ace','baa','bee','cab'])
 assert.deepEqual(names(result.shortest),['aaa','eagle','ace','baa','bee','cab'])
 assert.deepEqual(result.longest.map(r=>r.count),[3,3,2,2,2,1])
})
test('combined letter shortcut falls back to scanning for an unproven win or tie',()=>{
 const pack={words:{a:[['aaaae','aa']],e:[['eeeea','ee']]}}
 const top=(n,visible=()=>true)=>combinedLeaders([pack],['a','e'],visible,n)
 assert.deepEqual([...top(2)],['aaaae','eeeea'])
 assert.equal(top(2,w=>w!=='aaaae'),undefined)
 assert.equal(top(3),undefined)
 pack.words.a[0][0]='aaaa'
 assert.equal(top(2),undefined)
 assert.deepEqual([...top(1)],['eeeea'])
 const other={words:{a:[['aaa']],e:[['eee']]}}
 assert.equal(combinedLeaders([pack,other],['a','e'],()=>true,1),undefined)
})
test('Contains preserves spaces alone and either side of a word',async()=>{
 const words=['there','the first','on the road','on their own','bathe']
 for(const [query,expected] of [
  [' ',words.slice(1,4)],[' the ',['on the road']],['the ',words.slice(1,3)],[' the',words.slice(2,4)]
 ]){
  const results=[]
  await scanWords(words,{contains:containsKey(query,wordKey)},w=>results.push(w),()=>true)
  assert.deepEqual(results,expected)
 }
})
test('Words count matches exactly and blank permits all entries',async()=>{
 const words=['cabin','longer phrase','a word','a long phrase','z123456','admit']
 for(const [wordsCount,expected] of [[0,words],[1,['cabin','z123456','admit']],[2,['longer phrase','a word']],[3,['a long phrase']],[4,[]]]){
  const found=[]
  await scanWords(words,{wordsCount},w=>found.push(w),()=>true)
  assert.deepEqual(found,expected)
 }
})
test('Letter count ignores nonletters and uses strict bounds',async()=>{
 const words=['42','a1','cat','cafe','ab cd','caf\u00e9',"'twas",'piano','a new day']
 for(const [letterCount,letterMode,expected] of [
  [4,'exact',words.slice(3,7)],[4,'over',words.slice(7)],[4,'under',words.slice(0,3)],
  [0,'exact',['42']],[0,'over',words.slice(1)],[0,'under',[]],[null,'over',words]
 ]){
  const found=[]
  await scanWords(words,{letterCount,letterMode},w=>found.push(w),()=>true)
  assert.deepEqual(found,expected)
 }
})
test('Words and letter comparisons filter independently before ranking',async()=>{
 const words=['a','new','two words','a b c','one two three','four five six seven']
 const filters={wordsCount:2,wordsMode:'over',letterCount:11,letterMode:'under'}
 const ranked=await rankLetter(words,'',40,empty(),()=>true,filters)
 assert.deepEqual(names(ranked.longest),['a b c'])
 const single={wordsCount:2,wordsMode:'under',letterCount:1,letterMode:'over',lettersOnly:true}
 const result=await rankLetter(words,'e',40,empty(),()=>true,single)
 assert.deepEqual(names(result.longest),['new'])
 assert.ok(!needsPhrase(single))
 assert.ok(needsPhrase({wordsCount:1,wordsMode:'over'}))
 assert.ok(!needsPhrase({wordsCount:0,wordsMode:'over'}))
 assert.ok(needsPhrase({wordsCount:2,wordsMode:'exact'}))
})
test('Words count applies before page limits, letter frequency and length sorting',async()=>{
 const words=['see','sea breeze','a sea breeze','sea green','evergreen','deep sea']
 const byLength=await rankLetter(words,'',2,empty(),()=>true,{wordsCount:2,contains:'sea'})
 assert.equal(byLength.total,3)
 assert.deepEqual(names(byLength.longest),['sea breeze','sea green'])
 assert.deepEqual(names(byLength.shortest),['deep sea','sea green'])
 const ranked=await rankLetter(words,'e',40,empty(),()=>true,{wordsCount:2,suffix:'n'})
 assert.deepEqual(names(ranked.longest),['sea green'])
 assert.equal(ranked.longest[0].count,3)
})
test('Length works without Most of and pages both directions independently',async()=>{
 const words=['abacus','tea','coffee','a','bee','two words']
 const first=await rankLetter(words,'',3,empty(),()=>true)
 assert.deepEqual(names(first.longest),['two words','abacus','coffee'])
 assert.deepEqual(names(first.shortest),['a','bee','tea'])
 const next=await rankLetter(words,'',3,first,()=>true)
 assert.deepEqual(names(next.longest),['bee','tea','a'])
 assert.deepEqual(names(next.shortest),['abacus','coffee','two words'])
 const filtered=await rankLetter(words,'',40,empty(),()=>true,{lettersOnly:true,contains:'e'})
 assert.deepEqual(names(filtered.shortest),['bee','tea','coffee'])
 assert.deepEqual(names(filtered.longest),['coffee','bee','tea'])
})
test('admin statistics distinguish letters, words and punctuation',()=>{
 const info=wordInfo("A cat's hat")
 assert.equal(info.letters,8)
 assert.equal(info.words,3)
 assert.equal(info.characters,11)
 assert.equal(info.counts.size,5)
 assert.equal(info.counts.get('a'),3)
 assert.equal(info.counts.get('t'),2)
})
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
