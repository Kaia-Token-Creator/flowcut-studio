// node tests/stretch.cjs
const fs=require('node:fs'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(__dirname+'/../studio/'+name+'.js','utf8')
const textOf=()=>'테스트'
const src=read('editor')
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const word=c=>({start:1,end:3}),speed=c=>c.rate||1,finish=c=>c.at+2/speed(c)
const Rap=eval(read('rap')+'\nRap')
const scroller={scrollLeft:0},hint={},$=k=>k==='scroll'?scroller:hint,px=()=>100,snap=t=>Math.round(t*4)/4
let history=0
function remember(){history++}
function extend(){}
function select(){}
const el={style:{},classList:{add(){}},setPointerCapture(){}}
eval(src.slice(src.indexOf('const rateLabel='),src.indexOf('const charts='))+`
const clip={at:5,rate:1,knots:[[0,0],[1,1.1],[2,2]]}
dragEdge({clientX:200},el,clip,'right')
el.onpointermove({clientX:100})
assert.equal(el.style.width,'100px')
el.onpointerup({clientX:100})
assert.equal(clip.at,5)
assert.equal(clip.rate,2)
assert.equal(finish(clip),6)
assert.equal(Rap.sourceTime(clip.knots,.5,clip.rate),1.1)
dragEdge({clientX:100},el,clip,'left')
el.onpointerup({clientX:-200})
assert.equal(clip.at,2)
assert.equal(finish(clip),6)
assert.equal(clip.rate,.5)
assert.equal(Rap.sourceTime(clip.knots,4,clip.rate),2)
assert.equal(history,2)
assert.equal(stretchGeometry(clip,'left',10).rate,3)
assert.equal(stretchGeometry(clip,'right',20).rate,.5)
assert.equal(stretchGeometry({at:0},'left',-1).at,0)
assert.equal(stretchGeometry({at:298},'right',310).rate,1)
for(const n of [25,250,1200,2000,48000])for(const rate of [.5,.75,1,1.5,2,3]){
 const x=Float32Array.from({length:n},(_,i)=>.1+.5*i/n)
 const y=Rap.stretch(x,rate)
 assert.equal(y.length,Math.round(n/rate))
 assert(y.every(Number.isFinite))
 assert.equal(y[0],x[0])
 assert.equal(y.at(-1),x.at(-1))
}
console.log('Left/right drag, anchors, rate limits and audio endpoints passed')
`)
