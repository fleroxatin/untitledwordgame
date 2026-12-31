import {chemistryCount} from './chemistry.js'
import {rankLetter,leaders,scanWords,parseLetters,containsKey,needsPhrase} from './letter-rank.js?v=count-ranges'
import {showWordInfo,wordInfo} from './word-info.js'
import {lex,norm,wordKey,hasStandard,packOnly,visiblePackWord,dictionaryEntry,wordCount,expandWord} from './dictionary.js'
import {esc} from './effects.js'
import {missions} from './game.js'
import {geographyCount,packCount,installBiology,packWords} from './biology.js'
import {announcementEditor} from './announcements.js'
import {profileKey} from './account.js?v=profiles'
import {unlocked,unlock,lock,addWords,saveEntry,importKey,importWords,pendingWords,refreshWords,wordVersion,packChanged,missingBatches,tagBatches} from './admin.js'

const $=sel=>document.querySelector('#admin '+sel)
const tool=(key,icon,title)=>'<button type="button" class="plain" data-tool="'+key+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+icon+'</button>'
const action=(key,text)=>'<button type="button" data-tool="'+key+'">'+text+'</button>'
const note=text=>{if($('#adminNote'))$('#adminNote').textContent=text}

export function panel({popup,icon,room,self,authChanged,issue},section='words'){
 const s=room()
 const open=tab=>panel({popup,icon,room,self,authChanged,issue},tab)
 function show(content){
  popup('Admin'+(unlocked()?'':' access'),'<section id="admin">'+content+'<div id="adminNote" role="status"></div></section>')
 }
 if(!unlocked()){
  show('<label>Private admin key<input type="file" accept=".uwgkey" id="ownerFile"></label>'+
   '<label class="rememberAdmin"><input type="checkbox" id="rememberAdmin" checked>Remember Admin in this browser</label>')
  $('#ownerFile').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   try{
    const remember=$('#rememberAdmin').checked
    e.target.disabled=true
    const saved=await unlock(file,remember,profileKey('admin'))
    authChanged()
    open(section)
    if(remember&&!saved)note('Browser storage unavailable. Admin is unlocked for this tab only.')
   }catch(err){note(err.message);e.target.value=''}
   finally{e.target.disabled=false}
  }
  return
 }
 if(!s&&section==='room')section='words'
 show('<div class="adminNav">'+action('words','Dictionary')+action('announcements','Announcements')+(s?action('room','Room & players'):'')+tool('signOut',icon('Lock'),'Lock admin')+'</div><div id="adminBody"></div>')
 $('[data-tool="'+section+'"]').setAttribute('aria-pressed','true')
 $('[data-tool="signOut"]').onclick=async()=>{
  try{await lock()}
  catch{alert('Could not clear saved Admin access. Clear site data before sharing this browser.')}
  authChanged()
  document.querySelector('dialog').close()
 }
 $('[data-tool="words"]').onclick=()=>open('words')
 $('[data-tool="announcements"]').onclick=()=>open('announcements')
 if(s)$('[data-tool="room"]').onclick=()=>open('room')
 if(section==='announcements')return announcementEditor($('#adminBody'))
 if(section==='room'){
  renderRoom(s,self,issue,icon)
  return
 }
 dictionaryManager(icon)
}

