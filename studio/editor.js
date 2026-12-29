'use strict';
const $=id=>document.getElementById(id)
const paths={
 undo:'M9 4L3 10l6 6M3 10h11a7 7 0 0 1 7 7v2',redo:'M15 4l6 6-6 6m6-6H10a7 7 0 0 0-7 7v2',
 upload:'M4 15v5h16v-5M12 16V3M6 9l6-6 6 6',save:'M4 16v5h16v-5M12 3v13m-6-6 6 6 6-6',
 screen:'M2 4h20v13H2zM8 21h8m-4-4v4',folder:'M2 5h7l3 3h10v12H2z',play:'M6 4l13 8-13 8z',pause:'M8 5v14m8-14v14',home:'M5 5v14M19 5L8 12l11 7z',
 full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',spark:'M10 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 2v6m-3-3h6',
 type:'M4 7V4h16v3m-8-3v16m-4 0h8',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',search:'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
 track:'M3 6h18M3 12h6m4 0h8M3 18h18M11 3v18',volume:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
 copy:'M8 8h13v13H8zM16 5V3H3v13h2',trash:'M3 6h18m-12 0V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
 magnet:'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 9h5m6 0h5',
 cut:'M9 8l12 12M9 16 21 4M10 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 film:'M3 4h18v16H3zM7 4v16m10-16v16M3 9h4m10 0h4M3 15h4m10 0h4',
 music:'M9 17V5l12-2v12M9 9l12-2M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 grip:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',wave:'M2 10v4m4-8v12m4-16v20m4-15v10m4-12v14m4-9v4'}
paths.zoom=paths.search+'M7 10h6m-3-3v6'
function icon(k){return '<svg viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='grip'?3:1.8)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const say=t=>$('message').textContent=t,clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),sleep=t=>new Promise(r=>setTimeout(r,t))
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':')+'.'+String(Math.floor(t*1000+1e-6)%1000).padStart(3,'0')
const defaults={font:'sans-serif',bold:true,italic:false,underline:false,size:11,x:50,y:78,color:'#ffffff',stroke:'#08080a',width:6,bg:'#101116',opacity:0,shadow:'#000000',blur:8,depth:5,angle:0,spacing:0,radius:14,show:true,gradient:false,second:'#ff4177'}
let style={...defaults},words=[],clips=[],selected=null,seq=0,file=null,url='',info=null,at=0,end=16,bpm=90,manual=false,busy=false
const videos=[...document.querySelectorAll('video')],cv=$('caption'),active=()=>clips.find(c=>c.id===selected),word=c=>c.trim?{...words[c.w],start:words[c.w].start+c.trim}:words[c.w],speed=c=>c.rate||1,lengthOf=c=>(word(c).end-word(c).start)/speed(c),finish=c=>c.at+lengthOf(c),textOf=c=>c.text??word(c).text
// The DOM paints in this same order. Split only the playback plan, so
// moving or deleting an overlapping clip reveals the original underneath.
let spans=[]
function resolveOverlaps(){
 clips.sort((a,b)=>a.at-b.at||a.id-b.id)
 const events=[...new Set(clips.flatMap(c=>[c.at,finish(c)]))].sort((a,b)=>a-b)
 const result=[],stack=[]
 let next=0
 for(let i=0;i+1<events.length;i++){
  const t=events[i],stop=events[i+1]
  while(next<clips.length&&clips[next].at<=t)stack.push(clips[next++])
  while(stack.length&&finish(stack.at(-1))<=t)stack.pop()
  const clip=stack.at(-1)
  if(!clip)continue
  const prev=result.at(-1)
  if(prev?.clip===clip&&prev.stop===t)prev.stop=stop
  else result.push({clip,at:t,stop})
 }
 return result
}
function visibleAt(t){return spans.find(s=>s.at<=t&&t<s.stop)?.clip}
function exportPlan(){
 return spans.filter(s=>s.at<end).map(({clip:c,at,stop})=>({
  at,origin:c.at,stop:Math.min(stop,end),start:word(c).start,
  rate:speed(c),knots:c.knots,show:c.style.show&&!!textOf(c)
 }))
}
let groupIds=[]
let historyBack=[],historyNext=[],clipCopy=null
function snapshot(){return JSON.stringify({words,clips,selected,style,end,manual,bpm,groupIds})}
function changed(){planBackup();$('showResult').hidden=true;$('download').hidden=true;$('export').hidden=false;$('export').disabled=!clips.length||busy}
function remember(){pause();historyBack.push(snapshot());if(historyBack.length>(words.length>3000?6:30))historyBack.shift();historyNext=[];changed()}
function restore(from,to){
 if(!from.length||busy)return
 pause();to.push(snapshot())
 ;({words,clips,selected,style,end,manual,bpm,groupIds=[]}=JSON.parse(from.pop()))
 $('beat').value=bpm;at=Math.min(at,end);sync();list();draw();loadBeat()
}
$('undo').onclick=()=>restore(historyBack,historyNext)
$('redo').onclick=()=>restore(historyNext,historyBack)
function fit(){
 if(!$('stage').hidden){
 const r=$('screen').getBoundingClientRect(),scale=Math.min(r.width/cv.width,r.height/cv.height)
 Object.assign($('stage').style,{width:cv.width*scale+'px',height:cv.height*scale+'px'})
 }}
new ResizeObserver(fit).observe($('screen'))
function paint(canvas,c){
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height
 ctx.clearRect(0,0,W,H)
 if(!c||!c.style.show||!textOf(c))return
 const s=c.style,t=textOf(c)
 ctx.save();ctx.translate(W*s.x/100,H*s.y/100);ctx.rotate(s.angle*Math.PI/180)
 let fs=Math.min(W,H)*s.size/100
 function font(){ctx.font=(s.italic?'italic ':'')+(s.bold?'900 ':'400 ')+fs+'px '+s.font;ctx.letterSpacing=s.spacing*fs/100+'px'}
 font();fs*=Math.min(1,W*.93/(ctx.measureText(t).width+fs*.4));font()
 const w=ctx.measureText(t).width
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
 if(s.opacity){ctx.fillStyle=s.bg;ctx.globalAlpha=s.opacity/100;ctx.beginPath();ctx.roundRect(-w/2-fs*.19,-fs*.63,w+fs*.38,fs*1.26,fs*s.radius/100);ctx.fill();ctx.globalAlpha=1}
 ctx.shadowColor=s.shadow;ctx.shadowBlur=s.blur*fs/100;ctx.shadowOffsetX=ctx.shadowOffsetY=fs*s.depth/100
 if(s.width){ctx.strokeStyle=s.stroke;ctx.lineWidth=fs*s.width/50;ctx.strokeText(t,0,0);ctx.shadowColor='transparent'}
 ctx.fillStyle=s.color
 if(s.gradient){const g=ctx.createLinearGradient(0,-fs*.45,0,fs*.45);g.addColorStop(0,s.color);g.addColorStop(1,s.second);ctx.fillStyle=g}
 ctx.fillText(t,0,0)
 if(s.underline)ctx.fillRect(-w/2,fs*.48,w,.062*fs)
 ctx.restore()
}
const presets=[
 ['기본',{}],['네온',{color:'#c3fa62',italic:true,width:0,shadow:'#a0fa33',blur:32,depth:0}],['펀치',{color:'#ffdf3a',stroke:'#16091c',width:9,shadow:'#ff3255',depth:10,blur:0,angle:-6}],['라벨',{bg:'#ffffff',color:'#111111',opacity:100,width:0,blur:0,depth:0}],
 ['필름',{font:'serif',color:'#ffedb5',width:0,spacing:9,blur:18}],['팝',{bg:'#7745fc',opacity:100,width:0,radius:65,italic:true}],['시안',{color:'#65eeff',shadow:'#ff1971',depth:7,blur:0,width:0,bold:true}],['박스',{opacity:84,underline:true,width:0,radius:0}]]
const fontAssets=new Map()
let fontCount=0
$('fontfile').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
 const name='FlowcutLocal'+(++fontCount)
 const face=await new FontFace(name,await f.arrayBuffer()).load()
 document.fonts.add(face);$('font').add(new Option(f.name,name));fontAssets.set(name,f)
 remember();modify({font:name});say('이 브라우저에서만 글꼴을 불러왔어요.')
 }catch{say('글꼴을 열 수 없습니다. TTF, OTF, WOFF 파일을 선택하세요.')}
 e.target.value=''
}
const sliders={size:['크기',3,39],width:['외곽선',0,16],opacity:['배경',0,100],x:['가로',0,100],y:['세로',0,100],angle:['회전',-180,180],spacing:['자간',-12,55],blur:['번짐',0,65],depth:['그림자',-30,30],radius:['둥글기',0,65]}
for(let [k,[name,min,max]] of Object.entries(sliders)){
 $(['size','width','opacity'].includes(k)?'sliders':'advanced').insertAdjacentHTML('beforeend','<label class="control">'+name+'<input type="range" id="'+k+'" min="'+min+'" max="'+max+'"><output id="o'+k+'"></output></label>')
}
function sync(){
 const c=active()
 $('text').disabled=!c;$('text').value=c?textOf(c):''
 for(const [k,v] of Object.entries(style)){
 let el=$(k)
 if(el.tagName==='BUTTON')el.classList.toggle('on',v)
 else if(el.type==='checkbox')el.checked=v
 else el.value=v
 if(sliders[k])$('o'+k).value=v
 }}
