// node tests/overlap.cjs
const fs=require('node:fs'),assert=require('node:assert/strict')
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const read=name=>fs.readFileSync(__dirname+'/../studio/'+name+'.js','utf8')
const src=read('editor'),local=read('local')
const section=(text,start,end)=>text.slice(text.indexOf(start),text.indexOf(end,text.indexOf(start)))
const words=[{start:0,end:3},{start:3,end:4},{start:4,end:4.25}]
const word=c=>words[c.w],speed=c=>c.rate||1,finish=c=>c.at+(word(c).end-word(c).start)/speed(c)
const input=new Float32Array(48000*5)
for(let i=0;i<input.length;i++)input[i]=i/48000
const speech={getChannelData:()=>input}
let end=4,clips=[]
const add=(id,w,at)=>clips.push({id,w,at,style:{show:false}})
const $=()=>({value:'.03125'}),bpm=90
eval(section(src,'let spans=[]','let historyBack')+
 section(src,'function voiceTrack()','async function play()')+
 section(src,'function snap(t','function extend()')+
 section(local,'function sourceOffset','async function render')+`
const legacy={at:1,start:7,rate:1.25}
for(const fps of [24,30]){
 for(let i=fps;i<fps*2;i++){
  const t=i/fps
  assert.equal(sourceTimestamp(legacy,t,0,0),7+(t-1)*1.25)
 }
}
assert.equal(sourceTimestamp({at:2,start:0},2.5,0,0),.5)
assert.equal(sourceTimestamp({at:2,start:3,origin:0,knots:[[0,0],[3,4.5]]},2,0,0),6)
assert.equal(sourceTimestamp({at:2,start:3,knots:[[0,0],[3,4.5]]},2,0,0),3)
assert.throws(()=>sourceTimestamp({at:1,start:NaN},1,0,2),/3번째/)
add(1,0,0);add(3,2,1);add(2,1,1)
spans=resolveOverlaps()
assert.deepEqual(spans.map(s=>s.clip.id),[1,3,2,1])
assert.equal(visibleAt(1).id,3)
assert.equal(visibleAt(1.25).id,2)
assert.equal(visibleAt(2).id,1)
assert.equal(visibleAt(3),undefined)
const layout=exportPlan(),audio=voiceTrack()
for(const [t,target] of [[.5,.5],[1.125,4.125],[1.5,3.5],[2.5,2.5]]){
 const item=layout.find(i=>t>=i.at&&t<i.stop)
 assert.equal(sourceTimestamp(item,t,0,0),target)
 assert.equal(audio[Math.round(t*48000)],target)
}
assert.equal(audio[3.5*48000],0)
clips=clips.filter(c=>c.id===1)
spans=resolveOverlaps()
assert.equal(voiceTrack()[54000],1.125)
assert.equal(snap(.012),1/48)
assert.equal(snap(.012,true),.012)
for(let i=2;i<=600;i++)add(i,i%3,(i*17%119)/32)
spans=resolveOverlaps()
for(let i=0;i<4000;i++){
 const t=i/1000
 assert.equal(visibleAt(t),clips.findLast(c=>c.at<=t&&finish(c)>t))
}
console.log('Overlap, tie, resume, audio, export, grid and 600-clip checks passed')
`)