function dictionaryManager(icon){
 const fmt=n=>n.toLocaleString('en-US')
 const body=$('#adminBody')
 const countFilter=(id,label,min)=>'<div class="countFilter" role="group" aria-label="'+label+'">'+
  '<label>'+label+'<input id="'+id+'" type="number" min="'+min+'" step="1" inputmode="numeric" autocomplete="off" placeholder="Any"></label>'+
  '<div class="countMode"><label><input id="'+id+'Over" type="checkbox">Over</label>'+
  '<label><input id="'+id+'Under" type="checkbox">Under</label></div></div>'
 body.innerHTML='<section id="dictionaryManager">'+
  '<div id="catalog"><div class="catalogHead"><strong id="dictionaryCount"></strong>'+
  tool('refresh',icon('RefreshCw'),'Sync dictionary')+tool('export',icon('Download'),'Download matching words')+'</div>'+
  '<div class="catalogFilters"><label>Starts with<input id="wordSearch" type="search" maxlength="1500" spellcheck="false" autocomplete="off"></label>'+
  '<label>Contains<input id="wordContains" type="search" maxlength="1500" spellcheck="false" autocomplete="off"></label>'+
  '<label>Ends with<input id="wordEnd" type="search" maxlength="1500" spellcheck="false" autocomplete="off"></label>'+
  '<label>Topic<select id="topicFilter" aria-label="Filter by topic"></select></label>'+
  '<label>Most of<input type="search" id="rankLetter" aria-label="Most occurrences of letters" list="letterList" maxlength="100" autocomplete="off" spellcheck="false" placeholder="A, E, I"><datalist id="letterList"></datalist></label>'+
  '<label>Length<select id="rankOrder"><option value="">Default</option><option value="longest">Longest</option><option value="shortest">Shortest</option></select></label>'+
  countFilter('wordsCount','Words count',1)+countFilter('letterCount','Letter count',0)+
  '<label class="lettersOnly"><input id="lettersOnly" type="checkbox">A&ndash;Z only</label></div>'+
  '<div id="dictionaryRows" aria-label="Dictionary entries"></div>'+
  '<div class="catalogPages">'+tool('prev',icon('ChevronRight'),'Previous page')+'<span id="pageNumber"></span>'+tool('next',icon('ChevronRight'),'Next page')+'</div></div>'+
  '<form id="wordEditor"><div class="editorHead"><strong id="editorTitle">Add words</strong>'+tool('new',icon('Plus'),'New words')+'</div>'+
  '<label id="batchRow" hidden>Untagged submissions<select id="batchChoice"></select></label>'+
  '<label><span id="wordLabel">Words (one per line)</span><textarea name="words" rows="4" required spellcheck="false"></textarea></label>'+
  '<div class="wordInfo"></div>'+
  '<div class="addTopic"><label><span id="topicLabel">Topic</span><input name="topic" list="wordTopics" placeholder="Optional" autocomplete="off"><datalist id="wordTopics"></datalist></label>'+
  '<label id="noTopicRow"><input id="noTopic" type="checkbox">No topic</label></div>'+
  '<label><span id="definitionLabel">Definition</span><textarea name="definition" rows="4" placeholder="Optional"></textarea></label>'+
  '<div class="adminNav"><button class="green" type="submit"></button>'+action('cancel','Cancel')+tool('delete',icon('Trash2'),'Delete word')+'</div>'+
  '<div id="wordImport" class="adminNav"><button type="button" id="importWords">'+icon('Upload')+'Import .uwgdxe</button><input hidden type="file" id="wordFile" accept=".uwgdxe">'+
  '<a href="example.uwgdxe" download>Template</a>'+action('fixTopics','Fix missing topics')+'</div></form></section>'
 const form=$('#wordEditor'),f=form.elements,filter=$('#topicFilter'),search=$('#wordSearch'),rows=$('#dictionaryRows')
 const submit=form.querySelector('[type=submit]'),file=$('#wordFile')
 const noTopic=$('#noTopic'),noTopicRow=$('#noTopicRow')
 let topicDraft=''
 function setNoTopic(checked){
  if(checked&&!f.topic.disabled){
   topicDraft=f.topic.value
   f.topic.value=''
  }else if(!checked&&f.topic.disabled)f.topic.value=topicDraft
  f.topic.disabled=noTopic.checked=checked
  f.topic.placeholder=checked?'No topic':'Optional'
 }
 noTopic.onchange=()=>setNoTopic(noTopic.checked)
 const button=k=>$('[data-tool="'+k+'"]')
 const letter=$('#rankLetter'),order=$('#rankOrder'),ending=$('#wordEnd'),contains=$('#wordContains')
 const lettersOnly=$('#lettersOnly'),wordsCount=$('#wordsCount'),letterCount=$('#letterCount')
 const mode=input=>$('#'+input.id+'Over').checked?'over':$('#'+input.id+'Under').checked?'under':'exact'
 const wordFilters=()=>({
  suffix:wordKey(ending.value),contains:containsKey(contains.value,wordKey),lettersOnly:lettersOnly.checked,
  wordsCount:wordsCount.valueAsNumber||0,wordsMode:mode(wordsCount),
  letterCount:letterCount.value===''?null:letterCount.valueAsNumber,letterMode:mode(letterCount)
 })
 for(const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')$('#letterList').append(new Option(ch,ch))
 let ranking=null,request=0,preferredOrder=''
 const size=40
 let page=[],pages=[''],selected=null,sorted,source,sourceVersion,busy=false
 const topicKey=profileKey('uwgLastDictionaryTopic'),batchChoice=$('#batchChoice')
 let remembered='',repair=null
 try{remembered=localStorage.getItem(topicKey)||''}catch{}
 function remember(topic){
  remembered=topic
  try{localStorage.setItem(topicKey,topic)}catch{}
 }
 function options(){
  const active=filter.value
  const topics=Object.keys(lex.topics).sort()
  if(packCount()&&!topics.includes('Biology'))topics.push('Biology')
  filter.replaceChildren(new Option('All topics',''),new Option('No topics','<>'),...topics.map(t=>new Option(t,t)))
  if(active==='<>'||topics.includes(active))filter.value=active
  $('#wordTopics').replaceChildren(...topics.map(t=>new Option(t,t)))
  let missing=0
  for(const words of missingBatches().values())missing+=words.length
  button('fixTopics').hidden=!missing
  button('fixTopics').textContent='Fix missing topics ('+fmt(missing)+')'
 }
 function topicName(t){
  if(norm(t)==='plants')return 'Biology'
  if(['custom','extra words'].includes(norm(t)))return ''
  return Object.keys(lex.topics).find(k=>norm(k)===norm(t))||t.trim()
 }
 function editor(entry=null){
  repair=null
  setNoTopic(false)
  noTopicRow.hidden=!!entry
  $('#batchRow').hidden=true
  f.definition.closest('label').hidden=false
  f.topic.required=false
  selected=entry
  $('#editorTitle').textContent=entry?'Edit word':'Add words'
  $('#wordLabel').textContent=entry?'Word':'Words (one per line)'
  f.words.readOnly=!!entry
  f.words.rows=entry?2:4
  f.words.value=entry?.word||''
  showWordInfo(form.querySelector('.wordInfo'),entry?.word)
  f.topic.value=entry?entry.topics.join(', '):remembered
  f.definition.value=entry?.definitions.join('\n')||''
  $('#topicLabel').textContent=entry?'Topics (comma separated)':'Topic'
  $('#definitionLabel').textContent=entry?'Definitions (one per line)':'Definition'
  $('#wordImport').hidden=!!entry
  button('cancel').hidden=button('delete').hidden=button('new').hidden=!entry
  submit.textContent=entry?'Save changes':'Publish words'
  for(const [i,b] of rows.querySelectorAll('button').entries())b.setAttribute('aria-pressed',String(page[i]===entry?.word))
 }
 function scope(){
  const id=Number(batchChoice.value)
  return id?new Map([[id,repair.batches.get(id)]]):repair.batches
 }
 function preview(){
  const sample=[]
  let count=0
  for(const words of scope().values()){
   count+=words.length
   if(sample.length<100)sample.push(...words.slice(0,100-sample.length))
  }
  $('#wordLabel').textContent=fmt(count)+' untagged '+(count===1?'word':'words')+(count>100?' (first 100 shown)':'')
  f.words.value=sample.join('\n')
  f.words.scrollTop=0
  return count
 }
 batchChoice.onchange=preview
 button('fixTopics').onclick=()=>{
  const batches=missingBatches()
  if(!batches.size){options();note('No missing topics.');return}
  const untagged=noTopic.checked
  setNoTopic(false)
  noTopicRow.hidden=true
  repair={batches,untagged,draft:[f.words.value,f.topic.value,f.definition.value]}
  batchChoice.replaceChildren()
  for(const [id,words] of [...batches].reverse()){
   const first=words[0].length>28?words[0].slice(0,28)+'...':words[0]
   batchChoice.add(new Option('#'+id+' ('+fmt(words.length)+') '+first,id))
  }
  if(batches.size>1)batchChoice.add(new Option('All untagged submissions','0'))
  $('#editorTitle').textContent='Fix missing topics'
  $('#batchRow').hidden=false
  f.words.readOnly=true
  f.topic.required=true
  f.definition.closest('label').hidden=true
  $('#wordImport').hidden=true
  button('cancel').hidden=false
  submit.textContent='Apply topic'
  preview();note('');f.topic.focus()
 }
 function* matching(after,filters){
  const prefix=wordKey(search.value),topic=filter.value
  const list=topic&&topic!=='<>'?lex.topics[topic]||[]:lex.keys
  if(source!==list||sourceVersion!==wordVersion()||sorted.length!==list.length){
   sorted=list.slice().sort()
   source=list;sourceVersion=wordVersion()
  }
  let lo=0,hi=sorted.length
  while(lo<hi){
   const mid=(lo+hi)>>>1
   if(sorted[mid]<prefix||sorted[mid]<=after)lo=mid+1
   else hi=mid
  }
  const pack=packWords(topic,prefix,after,needsPhrase(filters))
  let next=pack.next().value
  // All-topics merges already pass every standard word in order. Only
  // topic-specific lists need a separate lookup for hidden pack entries.
  const checkStandard=!!topic
  for(let i=lo;i<sorted.length;i++){
   const w=sorted[i]
   if(!w.startsWith(prefix))break
   if(topic==='<>'&&lex.tags.has(w))continue
   while(next&&next<w){
    if(visiblePackWord(next,checkStandard))yield next
    next=pack.next().value
   }
   if(next===w)next=pack.next().value
   yield w
  }
  while(next){
   if(visiblePackWord(next,checkStandard))yield next
   next=pack.next().value
  }
 }
 // Shared additions, edits and the local Biology pack are always read live.
 function* candidates(topic,packed){
  yield* (topic?lex.topics[topic]||[]:lex.keys)
  yield* packed
  if(!topic&&packCount()){
   for(const w of packWords('Biology','',''))if(!packed.has(w)&&visiblePackWord(w))yield w
  }
 }
 async function scan(target){
  target.scanning=true
  page=[]
  rows.innerHTML='<p role="status">'+(target.letters.length?'Counting letters...':'Sorting by length...')+'</p>'
  const status=rows.firstChild
  const active=()=>ranking===target&&form.isConnected&&form.closest('dialog')?.open&&unlocked()
  button('prev').disabled=button('next').disabled=button('export').disabled=true
  $('#pageNumber').textContent='Searching...'
  try{
   const topic=filter.value,ch=target.letters.join(',')
   const previewSize=target.letters.length>1?size:size*5
   let packed
   if(target.total===null&&!wordKey(search.value)&&!target.filters.suffix&&!target.filters.contains&&['','Chemistry','Geography'].includes(topic)){
    const counts={Chemistry:chemistryCount(),Geography:geographyCount()}
    packed=await leaders(ch,topic?{[topic]:counts[topic]}:counts,visiblePackWord,previewSize,target.filters)
    if(!active())return
   }
   const words=packed?candidates(topic,packed):matching('',target.filters)
   const result=await rankLetter(words,ch,packed?previewSize:size*5,target,n=>{
    if(!active())return false
    status.textContent='Checked '+fmt(n)+' words...'
    return true
   },target.filters)
   if(!result||!active())return
   target.longest.push(...result.longest)
   target.shortest.push(...result.shortest)
   target.total=packed?Infinity:result.total
   target.scanning=false
   list()
  }catch(err){
   if(!active())return
   ranking=null
   status.textContent='Search failed. '+err.message
   $('#pageNumber').textContent=''
  }
 }
 async function list(reset=false){
  if(!form.isConnected)return
  const current=++request,filters=wordFilters()
  if(reset)pages=['']
  $('#dictionaryCount').textContent=fmt(wordCount())+' words'+(pendingWords()?' · '+fmt(pendingWords())+' pending':'')
  const letters=parseLetters(letter.value)
  // Default is alphabetical browsing. Letter frequency uses longest as
  // its initial tie-break without changing the user's saved length choice.
  order.options[0].hidden=!!letters?.length
  order.value=preferredOrder||(order.options[0].hidden?'longest':'')
  const download=button('export')
  const invalidCount=!wordsCount.validity.valid,invalidLetters=!letterCount.validity.valid
  const conflict=filters.lettersOnly&&needsPhrase(filters)
  letter.setAttribute('aria-invalid',String(!letters))
  wordsCount.setAttribute('aria-invalid',String(invalidCount||conflict))
  letterCount.setAttribute('aria-invalid',String(invalidLetters))
  if(!letters||invalidCount||invalidLetters||conflict){
   page=[];ranking=null
   const message=!letters?'Enter individual letters separated by commas.':
    invalidCount?'Words count must be a positive whole number.':
    invalidLetters?'Letter count must be a whole number of zero or more.':'A&ndash;Z only excludes multiword entries.'
   rows.innerHTML='<p role="alert">'+message+'</p>'
   button('prev').disabled=button('next').disabled=download.disabled=true
   $('#pageNumber').textContent=''
   return
  }
  const byRank=!!order.value
  download.title=byRank?'Download ranked page':'Download matching words'
  download.setAttribute('aria-label',download.title)
  let ranked
  if(byRank){
   const key=JSON.stringify([letters,wordKey(search.value),filters,filter.value,wordVersion(),packCount(),wordCount()])
   if(ranking?.key!==key){
    ranking={key,filters,letters,longest:[],shortest:[],total:null}
    pages=['']
   }
   if(ranking.scanning)return
   const start=(pages.length-1)*size,items=ranking[order.value]
   if(ranking.total===null||start>=items.length&&start<ranking.total)return scan(ranking)
   ranked=items.slice(start,start+size)
   page=ranked.map(item=>item.word)
   button('next').disabled=start+size>=ranking.total
   $('#pageNumber').textContent=(Number.isFinite(ranking.total)?fmt(ranking.total)+' matches · ':'')+'Page '+fmt(pages.length)
  }else{
   ranking=null
   const results=[]
   let searching=false
   const done=await scanWords(matching(pages.at(-1),filters),filters,w=>results.push(w)<=size,n=>{
    if(current!==request||!form.closest('dialog')?.open||!unlocked())return false
    if(!searching){
     searching=true
     page=[]
     rows.innerHTML='<p>Searching...</p>'
     button('prev').disabled=button('next').disabled=download.disabled=true
    }
    $('#pageNumber').textContent='Checked '+fmt(n)+' words...'
    return true
   })
   if(!done||current!==request||!form.isConnected)return
   if(!results.length&&pages.length>1){pages.pop();return list()}
   page=results.slice(0,size)
   button('next').disabled=results.length<=size
   $('#pageNumber').textContent='Page '+fmt(pages.length)
  }
  button('prev').disabled=pages.length===1
  download.disabled=!page.length
  rows.innerHTML=page.map((w,i)=>{
   const {topics,definitions}=dictionaryEntry(w)
   let stats=''
   if(ranked){
    const {counts,letters:n}=wordInfo(w)
    const chars=w.length+(w.length===1?' char':' chars')
    let summary=chars,detail=n+(n===1?' letter':' letters')
    if(letters.length){
     summary=letters.length===1?letters[0].toUpperCase()+' × '+ranked[i].count:ranked[i].count+' total'
     detail=letters.length>1?letters.map(l=>l.toUpperCase()+' × '+(counts.get(l)||0)).join(' · '):chars
    }
    stats='<span class="letterStats"><b>'+summary+'</b><small title="'+detail+'">'+detail+'</small></span>'
   }
   return '<button type="button" data-idx="'+i+'" aria-pressed="'+(w===selected?.word)+'" title="'+esc(w)+'"><span><b>'+esc(w)+'</b>'+
    (topics.length?'<small class="tag">'+esc(topics.join(', '))+'</small>':'')+
    (definitions.length?'<small>'+esc(definitions[0])+'</small>':'')+'</span>'+
    stats+icon('Pencil')+'</button>'
  }).join('')||'<p>No matching words.</p>'
  rows.scrollTop=0
 }
 async function run(fn){
  if(busy||!unlocked())return
  busy=true;note('')
  body.inert=true
  try{await fn()}
  catch(err){if(form.isConnected)note(err.message)}
  finally{
   busy=false;body.inert=false
   if(form.isConnected){options();list()}
  }
 }
 rows.onclick=async e=>{
  const b=e.target.closest('[data-idx]')
  if(!b||busy)return
  const word=page[b.dataset.idx]
  await run(async()=>{
   await expandWord(word)
   if(form.isConnected)editor(dictionaryEntry(word))
  })
  if(selected?.word!==word||!form.isConnected)return
  f.topic.focus({preventScroll:true})
  if(matchMedia('(max-width: 720px)').matches)form.scrollIntoView({block:'start'})
 }
 button('prev').onclick=()=>{pages.pop();list()}
 button('next').onclick=()=>{pages.push(page.at(-1));list()}
 // Without a prefix, every keystroke can otherwise start a full dictionary scan.
 let searchTimer
 search.oninput=contains.oninput=ending.oninput=letter.oninput=wordsCount.oninput=letterCount.oninput=()=>{
  clearTimeout(searchTimer)
  if(!preferredOrder&&!letter.value&&(search.value.trim()||!(ending.value.trim()||contains.value||wordsCount.value||letterCount.value)))return list(true)
  request++
  ranking=null
  page=[]
  button('prev').disabled=button('next').disabled=button('export').disabled=true
  rows.innerHTML='<p>Searching...</p>'
  searchTimer=setTimeout(()=>list(true),150)
 }
 filter.onchange=order.onchange=lettersOnly.onchange=e=>{
  clearTimeout(searchTimer)
  if(e.target===order)preferredOrder=order.value
  list(true)
 }
 for(const group of body.querySelectorAll('.countMode')){
  group.onchange=e=>{
   if(e.target.checked)for(const box of group.querySelectorAll('input'))if(box!==e.target)box.checked=false
   clearTimeout(searchTimer)
   list(true)
  }
 }
 function endRepair(saved=false){
  const {draft:[words,topic,definition],untagged}=repair
  editor()
  f.words.value=words;f.definition.value=definition
  if(!saved)f.topic.value=topic
  setNoTopic(untagged)
 }
 button('new').onclick=button('cancel').onclick=()=>{if(repair)endRepair();else editor();note('');f.words.focus()}
 button('refresh').onclick=()=>run(async()=>{await refreshWords();note('Dictionary up to date.')})
 button('delete').onclick=()=>{
  const entry=selected
  if(!entry||!confirm('Delete '+entry.word+' from the game dictionary for everyone?'))return
  run(async()=>{
   await saveEntry(entry)
   if(form.isConnected){editor();note('Deleted '+entry.word+'.')}
  })
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const entry=selected
  const untagged=noTopic.checked
  const topic=untagged?'':topicName(f.topic.value)
  if(repair){
   if(!topic)return note('Choose a topic.')
   const count=preview(),batches=scope()
   if(!confirm('Apply '+topic+' to '+fmt(count)+' untagged '+(count===1?'word':'words')+'?'))return
   return run(async()=>{
    const tagged=await tagBatches(batches,topic,n=>{if(form.isConnected)note('Tagged '+fmt(n)+' words...')})
    if(tagged)remember(topic)
    if(!form.isConnected)return
    endRepair(!!tagged)
    note('Tagged '+fmt(tagged)+' with '+topic+'.'+(tagged<count?' Skipped '+fmt(count-tagged)+' changed words.':''))
   })
  }
  if(entry&&packOnly(entry.word)&&!confirm('Publish '+entry.word+' from this device to the shared dictionary for everyone?'))return
  run(async()=>{
   if(entry){
    const topics=f.topic.value.split(',').map(topicName).filter(Boolean)
    if(entry.topics.length&&!topics.length&&!confirm('Remove all topics from '+entry.word+'?'))return
    const definitions=f.definition.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    await saveEntry(entry,topics,definitions)
    if(form.isConnected){editor(dictionaryEntry(entry.word));note('Saved '+entry.word+'.')}
   }else{
    const words=f.words.value.split(/\r?\n/).map(raw=>importKey(raw,topic)).filter(Boolean)
    if(words.length&&!topic&&!untagged&&!confirm('Publish '+fmt(words.length)+' '+(words.length===1?'word':'words')+' without a topic?'))return
    const added=await addWords(words,topic,f.definition.value.trim(),untagged)
    if(added&&!untagged)remember(topic)
    if(!form.isConnected)return
    editor()
    preferredOrder=letter.value=filter.value=wordsCount.value=letterCount.value=''
    for(const box of body.querySelectorAll('.countMode input'))box.checked=false
    search.value=words[0]||'';pages=['']
    note('Published '+fmt(added)+'. Duplicates skipped: '+fmt(words.length-added)+'.')
   }
  })
 }
 $('#importWords').onclick=()=>file.click()
 file.onchange=()=>{
  const input=file.files[0]
  file.value=''
  if(!input)return
  const untagged=noTopic.checked
  const topic=untagged?'':topicName(f.topic.value)||(/^biology\.uwgdxe$/i.test(input.name)?'Biology':'')
  if(!confirm('Publish '+input.name+(topic?' with topic '+topic:' without a topic')+' for everyone?'+(input.size>20000000?' This large import will increase loading time for every player.':'')))return
  run(async()=>{
   const result=await importWords(input,topic,n=>{if(form.isConnected)note('Publishing '+fmt(n)+' words...')},untagged)
   if(result.added&&!untagged)remember(topic)
   if(!form.isConnected)return
   if(untagged)setNoTopic(false)
   else f.topic.value=remembered
   const {added,duplicates,invalid,firstInvalid}=result
   note('Published '+fmt(added)+'. Duplicates: '+fmt(duplicates)+'. Invalid: '+fmt(invalid)+'.'+(invalid?' First invalid line: '+firstInvalid+'.':''))
  })
 }
 button('export').onclick=()=>run(async()=>{
  const parts=[],enc=new TextEncoder()
  let chunk='',n=0
  const filters=wordFilters()
  const done=await scanWords(ranking?page:matching('',filters),filters,word=>{
   chunk+=word+'\n';n++
   if(chunk.length>1000000){
    parts.push(enc.encode(chunk));chunk=''
   }
  },()=>{
   if(!form.isConnected||!unlocked()||!document.querySelector('dialog').open)return false
   note('Exporting '+fmt(n)+' words...')
   return true
  })
  if(!done)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([...parts,chunk],{type:'text/plain'}))
  a.download='UWG-dictionary.txt';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  note('Exported '+fmt(n)+' words.')
 })
 editor()
 options()
 list()
 search.focus()
 refreshWords().then(()=>{if(form.isConnected){options();list()}}).catch(err=>{if(form.isConnected)note('Sync pending. '+err.message)})
}