function modify(o){
 Object.assign(style,o)
 if(active()){active().style={...style};if(at<active().at||at>=finish(active()))at=Math.min(end,active().at)}
 changed();sync();preview()
}
for(const [name,p] of presets){
 const b=document.createElement('button');b.title=name;b.textContent='Aa'
 Object.assign(b.style,{color:p.color||'#fff',fontFamily:p.font||'sans-serif',fontStyle:p.italic?'italic':'normal',textShadow:p.shadow?'2px 2px '+(p.blur?5:0)+'px '+p.shadow:'none',background:p.bg||'#101114',textDecoration:p.underline?'underline':'none'})
 b.onclick=()=>{remember();modify({...defaults,x:style.x,y:style.y,size:style.size,...p})}
 $('presets').append(b)
}
for(const k of Object.keys(defaults)){
 const el=$(k)
 if(el.tagName==='BUTTON')el.onclick=()=>{remember();modify({[k]:!style[k]})}
 else {el.onpointerdown=remember;el.oninput=()=>{pause();modify({[k]:el.type==='checkbox'?el.checked:sliders[k]?+el.value:el.value})}}
}
$('text').onfocus=remember
$('text').oninput=()=>{if(active()){active().text=$('text').value;at=active().at;draw()}}
$('apply').onclick=()=>{remember();clips.forEach(c=>c.style={...style});preview();say('모든 클립에 자막 스타일과 위치를 적용했어요.')}
$('reset').onclick=()=>{remember();modify(defaults)}
cv.onpointerdown=e=>{
 const c=visibleAt(at)
 if(!c)return
 remember();groupIds=[];selected=c.id;style={...c.style};draw();sync()
 cv.setPointerCapture(e.pointerId)
 const move=ev=>{let r=cv.getBoundingClientRect();modify({x:clamp(Math.round((ev.clientX-r.left)/r.width*100),0,100),y:clamp(Math.round((ev.clientY-r.top)/r.height*100),0,100)})}
 cv.onpointermove=move;cv.onlostpointercapture=()=>cv.onpointermove=null
}
const ac=new AudioContext({sampleRate:48000}),gain=ac.createGain(),beats={}
gain.connect(ac.destination);gain.gain.value=.45
let speech,backing,playing=false,nodes=[],startTime,raf,front=0,lastClip,listenNode
const beatFiles=new Map()
function beatFile(b){
 if(!beatFiles.has(b)){
  const pending=fetch('./beats/'+b+'.mp3').then(async r=>{
   if(r.ok===false)throw Error('반주를 불러올 수 없습니다.')
   return r.blob()
  }).catch(e=>{beatFiles.delete(b);throw e})
  beatFiles.set(b,pending)
 }
 return beatFiles.get(b)
}
async function decodeBeat(blob,b){
 const audio=await ac.decodeAudioData(await blob.arrayBuffer())
 // MP3 decoders can leave a partial frame of padding at the loop seam.
 const bars=b===120?8:[90,100].includes(b)?6:4
 const target=Math.round(bars*240*audio.sampleRate/b)
 if(audio.length>target&&audio.length-target<=2304){
  const loop=ac.createBuffer(audio.numberOfChannels,target,audio.sampleRate)
  for(let ch=0;ch<audio.numberOfChannels;ch++)loop.copyToChannel(audio.getChannelData(ch).subarray(0,target),ch)
  return loop
 }
 return audio
}
async function loadBeat(){
 const b=bpm
 if(!beats[b])beats[b]=beatFile(b).then(blob=>decodeBeat(blob,b))
 try{let buf=await beats[b];if(b===bpm){backing=buf;wave()};return buf}
 catch(e){delete beats[b];say('반주를 불러올 수 없습니다.');throw e}
}
function waveform(canvas,buf,start,duration,color){
 if(!buf)return
 const samples=buf.getChannelData(0),ctx=canvas.getContext('2d'),rate=buf.sampleRate,H=canvas.height,W=canvas.width
 ctx.fillStyle=color
 for(let x=0;x<W;x+=3){
 let a=Math.floor((start+duration*x/W)*rate),b=Math.min(samples.length,a+Math.ceil(duration*3/W*rate)),peak=0
 for(let i=a;i<b;i+=4)peak=Math.max(peak,Math.abs(samples[i]))
 const h=Math.max(1,Math.min(H,peak*H*1.35))
 ctx.fillRect(x,(H-h)/2,1.7,h)
 }}
