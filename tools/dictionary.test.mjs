import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {inflateSync} from '../inflate.js'
import {lex,changeEntry,removeEntries,has,dictionaryEntry} from '../dictionary.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url))
const load=name=>JSON.parse(gunzipSync(read(name+'.gz')))

test('large deletions compact all game indexes and still allow a later restore',()=>{
 const words=['apple','apricot','azalea','a123a','an entry']
 for(const w of words)changeEntry(w,['Test'],[])
 changeEntry('anchor',['Other'],[])
 removeEntries([...words,'apple','absent'])
 assert.deepEqual(lex.keys,['anchor'])
 assert.deepEqual(lex.index[0].a,['anchor'])
 assert.deepEqual(lex.index[0]['-e'],[])
 assert.deepEqual(lex.targets.a,['anchor'])
 assert.deepEqual(lex.roundWords[6],['anchor'])
 assert.equal(lex.topics.Test,undefined)
 assert.ok(words.every(w=>!has(w)))
 changeEntry('apple',['Test'],['restored'])
 assert.deepEqual(lex.targets.a,['anchor','apple'])
 assert.deepEqual(dictionaryEntry('apple'),{word:'apple',topics:['Test'],definitions:['restored']})
})

test('the English sources are strictly sorted for binary search',()=>{
 for(const name of ['words','english','senses']){
  const data=load(name)
  const list=name==='words'?data.base:name==='senses'?data.words:data
  for(let i=1;i<list.length;i++){
   if(list[i-1]>=list[i])assert.fail(name+' is not strictly sorted at '+i)
  }
 }
})

test('the browser decoder preserves all base, supplemental and classified senses',()=>{
 const defs=load('definitions'),notes=load('english-notes'),classes=load('word-classes')
 const missing=new Set([...Object.keys(defs),...Object.keys(notes)])
 const decoder=new TextDecoder()
 let previous=''
 for(const part of load('glosses')){
  const bytes=read(part.file)
  assert.equal(bytes.length,part.bytes)
  for(const [first,last,start,size] of part.blocks){
   assert.ok(first>previous)
   const rows=JSON.parse(decoder.decode(inflateSync(bytes.subarray(start,start+size))))
   const keys=Object.keys(rows).sort()
   assert.equal(keys[0],first)
   assert.equal(keys.at(-1),last)
   for(const word of keys){
    assert.ok(missing.delete(word),word)
    const base=Object.hasOwn(defs,word)?defs[word]:null
    const extra=Object.hasOwn(notes,word)?notes[word]:null
    const expected=base&&extra?[...new Set([...base,...extra])]:base||extra
    assert.deepEqual(rows[word][0],expected,word)
    assert.equal(rows[word][1],Object.hasOwn(classes,word)?classes[word]:'',word)
   }
   previous=last
  }
 }
 assert.equal(missing.size,0)
})