export function offlineStorage(popup){
 if(!unlocked())return
 popup('Offline storage','<section id="admin"><div id="packInfo"></div><div class="adminNav">'+action('addPack','Import Biology pack')+action('removePack','Remove pack')+'</div><input hidden type="file" id="packFile" accept=".uwgdxe"><div id="adminNote" role="status"></div></section>')
 const input=$('#packFile')
 const show=()=>{
  $('#packInfo').textContent=packCount().toLocaleString('en-US')+' Biology words stored on this device'
  $('[data-tool="removePack"]').disabled=!packCount()
 }
 show()
 async function install(file){
  if(!unlocked()||packCount()&&!confirm((file?'Replace':'Remove')+' the Biology pack on this device?'))return
  try{
   await installBiology(file,hasStandard,n=>note('Indexing Biology: '+n.toLocaleString('en-US')))
   packChanged()
   if(input.isConnected){show();note('Storage updated.')}
  }catch(err){if(input.isConnected)note(err.message)}
 }
 $('[data-tool="removePack"]').onclick=()=>install(null)
 $('[data-tool="addPack"]').onclick=()=>input.click()
 input.onchange=()=>{const file=input.files[0];input.value='';if(file)install(file)}
}

export function renderRoom(s,self,issue,icon){
 if(!document.querySelector('dialog[open] #admin [data-tool="room"][aria-pressed=true]'))return
 const target=$('#adminBody')
 // Keep the editor outside the frequently redrawn player list.
 let form=$('#setMission')
 if(s.phase!=='play'||form?.dataset.round!==String(s.round)){
  form?.remove()
  form=null
 }
 if(s.phase==='play'){
  if(!form){
   target.insertAdjacentHTML('beforebegin','<form id="setMission"><select name="slot" aria-label="Mission slot"></select><input name="value" aria-label="New mission" placeholder="New mission" required maxlength="64" autocomplete="off"><button type="submit" class="green">Set mission</button></form>')
   form=$('#setMission')
   form.dataset.round=s.round
   const {round,game}=s
   form.onsubmit=async e=>{
    e.preventDefault()
    const slot=Number(form.elements.slot.value),value=norm(form.elements.value.value)
    if(!value||value.length>64)return note('Enter a mission of up to 64 characters.')
    if([...form.elements.slot.options].some(o=>Number(o.value)!==slot&&o.dataset.mission===value))return note('That mission is already active.')
    try{
     await issue('mission',{slot,value,game,round})
     form.elements.value.value=''
     note('')
    }catch(err){note(err.message)}
   }
  }
  const select=form.elements.slot,values=missions(s.mission)
  const options=values.length?values:['Off']
  options.forEach((v,i)=>{
   const option=select.options[i]||select.appendChild(new Option('',String(i)))
   option.textContent=(i+1)+': '+v
   option.dataset.mission=v
  })
  select.length=options.length
 }
 const controls=(s.phase==='play'?action('endRound','End round'):'')+
  (['start','intro','play','over'].includes(s.phase)?action('stop','Stop game'):'')+
  action('clearChat','Clear chat')+action('closeRoom','Close room')
 const rows=[...s.players.entries()].sort(([,a],[,b])=>Number(!!b.gm)-Number(!!a.gm))
 target.innerHTML='<div class="adminNav">'+controls+'</div>'+rows.map(([i,p])=>
  '<div class="row"><strong>'+esc(p.name)+'</strong>'+(i===0?'<small>Host</small>':'')+
  (p.id===self?'<small>You</small>':
   (p.bot==null?action('mute:'+i,p.muted?'Unmute':'Mute'):'')+
   (i?tool('kick:'+i,icon('UserRoundX'),'Kick '+p.name):''))+'</div>').join('')
 target.onclick=e=>{
  const cmd=e.target.closest('[data-tool]')?.dataset.tool
  if(!cmd)return
  const [op,i]=cmd.split(':'),p=s.players[i]
  const prompt={closeRoom:'Close this room for everyone?',stop:'Stop this game without awarding XP?',endRound:'End this round?',kick:'Kick '+p?.name+'?',clearChat:'Clear room chat for everyone?'}[op]
  if(prompt&&!confirm(prompt))return
  issue(op,p?.id).catch(err=>note(err.message))
 }
}