// Peak height combines the stereo envelope with the rise above the
// preceding 35 ms. Cache the 5 ms bins independently of timeline zoom.
const impactCache=new WeakMap()
function impacts(buf){
 if(impactCache.has(buf))return impactCache.get(buf)
 const l=buf.getChannelData(0),r=buf.getChannelData(buf.numberOfChannels>1?1:0)
 const hop=Math.round(buf.sampleRate/200),n=Math.ceil(l.length/hop)
 const env=new Float32Array(n),score=new Float32Array(n)
 for(let j=0;j<n;j++){
  let sum=0
  for(let i=j*hop;i<Math.min(l.length,(j+1)*hop);i++)sum+=l[i]*l[i]+r[i]*r[i]
  env[j]=Math.sqrt(sum/(hop*2))
 }
 for(let j=0;j<n;j++){
  let past=0
  for(let k=2;k<=8;k++)past+=env[(j-k+n)%n]/7
  score[j]=env[j]+1.6*Math.max(0,env[j]-past)
 }
 const sorted=score.slice().sort(),limit=Math.max(.0001,sorted[Math.floor(.994*n)])
 const values=score.map(x=>Math.min(1,x/limit)**1.38)
 impactCache.set(buf,values)
 return values
}
function wave(){
 if(!backing)return
 const c=document.createElement('canvas'),values=impacts(backing)
 const period=px()*backing.duration
 c.width=Math.round(period);c.height=52
 const ctx=c.getContext('2d')
 for(let x=0;x<c.width;x+=3){
  let v=0
  for(let i=Math.floor(x*values.length/c.width);i<Math.min(values.length,Math.ceil((x+3)*values.length/c.width));i++)v=Math.max(v,values[i])
  const h=Math.max(2,Math.round(50*v))
  ctx.fillStyle=v>.79?'#e4d5ff':v>.45?'#b391ff':'#8566c5'
  ctx.fillRect(x,(52-h)/2,v>.79?2.5:1.7,h)
 }
 $('wave').style.backgroundSize=period+'px 52px'
 $('wave').style.backgroundImage='url('+c.toDataURL()+')'
}
$('vol').oninput=()=>{gain.gain.value=+$('vol').value/100;changed()}
function stopListening(){if(listenNode)listenNode.stop();listenNode=null;$('listen').innerHTML=icon('play')}
function source(buf,dest=ac.destination){
 const s=ac.createBufferSource();s.buffer=buf;s.connect(dest);return s
}
$('listen').onclick=async()=>{
 if(listenNode)return stopListening()
 pause();await ac.resume();let b=await loadBeat();listenNode=source(b,gain);listenNode.loop=true;listenNode.start();$('listen').innerHTML=icon('pause')
}
function pause(){
 playing=false;cancelAnimationFrame(raf);nodes.forEach(n=>n.stop());nodes=[]
 videos.forEach(v=>v.pause());$('play').innerHTML=icon('play');lastClip=null
 stopListening()
}
let manualScrollUntil=0
$('scroll').addEventListener('wheel',e=>{
 const el=e.currentTarget
 if(e.ctrlKey||e.metaKey||busy||el.scrollWidth<=el.clientWidth)return
 const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
 if(!delta||!e.cancelable)return
 e.preventDefault()
 manualScrollUntil=performance.now()+2500
 el.scrollLeft+=delta*(e.deltaMode===1?32:e.deltaMode===2?el.clientWidth:1)
},{passive:false})
function preview(){
 $('clock').textContent=fmt(at);$('cursor').style.left=at*px()+'px'
 const scroll=$('scroll')
 if(playing&&performance.now()>manualScrollUntil&&(at*px()>scroll.scrollLeft+scroll.clientWidth-10||at*px()<scroll.scrollLeft))scroll.scrollLeft=at*px()-50
 let c=visibleAt(at)
 if(c!==lastClip||!playing)paint(cv,c)
 if(!info||!clips.length){paint(cv,null);return}
 const prev=c?null:spans.findLast(k=>k.stop<=at)?.clip
 const t=c?word(c).start+Rap.sourceTime(c.knots,at-c.at,speed(c)):prev?Math.max(word(prev).start,word(prev).end-1/30):word(spans[0].clip).start
 if(c!==lastClip||!playing){
 const old=videos[front],next=videos[1-front]
 old.pause()
 if(Math.abs(next.currentTime-t)<Math.abs(old.currentTime-t)){old.hidden=true;front=1-front;next.hidden=false}
 const vid=videos[front]
 if(Math.abs(vid.currentTime-t)>.008)vid.currentTime=t
 if(c&&playing){vid.muted=true;vid.playbackRate=Math.min(16,speed(c));vid.play().catch(()=>{})}
 const upcoming=spans.find(k=>k.at>at)
 if(upcoming){
  const u=upcoming.clip
  videos[1-front].currentTime=word(u).start+Rap.sourceTime(u.knots,upcoming.at-u.at,speed(u))
 }
 lastClip=c
 }else if(c&&!videos[front].seeking&&Math.abs(videos[front].currentTime-t)>.18)videos[front].currentTime=t
}
function focusAt(){
 const c=visibleAt(at)
 if(!c||groupIds.length||selected===c.id)return
 selected=c.id;style={...c.style};sync()
 document.querySelectorAll('.clip').forEach((el,i)=>el.classList.toggle('selected',clips[i].id===selected))
 $('adjust').disabled=$('delete').disabled=$('duplicate').disabled=false
 $('hint').textContent=textOf(c)+' · '+fmt(c.at)+' – '+fmt(finish(c))+' · '+rateLabel(speed(c))
}
function seek(t){pause();at=clamp(t,0,end);preview()}
function tick(){
 if(!playing)return
 at=Math.min(end,Math.max(at,ac.currentTime-startTime));preview()
 if(at>=end)pause();else raf=requestAnimationFrame(tick)
}
// Use the same rendered 48 kHz voice track for playback and encoding.
function voiceTrack(){
 const data=new Float32Array(Math.ceil(end*48000)),x=speech.getChannelData(0)
 const parts=new Map()
 for(const span of spans){
  if(span.at>=end)break
  if(!parts.has(span.clip))parts.set(span.clip,[])
  parts.get(span.clip).push(span)
 }
 for(const [c,ranges] of parts){
  const w=word(c),origin=Math.round(c.at*48000)
  const raw=x.subarray(Math.round(w.start*48000),Math.round(w.end*48000))
  const y=c.accent?Rap.level(Rap.stretch(raw,speed(c),c.knots),c.accent)
    :speed(c)===1?raw:Rap.stretch(raw,speed(c))
  for(const range of ranges){
   const offset=Math.round(range.at*48000),from=offset-origin
   const n=Math.min(y.length-from,data.length-offset,Math.round(range.stop*48000)-offset)
   const fade=Math.min(144,n/4)
   for(let i=0;i<n;i++)data[offset+i]=y[from+i]*Math.min(1,i/fade,(n-i)/fade)
  }
 }
 return data
}
async function play(){
 if(playing||videos.some(v=>!v.paused)){pause();focusAt();preview();return}
 pause()
 if(!clips.length&&file){videos[front].playbackRate=1;videos[front].muted=false;videos[front].play().catch(()=>say('먼저 편집 방식을 선택하세요.'));$('play').innerHTML=icon('pause');return}
 await ac.resume()
 let buf=await loadBeat()
 if(at>=end-.005)at=0
 videos.forEach(v=>v.muted=true)
 const data=voiceTrack(),voice=ac.createBuffer(1,data.length,48000)
 voice.copyToChannel(data,0)
 manualScrollUntil=0;startTime=ac.currentTime+.06-at
 const music=source(buf,gain);music.loop=true;music.start(startTime+at,at%buf.duration,end-at);nodes.push(music)
 const s=source(voice);s.start(startTime+at,at,end-at);nodes.push(s)
 playing=true;lastClip=undefined;$('play').innerHTML=icon('pause')
 const begin=()=>{if(!playing)return;if(ac.currentTime<startTime+at){raf=requestAnimationFrame(begin);return}tick()}
 begin()
}
$('play').onclick=play;$('home').onclick=()=>{seek(0);if(!clips.length)videos[front].currentTime=0;$('scroll').scrollLeft=0}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('screen').requestFullscreen()
async function audition(a,b){
 if(!speech||!(b>a&&a>=0&&b<=info.duration+.001))return
 pause();await ac.resume();const n=source(speech);n.start(0,a,b-a);nodes.push(n)
}
function lock(on){
 busy=on;$('openProject').disabled=on;$('saveProject').disabled=on||!file;$('stopjob').hidden=!on;$('model').disabled=$('quality').disabled=on;$('auto').disabled=$('analyze').disabled=on||!file;$('file').disabled=on;$('lang').disabled=on
 document.querySelectorAll('.styles,.library,.timeline,.controls').forEach(el=>el.inert=on)
 $('export').disabled=on||!clips.length
}
function setSource(src){
 videos.forEach((v,i)=>{v.src=src;v.hidden=i!==0;v.muted=true;v.onended=()=>{if(!playing)$('play').innerHTML=icon('play')}})
 front=0;$('stage').hidden=false;$('drop').hidden=true
 videos[0].onloadedmetadata=()=>{sizePreview(videos[0].videoWidth,videos[0].videoHeight);fit();preview()}
}
function projectView(){
 return {at,zoom:+$('zoom').value,snap:$('snap').value,volume:+$('vol').value,
  left:$('scroll').scrollLeft,top:$('words').scrollTop,search:$('search').value,
  sort:$('sort').value,lang:$('lang').value,model:$('model').value,quality:$('quality').value,
  details:document.querySelector('.styles details').open,
  stylesTop:document.querySelector('.styles .inside').scrollTop,
  sourceTime:videos[front].currentTime}
}
const availableTempos=()=>Array.from($('beat').options,o=>+o.value)
async function saveProject(){
 if(!file||busy)return
 pause()
 const state=JSON.parse(snapshot()),view=projectView()
 lock(true);$('stopjob').hidden=true;say('원본 영상과 편집 정보를 묶는 중…')
 try{
  const target=(file.name.replace(/\.[^.]+$/,'')||'Flowcut')+'.flowcut'
  if(!await sourceAvailable())return
  const handle=await chooseTarget(target)
  const ids=new Set([style.font,...clips.map(c=>c.style.font)])
  const fonts=[...ids].filter(id=>fontAssets.has(id)).map(id=>({id,file:fontAssets.get(id)}))
  ProjectFile.validate(state,defaults,availableTempos())
  const beat=await beatFile(bpm)
  const blob=ProjectFile.pack(state,view,file,beat,fonts)
  say(await saveLocal(blob,target,handle))
 }catch(e){say(e.name==='AbortError'?'저장 취소':'편집 파일 저장 실패 · '+e.message+' · 복구에서 편집 정보를 저장하세요.')}finally{lock(false)}
}
async function openProject(blob){
 if(!blob||busy)return
 if(/\.(json|txt)$/i.test(blob.name)){
  try{
   if(blob.size>64*1024*1024)throw Error()
   const d=JSON.parse(await blob.text())
   if(!Array.isArray(d.source)||!Number.isSafeInteger(d.source[1]))throw Error()
   ProjectFile.validate(JSON.parse(d.state),defaults,availableTempos())
   return await rescue(d)
  }catch{say('편집 백업을 읽을 수 없어요.');return}
 }
 if((clips.length||words.length)&&!confirm('편집 파일을 열면 현재 작업을 교체합니다. 계속할까요?'))return
 pause();cancelled=false;lock(true);say('편집 파일을 확인하는 중…')
 try{
  const tempos=availableTempos()
  const {state,view,video,beat,fonts}=await ProjectFile.unpack(blob,defaults,tempos)
  if(!Array.from($('snap').options,o=>o.value).includes(view.snap))throw Error('박자 설정을 읽을 수 없어요.')
  const music=await decodeBeat(beat,state.bpm)
  if(music.duration<1||music.duration>20)throw Error('반주 길이를 확인하세요.')
  const loaded=[]
  for(const asset of fonts){
   const id='FlowcutLocal'+(++fontCount)
   const face=await new FontFace(id,await asset.file.arrayBuffer()).load()
   loaded.push({...asset,face,newId:id})
  }
  // Validate and decode before replacing an open project. No ASR is run.
  const result=await runJob('local',{action:'decode',file:video,skipASR:true})
  if(cancelled)throw Error('불러오기를 취소했어요.')
  const {width,height,duration,pcm}=result
  ProjectFile.validate(state,defaults,tempos,duration)
  const buffer=new AudioBuffer({length:pcm.length,numberOfChannels:1,sampleRate:48000})
  buffer.copyToChannel(pcm,0)
  const mapping=new Map(loaded.map(entry=>[entry.id,entry.newId]))
  for(const s of [state.style,...state.clips.map(c=>c.style)]){
   if(mapping.has(s.font))s.font=mapping.get(s.font)
   else if(s.font.startsWith('FlowcutLocal'))s.font=defaults.font
  }
  const src=URL.createObjectURL(video)
  clearProject()
  if(url)URL.revokeObjectURL(url)
  url=src;file=video;info={width,height,duration};speech=buffer
  for(const {newId,face,file:f} of loaded){
   document.fonts.add(face);$('font').add(new Option(f.name,newId));fontAssets.set(newId,f)
  }
  ;({words,clips,selected,style,end,manual,bpm,groupIds=[]}=state)
  seq=Math.max(seq,...clips.map(c=>c.id))
  for(const id of ['zoom','snap','sort','search','lang','model','quality'])$(id).value=view[id]
  showModelSize()
  $('vol').value=view.volume;gain.gain.value=view.volume/100
  $('beat').value=bpm;beatFiles.set(bpm,Promise.resolve(beat))
  beats[bpm]=Promise.resolve(music);backing=music
  $('resolution').textContent=width+' × '+height
  $('filename').textContent=file.name
  $('addword').disabled=false
  at=Math.min(view.at,end)
  setSource(src);sizePreview(width,height);fit();sync();list();draw();wave()
  if(!clips.length&&Number.isFinite(view.sourceTime))videos[front].currentTime=clamp(view.sourceTime,0,duration)
  document.querySelector('.styles details').open=!!view.details
  $('scroll').scrollLeft=view.left;$('words').scrollTop=view.top
  document.querySelector('.styles .inside').scrollTop=Number.isFinite(view.stylesTop)?view.stylesTop:0
  say('편집 파일 열기 완료 · '+clips.length+'개 클립 · '+fmt(at))
 }catch(e){say('편집 파일 열기 실패 · '+e.message)}finally{lock(false)}
}
$('openProject').onclick=()=>$('projectInput').click()
$('projectInput').onchange=e=>{const f=e.target.files[0];e.target.value='';openProject(f)}
$('saveProject').onclick=saveProject
function draftId(f){return 'flowcut.v11:'+JSON.stringify([f.name,f.size,f.lastModified])}
let backupTimer
function planBackup(){clearTimeout(backupTimer);backupTimer=setTimeout(backup,330)}
function backup(){
 if(!file||!info||!speech)return
 try{sessionStorage.setItem(draftId(file),JSON.stringify({state:snapshot(),volume:$('vol').value,lang:$('lang').value,model:$('model').value}))}
 catch{say('이 탭에 임시 저장할 공간이 부족합니다. 탭을 닫지 마세요.')}
}
window.addEventListener('pagehide',backup)
let refineSpeech,lastAlignment
function clearProject(){
 groupIds=[];clipCopy=null
 refineSpeech=null;lastAlignment=null
 pause()
 clearResult()
 words=[];clips=[];info=null;speech=null;historyBack=[];historyNext=[];selected=null;manual=false;at=0;end=24*60/bpm
 $('addword').disabled=true;$('resolution').textContent='원본 비율';sync();list();draw()
}
function pick(f){
 if(busy||!f)return
 if(/\.flowcut$/i.test(f.name))return openProject(f)

 if((clips.length||words.length)&&!confirm('현재 편집 내용을 지우고 새 영상을 여시겠어요?'))return
 clearProject();file=f;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f)
 $('saveProject').disabled=false;$('filename').textContent=f.name;$('auto').disabled=$('analyze').disabled=false;setSource(url);say('언어를 선택하고 수동편집 또는 자동생성을 누르세요.')
 let saved
 try{saved=JSON.parse(sessionStorage.getItem(draftId(f)))}catch{}
 if(saved&&confirm('이 탭에 남은 편집 내용을 복구할까요? 선택한 원본으로 PC에서 복구합니다.'))analyzeFile(saved)
}
$('file').onchange=e=>{pick(e.target.files[0]);e.target.value=''}
$('screen').ondragover=e=>e.preventDefault()
$('screen').ondrop=e=>{e.preventDefault();pick(e.dataTransfer.files[0])}
let abortTask=null,cancelled=false
$('stopjob').onclick=()=>{cancelled=true;abortTask?.()}
function runJob(script,data,transfer=[],onInk){
 return new Promise((resolve,reject)=>{
  if(cancelled)return reject(Error('작업을 취소했어요.'))
  const worker=new Worker('./studio/'+script+'.js?v=43',{type:'module'})
  function close(){worker.terminate();abortTask=null}
  const fail=msg=>{close();reject(Error(msg))}
  abortTask=()=>fail('작업을 취소했어요.')
  worker.onerror=e=>fail(e.message||'브라우저 처리 모듈을 열 수 없습니다. 최신 Chrome 또는 Edge를 사용하세요.')
  worker.onmessage=async({data:r})=>{
   if(r.text)return say(r.text)
   if(r.error)return fail(r.error)
   if(r.done){close();resolve(r);return}
   if('ink' in r){
    try{const bitmap=await onInk(r.ink);worker.postMessage({caption:bitmap},[bitmap])}
    catch(e){fail(e.message)}
   }
  }
  try{worker.postMessage(data,transfer)}catch(e){fail(e.message)}
 })
}
function dims(width,height,max){
 const scale=Math.min(1,max/Math.max(width,height))
 return [width,height].map(n=>Math.max(2,Math.round(n*scale/2)*2))
}
function sizePreview(w,h){[cv.width,cv.height]=dims(w,h,960)}
function showModelSize(){
 const small=$('model').options[1]
 small.textContent='정밀 인식 · 약 '+($('lang').value==='ko'?'610':'350')+'MB'
 $('model').options[0].textContent='발음 정렬 · '+($('lang').value==='ko'?'436':'175')+'MB'
}
function sourceChanged(){
 showModelSize()
 if(words.length)say('자동생성은 현재 자막을 유지합니다. 새 모델로 분석하려면 수동편집을 누르세요.')
}
$('lang').onchange=$('model').onchange=sourceChanged
showModelSize()
$('analyze').onclick=()=>analyzeFile(null)
const songDialog=$('songDialog'), song=$('song')
let auditionId=0
function stopAudition(){
 auditionId++
 stopListening()
 $('audition').textContent='미리 듣기'
 $('songStatus').textContent=''
}
$('auto').onclick=()=>{
 if(busy||!file)return
 if(!words.length&&$('model').value==='manual')return say('자동생성은 음성 인식 모드를 선택하세요.')
 pause()
 song.innerHTML=$('beat').innerHTML
 song.value=String(bpm)
 $('songHint').textContent=words.length?'기존 어절을 새 반주에 맞춰 다시 배치합니다.':'첫 파형을 1·3박에 맞추고 한 박보다 긴 어절만 줄입니다.'
 $('startSong').textContent=words.length?'다시 배치':'분석 시작'
 songDialog.showModal()
}
song.onchange=stopAudition
songDialog.onclose=stopAudition
$('dismissSong').onclick=()=>songDialog.close()
$('audition').onclick=async()=>{
 if(listenNode)return stopAudition()
 const id=++auditionId,b=+song.value
 $('songStatus').textContent='불러오는 중…'
 try{
  await ac.resume()
  const buf=await (beats[b]||beatFile(b).then(blob=>decodeBeat(blob,b)))
  if(id!==auditionId||!songDialog.open)return
  listenNode=source(buf,gain);listenNode.loop=true;listenNode.start()
  $('audition').textContent='정지';$('songStatus').textContent=''
 }catch{if(id===auditionId)$('songStatus').textContent='반주를 불러오지 못했어요.'}
}
$('startSong').onclick=async()=>{
 stopAudition()
 songDialog.close()
 if(+song.value!==bpm){
  $('beat').value=song.value
  $('beat').onchange()
 }
 if(busy||!file)return
 if(!words.length){
  if($('model').value==='manual')return say('자동생성은 음성 인식 모드를 선택하세요.')
  return analyzeFile(null,true)
 }
 pause();lock(true);cancelled=false
 try{await generate()}catch(e){say(e.message)}finally{lock(false)}
}
async function generate(warning=''){
 say('첫 파형을 1·3박에 맞추는 중…')
 const buf=await loadBeat()
 if(cancelled)throw Error('작업을 취소했어요.')
 // Reuse per-occurrence caption corrections and styling, even from v3.1 drafts.
 const prior=new Map()
 for(const c of clips)if(!prior.has(c.w)||c.text!=null)prior.set(c.w,c)
 const corrected=words.map((w,i)=>({...w,text:prior.get(i)?.text??w.text}))
 const plan=Rap.arrange(corrected,speech.getChannelData(0),buf,bpm)
 remember()
 clips=plan.clips.map(c=>({...c,id:++seq,text:prior.get(c.w)?.text,style:{...(prior.get(c.w)?.style||style)}}))
 groupIds=[];end=plan.end;manual=false;selected=null;at=0
 $('scroll').scrollLeft=0;sync();draw()
 const check=clips.filter(c=>word(c).review).length
 say(warning+clips.length+'어절 · 1·3박 · '+bpm+' BPM · 재생으로 확인'+(check?' · 확인 필요 '+check+'개':''))
}
async function analyzeFile(saved,auto=false){
 if((clips.length||words.length)&&!confirm('새로 분석하면 수정한 자막과 배치가 초기화됩니다. 기존 자막으로 다시 배치하려면 취소 후 자동생성을 누르세요. 계속할까요?'))return
 let warning=''
 clearProject();lock(true);cancelled=false;say('내 PC에서 영상 여는 중…')
 try{
 const result=await runJob('local',{action:'decode',file,skipASR:!!saved||$('model').value==='manual'})
 let {width,height,duration,pcm,samples}=result
 info={width,height,duration}
 speech=new AudioBuffer({length:pcm.length,numberOfChannels:1,sampleRate:48000})
 speech.copyToChannel(pcm,0)
 sizePreview(width,height);fit()
 $('resolution').textContent=width+' × '+height
 result.pcm=null;pcm=null;result.samples=null
 if(!saved&&$('model').value!=='manual'){
  say('음성 모델 준비 중 · 첫 실행은 시간이 걸려요.')
  const lang=$('lang').value,quality=$('model').value
  let r
  // Keep a fallback copy only when requesting the larger model.
  try{r=await runJob('recognize',{lang,quality,samples},quality==='small'?[]:[samples.buffer])}
  catch(err){
   if(cancelled||quality!=='small')throw err
   warning='정밀 인식 실패 · 기본 모델 사용. '
   say(warning)
   r=await runJob('recognize',{lang,quality:'base',samples},[samples.buffer])
  }
  samples=null
  refineSpeech=speechTiming(speech.getChannelData(0),48000)
  let acoustic=null
  if(quality!=='tiny'&&r.words.length){
   try{
    acoustic=await runJob('acoustic',{lang,samples:r.samples},[r.samples.buffer])
   }catch(err){
    if(cancelled)throw err
    warning='발음 모델을 열지 못해 간편 분석을 사용했어요. '
   }
  }
  lastAlignment=acoustic
  words=refineSpeech(r.words,acoustic)
  if(!acoustic&&quality!=='tiny')words.forEach(w=>w.review=true)
  words=withJoinedWords(words,lang)
  $('search').value=''
  $('sort').value='abc'
 }
 videos.forEach(v=>{v.muted=true;v.currentTime=0})
 if(saved){
  ;({words,clips,selected,style,end,manual,bpm,groupIds=[]}=JSON.parse(saved.state))
  seq=Math.max(seq,...clips.map(c=>c.id));$('lang').value=saved.lang;if(saved.model)$('model').value=saved.model;showModelSize()
  $('beat').value=bpm;$('vol').value=saved.volume;gain.gain.value=saved.volume/100;loadBeat();sync()
 }
 $('addword').disabled=false;fit();list();draw()
 if(auto)return await generate(warning)
 say(saved?'편집 내용을 복구했습니다. 내 글꼴은 다시 불러오세요.':words.length?warning+words.filter(w=>!w.joined).length+'개 추출 · 확인 필요 '+words.filter(w=>!w.joined&&w.review).length+'개':'인식한 어절이 없어요. 직접 추가할 수 있어요.')
 }catch(e){say(e.message);if(speech&&info){$('addword').disabled=false;list();draw()}}finally{lock(false)}
}
// Consecutive spoken words can be returned as a single source range.
const compactText=s=>s.toLowerCase().normalize('NFC').replace(/[^a-z0-9가-힣]/g,'')
function withJoinedWords(raw,lang){
 const result=raw.slice()
 for(let i=0;i<raw.length;i++){
  const w=raw[i]
  if(w.unplaced)continue
  let text=w.text,review=w.review
  for(let j=i+1;j<Math.min(i+4,raw.length);j++){
   const next=raw[j],gap=next.start-raw[j-1].end
   if(next.unplaced||gap<-.001||gap>.18||/[.!?。]$/.test(text))break
   review||=next.review
   text+=(lang==='ko'?'':' ')+next.text
   result.push({text,start:w.start,end:next.end,review,joined:true})
  }
 }
 return result
}
function replacementPreview(){
 const find=$('findText').value.trim(),to=$('newText').value.trim()
 const count=find?words.filter(w=>!w.joined&&w.text.includes(find)).length:0
 const used=find?clips.filter(c=>textOf(c).includes(find)).length:0
 $('matchCount').textContent='보관함 '+count+'어절 · 타임라인 '+used+'개'
 $('confirmReplace').disabled=!(count||used)||!to||find===to
}
$('replaceText').onclick=()=>{
 pause()
 $('findText').value=$('search').value.trim()
 $('newText').value=''
 replacementPreview()
 $('replaceDialog').showModal()
}
$('findText').oninput=$('newText').oninput=replacementPreview
$('cancelReplace').onclick=()=>$('replaceDialog').close()
$('replaceDialog').querySelector('form').onsubmit=e=>{
 e.preventDefault()
 if($('confirmReplace').disabled)return
 const find=$('findText').value.trim(),to=$('newText').value.trim()
 const replace=t=>t.replaceAll(find,()=>to)
 remember()
 for(const c of clips)if(c.text!=null)c.text=replace(c.text)
 for(const w of words)w.text=replace(w.text)
 $('search').value=''
 $('replaceDialog').close()
 list();sync();draw();say('자막을 교정했어요. Ctrl+Z로 되돌릴 수 있어요.')
}
function list(){
 $('replaceText').disabled=!words.length
 const q=$('search').value.trim().toLowerCase(),root=$('words')
 root.replaceChildren()
 const key=compactText(q)
 const ids=words.map((_,i)=>i).filter(i=>{
  const w=words[i]
  if($('sort').value==='review'&&!w.review)return false
  if(w.joined)return !!key&&compactText(w.text)===key
  return w.text.toLowerCase().includes(q)||!!key&&compactText(w.text).includes(key)
 })
 const cmp=new Intl.Collator($('lang').value,{sensitivity:'base',numeric:true})
 if($('sort').value==='abc')ids.sort((a,b)=>cmp.compare(words[a].text,words[b].text)||words[a].start-words[b].start)
 else ids.sort((a,b)=>words[a].start-words[b].start)
 $('count').textContent=ids.length
 if(!ids.length)root.innerHTML='<div class="empty">'+icon('wave')+($('sort').value==='review'&&!q?'확인이 필요한 어절이 없어요.':q?'검색 결과가 없어요.':'분석한 어절이 여기에 표시돼요.<br>원하는 순서로 배치해 보세요.')+'</div>'
 for(const i of ids){
 const w=words[i],el=document.createElement('div')
 el.className='word';el.draggable=true;el.title=w.text+' · '+fmt(w.start)+' – '+fmt(w.end)
 el.innerHTML=icon('grip')+'<button title="어절 듣기">'+icon('play')+'</button><span></span><small>'+fmt(w.start)+'</small><button title="재생 위치에 추가">＋</button>'
 if(w.joined){
  el.querySelector('small').textContent='이어진 구간'
  el.title+=' · 붙여 말한 어절을 한 클립으로 사용합니다.'
 }
 if(w.review){
  const badge=el.querySelector('small')
  badge.textContent=w.unplaced?'위치 불확실':'확인 필요';badge.style.color='#ffd181'
  el.title+=' · 발음 경계 또는 인식이 불확실해요. 듣고 확인하세요.'
 }
 el.querySelector('span').textContent=w.text
 el.querySelector('button').onclick=()=>audition(w.start,w.end)
 el.lastElementChild.onclick=()=>insert(i,at,true)
 el.ondragstart=e=>{e.dataTransfer.setData('text/plain',JSON.stringify({w:i}));e.dataTransfer.effectAllowed='copy'}
 el.ondblclick=e=>{if(!e.target.closest('button'))edit(i)}
 el.oncontextmenu=e=>{e.preventDefault();const m=$('menu');m.hidden=false;m.style.left=Math.min(innerWidth-110,e.clientX)+'px';m.style.top=Math.min(innerHeight-44,e.clientY)+'px';m.onclick=()=>edit(i)}
 root.append(el)
 }}
