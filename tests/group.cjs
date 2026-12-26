// node tests/group.cjs
const assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/../studio/editor.js','utf8')
const extract=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))
let seq=0,clips=[0,1,1.5,4,7].map(at=>({at,id:++seq,w:0,style:{color:'red'},rate:1.2}))
let selected=4,groupIds=[],at=0,style,end=300,manual=false,clipCopy
const finish=c=>c.at+1,active=()=>clips.find(c=>c.id===selected),word=()=>({start:0,end:1,text:'test'})
const words=[word()]
const clamp=(x,l,h)=>Math.min(h,Math.max(x,l)),px=()=>100,snap=x=>x
const mock=()=>({style:{},classList:{add(){}},setPointerCapture(){},cloneNode:mock,remove(){}})
const lane={children:clips.map(mock),append(){}},scroll={scrollLeft:0,getBoundingClientRect:()=>({left:0,right:900})}
const $=id=>({lane,scroll,rail:{style:{width:'1000px'}}}[id]||{})
const undo=[],remember=()=>undo.push(structuredClone(clips))
const sync=()=>{},draw=()=>clips.sort((a,b)=>a.at-b.at||a.id-b.id),extend=()=>{},planBackup=()=>{},say=()=>{},textOf=()=>'',fmt=String
eval(extract('function members()', 'const charts=')+extract('function copyClip()', "document.addEventListener('keydown'")+`
rangeTo(clips[1])
assert.deepEqual(groupIds,[2,3,4])
rangeTo(clips[2])
assert.deepEqual(groupIds,[3,4])
rangeTo(clips[1])
const el=lane.children[1]
dragGroup({clientX:100},el,clips[1])
el.onpointermove({clientX:150});el.onpointerup({clientX:150})
assert.deepEqual(clips.map(c=>c.at),[0,1.5,2,4.5,7])
assert.equal(undo.length,1)
dragGroup({clientX:100,ctrlKey:true},el,clips[1])
el.onpointermove({clientX:500,ctrlKey:true});el.onpointerup({clientX:500})
assert.deepEqual(members().map(c=>c.at),[5.5,6,8.5])
assert.deepEqual(clips.filter(c=>c.id<=5).map(c=>c.at),[0,1.5,2,4.5,7])
assert.equal(undo.length,2)
members()[0].style.color='blue'
assert.equal(clips[1].style.color,'red')
copyClip();at=10;pasteClip()
assert.deepEqual(members().map(c=>c.at),[10,10.5,13])
assert.equal(at,14)
assert.equal(boundDelta(members(),-30),-10)
assert.equal(boundDelta(members(),400),286)
assert.equal(new Set(clips.map(c=>c.id)).size,clips.length)
console.log('Range, move, Ctrl-drag, paste and boundaries passed')
`)