$('search').oninput=list;$('sort').onchange=list
document.addEventListener('click',()=>$('menu').hidden=true)
let editing
function edit(i){
 pause();editing=i;const w=words[i]||{text:'',start:0,end:Math.min(info.duration,.5)}
 $('wordtext').value=w.text;$('from').value=w.start;$('to').value=w.end;$('problem').textContent=''
 $('edit').querySelector('h2').textContent=i<0?'어절 추가':'어절 수정'
 $('edit').showModal();$('wordtext').select()
}
$('addword').onclick=()=>edit(-1)
$('cancel').onclick=()=>$('edit').close()
$('adjust').onclick=()=>{if(active())edit(active().w)}
function changeRange(action){
 const w={text:$('wordtext').value,start:+$('from').value,end:+$('to').value}
 if(!(w.start>=0&&w.start<w.end&&w.end<=info.duration+.001))return
 if(action==='auto'){
  refineSpeech??=speechTiming(speech.getChannelData(0),48000)
  const corrected=refineSpeech([w],lastAlignment)[0]
  if(!corrected)return
  $('from').value=+corrected.start.toFixed(4)
  $('to').value=+corrected.end.toFixed(4)
 }else $('to').value=+Math.min(info.duration,Math.max(w.start+.01,w.end+action)).toFixed(4)
 $('problem').textContent=''
 $('sample').click()
}
$('correct').onclick=()=>changeRange('auto')
$('shorten').onclick=()=>changeRange(-.1)
$('lengthen').onclick=()=>changeRange(.1)
$('sample').onclick=()=>audition(+$('from').value,+$('to').value)
$('edit').querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const w={text:$('wordtext').value.trim(),start:+$('from').value,end:+$('to').value}
 if(!w.text||w.end<=w.start||w.end>info.duration+.001)return $('problem').textContent='어절과 시간을 확인하세요. 영상 길이 '+info.duration.toFixed(3)+'초'
 if(clips.some(c=>c.w===editing&&c.at+(w.end-w.start)/speed(c)>1800.000001))return $('problem').textContent='클립이 30분을 넘어요.'
 remember()
 const old=words[editing]
 if(old?.joined)w.joined=true
 for(const c of clips)if(c.w===editing){
  if(w.text!==old.text)delete c.text
  if(w.start!==old.start||w.end!==old.end){delete c.knots;delete c.trim}
 }
 words[editing<0?words.length:editing]=w;$('edit').close();list();sync();extend();draw()
}
const px=()=>+$('zoom').value*bpm/60
const pos=e=>clamp((e.clientX-$('rail').getBoundingClientRect().left)/px(),0,1800)
function snap(t,free=false){
 if(free)return clamp(t,0,1800)
 const step=+$('snap').value*60/bpm
 return clamp(step?Math.round(t/step)*step:t,0,1800)
}
function extend(){if(!manual)end=Math.min(1800,Math.max(end,...clips.map(finish)))}
const rateLabel=rate=>Number(rate.toFixed(3))+'×'
function stretchGeometry(c,side,boundary){
 const left=side==='left',fixed=left?finish(c):c.at
 const raw=word(c).end-word(c).start
 const available=left?fixed:1800-fixed
 const duration=clamp(left?fixed-boundary:boundary-fixed,raw/Math.max(3,speed(c)),Math.min(raw*2,available))
 const rate=clamp(raw/duration,.5,Math.max(3,speed(c)))
 return {at:left?Math.max(0,fixed-raw/rate):fixed,rate}
}
function applyStretch(c,change){
 // Scale the output coordinates only. Keep every source vowel anchor intact.
 if(c.knots)c.knots=c.knots.map(([t,x])=>[t*speed(c)/change.rate,x])
 Object.assign(c,change)
}
function dragEdge(e,el,c,side){
 const x=e.clientX,scroller=$('scroll'),scroll=scroller.scrollLeft
 const initial=side==='left'?c.at:finish(c),scale=px()
 const geometry=ev=>{
  const edge=initial+(ev.clientX-x+scroller.scrollLeft-scroll)/scale
  return stretchGeometry(c,side,ev.shiftKey?snap(edge):edge)
 }
 const duration=k=>(word(c).end-word(c).start)/k.rate
 el.classList.add('stretching')
 el.setPointerCapture(e.pointerId)
 const cleanup=()=>{
  el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=null
 }
 el.onpointermove=ev=>{
  const k=geometry(ev)
  el.style.left=k.at*scale+'px'
  el.style.width=duration(k)*scale+'px'
  $('hint').textContent=textOf(c)+' · '+rateLabel(k.rate)+' · '+duration(k).toFixed(3)+'초 · Shift로 박자 맞춤'
 }
 el.onpointercancel=el.onlostpointercapture=()=>{cleanup();draw(false)}
 el.onpointerup=ev=>{
  cleanup()
  if(Math.abs(ev.clientX-x)>=1){
   const k=geometry(ev)
   if(Math.abs(k.rate-speed(c))>1e-9){
    remember();applyStretch(c,k);extend()
   }
  }
  select(c)
 }
}
// Keep the anchor stable when extending or contracting the range.
function members(){
 return clips.filter(c=>c.id===selected||groupIds.includes(c.id))
}
function rangeTo(c){
 const anchor=active()
 if(!anchor)return select(c)
 const a=clips.indexOf(anchor),b=clips.indexOf(c)
 groupIds=clips.slice(Math.min(a,b),Math.max(a,b)+1).map(k=>k.id)
 if(groupIds.length===1)groupIds=[]
 draw(false);planBackup()
}
function bounds(group){
 return {left:Math.min(...group.map(c=>c.at)),right:Math.max(...group.map(finish))}
}
function boundDelta(group,delta){
 const {left,right}=bounds(group)
 return clamp(delta,-left,1800-right)
}
function shiftGroup(group,delta,copy,anchor,advance=false){
 if(!group.length)return
 if(copy&&group.length+clips.length>6000)return say('복사하면 6000개를 넘어요.')
 const {left,right}=bounds(group)
 if(left+delta<-.000001||right+delta>1800.000001)return say('30분 안에 배치할 공간이 부족해요.')
 remember()
 const result=copy?structuredClone(group):group
 const index=Math.max(0,group.indexOf(anchor))
 for(const c of result){
  c.at=Math.max(0,c.at+delta)
  if(copy){c.id=++seq;clips.push(c)}
 }
 const main=result[index]
 selected=main.id;style={...main.style}
 groupIds=result.length>1?result.map(c=>c.id):[]
 extend();at=Math.min(end,advance?bounds(result).right:main.at)
 sync();draw()
 if(copy)say(result.length+'개 복사 완료 · Ctrl+Z로 취소')
}
function dragGroup(e,el,c){
 const group=members().includes(c)?members():[c]
 const anchor=group.includes(active())?active():c
 const lane=$('lane'),scroll=$('scroll'),x=e.clientX,offset=scroll.scrollLeft
 const elements=group.map(k=>lane.children[clips.indexOf(k)])
 const ghosts=[]
 const scale=px(),initialWidth=$('rail').style.width
 let moved=false
 const copying=ev=>e.ctrlKey||e.metaKey||ev.ctrlKey||ev.metaKey
 function delta(ev){
  const dx=ev.clientX-x+scroll.scrollLeft-offset
  return boundDelta(group,snap(c.at+dx/scale,ev.altKey)-c.at)
 }
 function cleanup(){
  el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=null
  for(const ghost of ghosts)ghost.remove()
  $('rail').style.width=initialWidth
 }
 el.setPointerCapture(e.pointerId)
 el.onpointermove=ev=>{
  if(!moved&&Math.abs(ev.clientX-x)<(ev.altKey?1:2))return
  moved=true
  const rect=scroll.getBoundingClientRect()
  if(ev.clientX>rect.right-32)scroll.scrollLeft+=18
  if(ev.clientX<rect.left+32)scroll.scrollLeft-=18
  const d=delta(ev),copy=copying(ev)
  const {left,right}=bounds(group)
  $('rail').style.width=Math.max(parseFloat(initialWidth),(right+d)*scale+60)+'px'
  elements.forEach((item,i)=>{
   if(copy&&!ghosts[i]){
    const ghost=item.cloneNode(false)
    ghost.textContent=textOf(group[i]);ghost.className='clip copy-origin'
    ghosts[i]=ghost;lane.append(ghost)
   }
   if(ghosts[i]){ghosts[i].hidden=!copy;ghosts[i].style.left=group[i].at*scale+'px'}
   item.style.left=(group[i].at+d)*scale+'px'
   item.classList.add('selected','moving')
  })
  $('hint').textContent=group.length+'개 '+(copy?'복사':'이동')+' · '+fmt(left+d)+' – '+fmt(right+d)
 }
 el.onpointercancel=el.onlostpointercapture=()=>{cleanup();draw(false)}
 el.onpointerup=ev=>{
  const d=delta(ev),copy=copying(ev)
  cleanup()
  if(!moved&&Math.abs(ev.clientX-x)<(ev.altKey?1:2)){
   if(ev.altKey){
    const t=pos(ev),layers=clips.filter(k=>k.at<=t&&t<finish(k))
    const j=layers.findIndex(k=>k.id===selected)
    if(layers.length>1)return select(layers[j<0?layers.length-2:(j+layers.length-1)%layers.length])
   }
   return select(c)
  }
  if(copy&&clips.length+group.length>6000){draw(false);return say('복사하면 6000개를 넘어요.')}
  if(Math.abs(d)<1e-8)return draw(false)
  shiftGroup(group,d,copy,anchor)
 }
}
const charts=new WeakMap()
let rulerKey=""
function draw(dirty=true){
 spans=resolveOverlaps()
 const zoom=+$('zoom').value
 const width=Math.max($('scroll').clientWidth,Math.min(1800,Math.max(end,...clips.map(finish))+8*60/bpm)*px()+24)
 $('rail').style.width=width+'px';$('rail').style.setProperty('--beat',zoom+'px')
 const rulerSize=zoom+'-'+Math.ceil(width/zoom)
 if(rulerSize!==rulerKey){
 rulerKey=rulerSize
 $('ruler').replaceChildren()
 for(let i=0;i<width/zoom;i++){
 const tick=document.createElement('span')
 tick.style.left=i*zoom+'px';tick.textContent=i%4? '· '+(i%4+1):String(i/4+1).padStart(2,'0')
 if(i%4)tick.style.color='#72757c'
 $('ruler').append(tick)
 }
 }
 $('lane').replaceChildren()
 let coveredUntil=0
 for(const c of clips){
 const el=document.createElement('div'),width=lengthOf(c)*px()
 el.className='clip'+(c.id===selected||groupIds.includes(c.id)?' selected':'');el.style.left=c.at*px()+'px';el.style.width=width+'px'
 el.textContent=textOf(c);el.title=textOf(c)+' · '+fmt(c.at)+' – '+fmt(finish(c))+' · '+rateLabel(speed(c))
 if(c.at<coveredUntil-1e-6){
  el.classList.add('overlap')
  el.title+=' · 겹친 구간 우선 재생 · Alt+클릭으로 아래 클립 선택'
 }
 coveredUntil=Math.max(coveredUntil,finish(c))
 let chart=charts.get(c)
 const cacheKey=word(c).start+'-'+word(c).end+'-'+Math.ceil(width)
 if(!chart||chart.dataset.key!==cacheKey){
  chart=document.createElement('canvas');chart.width=Math.min(2400,Math.ceil(width));chart.height=24
  waveform(chart,speech,word(c).start,word(c).end-word(c).start,'#c3fa62')
  chart.dataset.key=cacheKey;charts.set(c,chart)
 }
 el.append(chart)
 for(const side of ['left','right']){
  const edge=document.createElement('span')
  edge.className='speed-edge '+side
  edge.dataset.edge=side
  edge.title='드래그로 배속 조절 · Shift로 박자 맞춤'
  el.append(edge)
 }
 el.onpointerdown=e=>{
 if(e.button!==0)return
 e.stopPropagation();pause()
 const side=e.target.dataset.edge
 if(e.ctrlKey||e.metaKey)return dragGroup(e,el,c)
 if(e.shiftKey&&active()&&c.id!==selected)return rangeTo(c)
 if(side)return dragEdge(e,el,c,side)
 if(e.shiftKey)return rangeTo(c)
 dragGroup(e,el,c)
 }
 $('lane').append(el)
 }
 $('shade').style.left=$('marker').style.left=end*px()+'px';$('duration').textContent='/ '+fmt(end)
 $('end').value=+end.toFixed(3)
 $('adjust').disabled=$('delete').disabled=$('duplicate').disabled=!active()
 $('hint').textContent=groupIds.length?groupIds.length+'개 선택 · 드래그 이동 · Ctrl+드래그 복사 · Esc 해제':active()?textOf(active())+' · '+fmt(active().at)+' – '+fmt(finish(active()))+' · '+rateLabel(speed(active()))+'   /   Shift+클릭 범위 선택 · Ctrl+드래그 복사':'겹치면 뒤 클립 우선 · Alt 드래그로 자유 배치'
 if(dirty)changed();preview()
}
function select(c){
 pause();groupIds=[];selected=c?.id??null
 if(c){style={...c.style};at=Math.min(c.at,end)}
 sync();draw(false)
}
function fits(w,t,c){
 return t>=0&&t+(c?lengthOf(c):words[w].end-words[w].start)<=1800.000001
}
function insert(w,t,advance=false,copy=null){
 if(!words[w]||clips.length>=6000)return say('클립은 6000개까지 배치할 수 있습니다.')
 if(!fits(w,t,copy))return say('클립이 30분을 넘어요.')
 remember()
 const c={...copy,w,id:++seq,at:t,style:{...(copy?.style||style)}}
 clips.push(c);extend();select(c)
 if(advance)seek(finish(c))
 say(t>=end?'컷 지점 뒤에 있어요. 종료 시간을 늘려주세요.':'겹치는 동안 뒤 클립이 우선 재생됩니다.')
}
$('duplicate').onclick=()=>{
 const group=members()
 if(!group.length)return
 const {left,right}=bounds(group)
 shiftGroup(group,right-left,true,active())
}
$('delete').onclick=()=>{
 if(!active())return
 const remove=new Set(members())
 remember();clips=clips.filter(c=>!remove.has(c));select(null)
 if(!clips.length)videos[front].currentTime=0
}
$('rail').ondragover=e=>{
 e.preventDefault();$('ghost').hidden=false;$('ghost').style.left=snap(pos(e),e.altKey)*px()+'px'
 const r=$('scroll').getBoundingClientRect()
 if(e.clientX>r.right-35)$('scroll').scrollLeft+=18
 if(e.clientX<r.left+35)$('scroll').scrollLeft-=18
}
document.addEventListener('dragend',()=>$('ghost').hidden=true)
$('rail').ondrop=e=>{
 e.preventDefault();$('ghost').hidden=true
 try{const {w}=JSON.parse(e.dataTransfer.getData('text/plain'));if(Number.isInteger(w))insert(w,snap(pos(e),e.altKey))}catch{}
}
$('rail').onpointerdown=e=>{
 if(e.button!==0)return
 const rail=$('rail'),cut=e.target===$('marker')
 if(!cut&&e.shiftKey&&active()){
  pause()
  const t=pos(e)
  rangeTo(visibleAt(t)||clips.findLast(k=>k.at<=t)||clips[0])
  return
 }
 if(cut)remember();else pause()
 rail.setPointerCapture(e.pointerId)
 const move=ev=>{
 const t=pos(ev)
 if(cut){
 end=clamp(t,.04,1800);manual=true;at=Math.min(at,end)
 $('shade').style.left=$('marker').style.left=end*px()+'px'
 $('duration').textContent='/ '+fmt(end);$('end').value=+end.toFixed(3);preview()
 }
 else{at=Math.min(t,end);focusAt();preview()}
 }
 move(e);rail.onpointermove=move;rail.onlostpointercapture=()=>{rail.onpointermove=null;if(cut)draw()}
}
function trim(t){
 if(!(t>=.04&&t<=1800)){say('끝 시간을 0.04~1800초로 지정하세요.');$('end').value=end;return}
 remember();end=t;manual=true;at=Math.min(end,at);draw();say('컷 이후 클립은 저장되지 않아요. 끝 시간을 늘리면 다시 보입니다.')
}
$('cut').onclick=()=>trim(at);$('end').onchange=()=>trim(+$('end').value)
$('zoom').oninput=()=>{draw(false);wave();$('scroll').scrollLeft=Math.max(0,at*px()-$('scroll').clientWidth/2)}
$('beat').onchange=()=>{remember();bpm=+$('beat').value;if(!manual&&!clips.length)end=24*60/bpm;draw();loadBeat();if(clips.length)say('반주 변경 · 자동생성을 누르면 새 박자에 맞춰 다시 배치합니다.')}
function copyClip(){
 const c=active()
 if(!c)return say('복사할 클립을 먼저 선택하세요.')
 clipCopy=structuredClone(members().map(clip=>({clip,source:word(clip)})))
 say(clipCopy.length+'개 복사 완료 · 원하는 위치에서 Ctrl+V')
}
function pasteClip(){
 const group=[]
 for(const {clip,source} of clipCopy){
  const w=words[clip.w]
  if(!w||w.start!==source.start||w.end!==source.end)
   return say('원본 구간이 변경됐어요. 클립을 다시 복사하세요.')
  group.push({...clip,text:clip.text??(w.text===source.text?undefined:source.text)})
 }
 if(manual&&at>=end)return say('컷 지점 앞을 선택하거나 끝 시간을 늘려주세요.')
 shiftGroup(group,at-bounds(group).left,true,group[0],true)
}
document.addEventListener('keydown',e=>{
 if(busy||$('sourceLost').open||$('rescue').open||$('songDialog').open||$('replaceDialog').open||$('edit').open||$('result').open)return
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='s'&&file){
  e.preventDefault();if(!e.repeat)saveProject();return
 }
 if(e.target.matches('input,select,textarea'))return
 if(e.target.isContentEditable||e.isComposing||e.defaultPrevented)return
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey){
  const key=e.key.toLowerCase()
  if(key==='c'&&active()&&!window.getSelection()?.toString()){
   e.preventDefault();if(!e.repeat)copyClip();return
  }
  if(key==='v'&&clipCopy){
   e.preventDefault();if(!e.repeat)pasteClip();return
  }
 }
 if(e.key==='Escape'&&groupIds.length){select(active());return}
 if(e.shiftKey&&active()&&(e.key==='Home'||e.key==='End')){
  e.preventDefault();pause();rangeTo(e.key==='Home'?clips[0]:clips.at(-1));return
 }
 if(e.code==='Space'){e.preventDefault();play()}
 if(e.key==='Delete'||e.key==='Backspace')$('delete').click()
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
 e.preventDefault()
 const step=(e.altKey ? .005 : (+$('snap').value*60/bpm||.005))*(e.key==='ArrowLeft'?-1:1),c=active()
 if(c&&!e.shiftKey){const group=members(),d=boundDelta(group,step);if(d)shiftGroup(group,d,false,c)}
 else seek(at+step)
 }
})
let resultUrl='',temporary=''
async function removeTemp(name){
 if(!name)return
 try{const dir=await navigator.storage.getDirectory();await dir.removeEntry(name)}catch{}
}
function clearResult(){
 renderedFile=null
 if(resultUrl)URL.revokeObjectURL(resultUrl)
 resultUrl='';removeTemp(temporary);temporary=''
}
// Remove interrupted exports from previous days, never files from an active session.
async function cleanOld(){
 try{
  const dir=await navigator.storage.getDirectory()
  for await(const [name,handle] of dir.entries()){
   if(/^flowcut-[a-f0-9-]+\.mp4$/.test(name)&&handle.kind==='file'&&Date.now()-(await handle.getFile()).lastModified>86400000)await removeTemp(name)
  }
 }catch{}
}
if(!location.pathname.endsWith('/recover.html')&&!location.search.includes('recover=1'))cleanOld()
$('quality').onchange=changed
$('export').onclick=async()=>{
 if(!clips.some(c=>c.at<end))return say('컷 지점 앞에 어절을 놓아주세요.')
 pause();lock(true);cancelled=false;backup()
 try{
 if(!await sourceAvailable())return
 clearResult()
 say('내 PC에서 인코더 준비 중…')
 const light=$('quality').value==='eco'
 const [width,height]=dims(info.width,info.height,light?1280:1920)
 const items=spans.filter(s=>s.at<end).map(s=>s.clip)
 const layout=exportPlan()
 const buf=await loadBeat()
 const beat=[0,1].map(i=>buf.getChannelData(Math.min(i,buf.numberOfChannels-1)).slice())
 const pcm=voiceTrack()
 temporary='flowcut-'+crypto.randomUUID()+'.mp4'
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const r=await runJob('local',{action:'render',file,width,height,clips:layout,light,end,beat,pcm,name:temporary,volume:+$('vol').value/100},
 [pcm.buffer,beat[0].buffer,beat[1].buffer],async index=>{
  paint(canvas,items[index])
  return createImageBitmap(canvas)
 })
 canvas.width=canvas.height=1
 await checkVideo(r.result)
 renderedFile=r.result.slice(0,r.result.size,'video/mp4')
 resultUrl=URL.createObjectURL(renderedFile)
 $('directMP4').href=resultUrl
 $('directMP4').hidden=!window.showSaveFilePicker
 $('mp4Status').textContent=''
 $('download').href=resultUrl
 $('showResult').hidden=false;$('download').hidden=false;$('export').hidden=true
 say('완료 · '+width+' × '+height+' · '+(r.codec==='avc'?'H.264':'VP9')+' · MP4 저장을 누르세요.')
 }catch(e){clearResult();if(await sourceAvailable())say('MP4 내보내기 실패 · '+e.message)}finally{lock(false)}
}
$('showResult').onclick=()=>{
 pause();$('final').src=$('saveResult').href=$('download').href;$('result').showModal()
}
$('closeResult').onclick=()=>$('result').close()
$('result').onclose=()=>{$('final').pause();$('final').removeAttribute('src');$('final').load()}
window.onbeforeunload=e=>{if((clips.length&&$('download').hidden)||busy){e.preventDefault();e.returnValue=''}}
sync();list();draw();loadBeat()

async function saveLocal(blob,name,handle){
 if(!handle){
  const link=document.createElement('a')
  link.download=name;link.href=URL.createObjectURL(blob)
  document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),600000)
  return '다운로드 요청 · 완료 여부를 확인하세요.'
 }
 if(/\.mp4$/i.test(name))await checkVideo(blob)
 const stream=await handle.createWritable()
 await blob.stream().pipeTo(stream)
 const saved=await handle.getFile()
 if(!saved.size||saved.size!==blob.size)throw Error('저장된 파일의 크기가 다릅니다.')
 return '저장 완료 · '+saved.name
}
const mp4Options=name=>({
 suggestedName:name,excludeAcceptAllOption:true,
 types:[{description:'MP4 동영상',accept:{'video/mp4':['.mp4']}}]
})
async function chooseTarget(name){
 if(!window.showSaveFilePicker)return null
 if(!/\.mp4$/i.test(name))return window.showSaveFilePicker({suggestedName:name})
 const handle=await window.showSaveFilePicker(mp4Options(name))
 if(!/\.mp4$/i.test(handle.name))throw Error('파일명 끝에 .mp4를 붙여 주세요.')
 return handle
}
async function checkVideo(blob){
 if(!blob?.size)throw Error('영상 파일이 비어 있습니다.')
 await blob.slice(0,64).arrayBuffer()
 await blob.slice(-64).arrayBuffer()
}
$('cancelSource').onclick=()=>$('sourceLost').close()
$('sourceAgain').onchange=async e=>{
 const input=e.target,chosen=input.files[0]
 input.value=''
 if(!chosen||busy)return
 input.disabled=true
 try{
  const video=/\.flowcut$/i.test(chosen.name)?(await ProjectFile.unpack(chosen,defaults,availableTempos())).video:chosen
  if(video.size!==file.size)throw Error('기존 원본과 크기가 다릅니다. 같은 영상을 선택하세요.')
  await checkVideo(video)
  if(!$('sourceLost').open)return
  if((video.name!==file.name||video.lastModified!==file.lastModified)&&!confirm('파일명이나 수정일이 다릅니다. 같은 원본 영상이 맞나요?'))return
  const previous=url
  file=video;url=URL.createObjectURL(file);setSource(url)
  URL.revokeObjectURL(previous)
  $('filename').textContent=file.name
  backup();$('sourceLost').close();say('원본 재연결 완료 · MP4 내보내기를 다시 눌러 주세요.')
 }catch(err){$('sourceError').textContent=err.message}
 finally{input.disabled=false}
}
async function sourceAvailable(){
 try{await checkVideo(file);return true}
 catch{
  backup()
  $('sourceError').textContent=file?.name||''
  if(!$('sourceLost').open)$('sourceLost').showModal()
  say('원본 접근 불가 · 복구 메뉴에서 편집 정보도 따로 저장할 수 있어요.')
  return false
 }
}
const report=text=>$('rescueStatus').textContent=text
let pendingDraft=null,renderedFile=null
function recoveryAction(row,label,fn){
 const b=document.createElement('button')
 b.textContent=label
 b.onclick=async()=>{b.disabled=true
  try{await fn()}catch(err){report(err.name==='AbortError'?'취소했어요.':err.message+' · 편집 정보는 복사해서 메모장에도 저장할 수 있어요.')}
  finally{b.disabled=false}
 }
 row.append(b)
}
function rowFor(root,title){
 const row=document.createElement('section'),p=document.createElement('p')
 p.textContent=title;row.style.overflowWrap='anywhere';row.append(p);root.append(row);return row
}
function showDraft(d){
 const state=JSON.parse(d.state),name=d.source[0]
 const row=rowFor($('drafts'),name+' · '+state.clips.length+'클립 · '+fmt(state.end)+' · '+state.bpm+' BPM')
 const json=JSON.stringify(d),target=name+'.flowcut.json'
 recoveryAction(row,'편집 정보 저장',async()=>report(await saveLocal(new Blob([json],{type:'application/json'}),target,await chooseTarget(target))))
 recoveryAction(row,'복사',async()=>{await navigator.clipboard.writeText(json);report('메모장에 붙여넣고 UTF-8 텍스트 파일로 저장하세요.')})
 recoveryAction(row,'원본 영상 연결',()=>{pendingDraft=d;$('relink').click()})
}
$('relink').onchange=async e=>{
 const f=e.target.files[0],d=pendingDraft;e.target.value=''
 if(!f||!d||busy)return
 if(f.size!==d.source[1])return report('원본과 파일 크기가 달라요. 같은 원본 영상을 선택하세요.')
 if((f.name!==d.source[0]||f.lastModified!==d.source[2])&&!confirm('이름이나 수정일이 달라요. 같은 원본이 맞나요?'))return
 try{
  const state=JSON.parse(d.state)
  ProjectFile.validate(state,defaults,availableTempos())
  if(!(Number(d.volume)>=0&&Number(d.volume)<=100))throw Error('볼륨 설정 오류')
  if((clips.length||words.length)&&!confirm('현재 편집을 복구본으로 교체할까요?'))return
  $('rescue').close()
  if(url)URL.revokeObjectURL(url)
  file=f;url=URL.createObjectURL(f);$('filename').textContent=f.name;setSource(url)
  await analyzeFile(d)
 }catch(err){report(err.message)}
}
async function rescue(imported){
 if(busy)return
 pause();report('');$('drafts').replaceChildren();$('movies').replaceChildren()
 $('rescue').showModal()
 if(imported)showDraft(imported)
 else{
  if(file&&info&&speech)showDraft({source:[file.name,file.size,file.lastModified],state:snapshot(),volume:$('vol').value,lang:$('lang').value,model:$('model').value})
  try{
   for(const key of Object.keys(sessionStorage)){
    if(!key.startsWith('flowcut.v11:')||(file&&info&&key===draftId(file)))continue
    try{showDraft({...JSON.parse(sessionStorage.getItem(key)),source:JSON.parse(key.slice('flowcut.v11:'.length))})}catch{}
   }
  }catch{}
 }
 if(!$('drafts').childElementCount)report('이 탭에 임시 편집본이 없어요. 기존 편집 탭을 복제한 뒤 복제 탭 주소창에 복구 주소를 입력하세요.')
 try{
  const dir=await navigator.storage.getDirectory()
  for await(const [name,h] of dir.entries()){
   if(!/^flowcut-[a-f0-9-]+\.mp4$/.test(name)||h.kind!=='file')continue
   const f=await h.getFile()
   if(!f.size)continue
   const row=rowFor($('movies'),new Date(f.lastModified).toLocaleString()+' · '+(f.size/1048576).toFixed(1)+' MB')
   recoveryAction(row,'MP4 저장',async()=>report(await saveLocal(f,'Flowcut-recovered.mp4',await chooseTarget('Flowcut-recovered.mp4'))))
   if(window.showSaveFilePicker)recoveryAction(row,'바로 다운로드',async()=>report(await saveLocal(f,'Flowcut-recovered.mp4',null)))
  }
 }catch{}
 if(!$('movies').childElementCount)$('movies').textContent='남은 파일이 없습니다.'
}
$('recoverBtn').onclick=()=>rescue()
$('closeRescue').onclick=()=>$('rescue').close()
function mp4Message(msg){
 $('mp4Status').textContent=msg
 say(msg)
}
$('directMP4').onclick=()=>mp4Message('다운로드 요청 · 브라우저의 다운로드 목록에서 확인하세요.')
let savingVideo=false
for(const id of ['download','saveResult'])$(id).onclick=async e=>{
 if(!renderedFile||savingVideo||busy){e.preventDefault();return}
 if(!window.showSaveFilePicker){
  mp4Message('다운로드 요청 · 브라우저의 다운로드 목록에서 확인하세요.')
  return
 }
 e.preventDefault()
 const f=renderedFile
 savingVideo=true
 lock(true);$('stopjob').hidden=true
 try{
  const handle=await chooseTarget('Flowcut.mp4')
  mp4Message('MP4 파일을 쓰는 중입니다. 탭을 닫지 마세요.')
  mp4Message(await saveLocal(f,'Flowcut.mp4',handle))
 }catch(err){
  if(err.name==='AbortError'){mp4Message('저장 취소 · 렌더링 결과는 유지됩니다.');return}
  if(!$('result').open)$('showResult').click()
  mp4Message('저장 실패 · '+err.message+' · 바로 다운로드를 눌러 주세요.')
 }finally{savingVideo=false;lock(false)}
}
if(location.pathname.endsWith('/recover.html')||location.search.includes('recover=1'))rescue()
