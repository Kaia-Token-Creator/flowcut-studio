// File slices stay in the browser. One worker and one bounded frame pipeline per operation.
import {Input,BlobSource,ALL_FORMATS,AudioSampleSink,CanvasSink,Output,BufferTarget,StreamTarget,Mp4OutputFormat,CanvasSource,AudioSampleSource,AudioSample,canEncodeAudio,canEncodeVideo} from '../vendor/media.mjs'
const SR=48000
const progress=text=>postMessage({text})
const rest=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function decode(input,track,skipASR){
 const audio=await input.getPrimaryAudioTrack()
 if(!audio||!await audio.canDecode())throw Error('브라우저가 음성을 읽을 수 없어요. AAC 음성이 있는 MP4를 선택하세요.')
 const duration=await track.computeDuration()
 if(!(duration>0&&duration<=1800.1))throw Error('30분 이하 영상을 선택하세요.')
 const pcm=new Float32Array(Math.ceil(duration*SR))
 const sink=new AudioSampleSink(audio)
 let prev=-1,tmp=new Float32Array(0)
 for await(const sample of sink.samples(0,duration)){
  const {timestamp,numberOfFrames:n,numberOfChannels:ch,sampleRate:hz}=sample
  try{
   if(tmp.length<n*ch)tmp=new Float32Array(n*ch)
   sample.copyTo(tmp,{format:'f32',planeIndex:0})
   const offset=Math.round(timestamp*SR)
   for(let i=Math.max(0,-offset);i<n*SR/hz&&i+offset<pcm.length;i++){
    const f=i*hz/SR,j=Math.min(n-1,Math.floor(f)),k=Math.min(j+1,n-1),mix=f-j
    let x=0
    for(let c=0;c<ch;c++)x+=tmp[ch*j+c]*(1-mix)+tmp[ch*k+c]*mix
    pcm[i+offset]=x/ch
   }
  }finally{sample.close()}
  const pct=Math.floor(timestamp*100/duration)
  if(pct>prev){progress('오디오 읽는 중 · '+pct+'%');prev=pct}
 }
 // Decimate only the recognition copy. Keep the 48 kHz voice for playback.
 const samples=new Float32Array(skipASR?0:Math.floor(pcm.length/3))
 for(let i=1;i<samples.length;i++){
  const j=3*i
  samples[i]=(pcm[j-2]+2*pcm[j-1]+3*pcm[j]+2*pcm[j+1]+pcm[j+2])/9
 }
 postMessage({done:true,duration,pcm,samples,width:await track.getDisplayWidth(),height:await track.getDisplayHeight()},[pcm.buffer,samples.buffer])
}
let resolveInk
function caption(index){
 return new Promise(resolve=>{resolveInk=resolve;postMessage({ink:index})})
}
async function destination(name){
 try{
  const dir=await navigator.storage.getDirectory()
  const handle=await dir.getFileHandle(name,{create:true})
  const writer=await handle.createWritable()
  return {target:new StreamTarget(writer,{chunked:true,chunkSize:2**20}),file:async()=>handle.getFile()}
 }catch{
  const target=new BufferTarget()
  return {target,file:async()=>new Blob([target.buffer],{type:'video/mp4'})}
 }
}
function sourceOffset(c,t){
 if(!c.knots)return t*(c.rate??1)
 const knots=c.knots
 let j=1
 while(j<knots.length-1&&t>knots[j][0])j++
 const [a,b]=knots[j-1],[d,e]=knots[j]
 return b+(t-a)*(e-b)/(d-a)
}
// Editors opened before overlap support only send "at". A resumed
// segment, however, must keep the original start (including zero).
function sourceTimestamp(c,time,first,index){
 const origin=c.origin??c.at
 const value=c.start+sourceOffset(c,Math.max(0,time-origin))
 if(!Number.isFinite(value)||!Number.isFinite(first)){
  throw Error((index+1)+'번째 재생 구간의 원본 시간을 계산할 수 없어요. 발음 보정에서 시작과 끝을 확인하세요.')
 }
 return Math.max(first,value)
}
async function render(track,config){
 const {width,height,clips,pcm,beat,volume,end,light,name}=config
 if(!await track.canDecode())throw Error('이 브라우저에서 영상 코덱을 읽을 수 없습니다. 최신 Chrome 또는 Edge를 사용하세요.')
 const fps=light?24:30
 const bitrate=Math.round(Math.max(1000000,width*height*(light?3.3:4.4)))
 const opts={width,height,bitrate,frameRate:fps}
 let codec='avc'
 if(!await canEncodeVideo('avc',opts)){
  if(!await canEncodeVideo('vp9',opts))throw Error('MP4 인코더를 사용할 수 없습니다. 최신 데스크톱 Chrome 또는 Edge에서 시도하세요.')
  codec='vp9'
 }
 if(!await canEncodeAudio('aac',{sampleRate:SR,numberOfChannels:2,bitrate:160000})){
  const {registerAacEncoder}=await import('../vendor/aac.mjs')
  registerAacEncoder()
 }
 const dest=await destination(name)
 const output=new Output({format:new Mp4OutputFormat({fastStart:false}),target:dest.target})
 const sink=new CanvasSink(track,{width,height,fit:'contain',poolSize:3})
 const surface=new OffscreenCanvas(width,height),ctx=surface.getContext('2d',{alpha:false})
 const frozen=new OffscreenCanvas(width,height),hold=frozen.getContext('2d',{alpha:false})
 const video=new CanvasSource(surface,{codec,bitrate,keyFrameInterval:2})
 const audio=new AudioSampleSource({codec:'aac',bitrate:160000})
 output.addVideoTrack(video,{frameRate:fps})
 output.addAudioTrack(audio)
 await output.start()
 let frame=0,offset=0,reported=-1
 const total=Math.ceil(end*fps-1e-7),last=Math.round(end*SR)
 async function writeFrame(){
  const timestamp=frame/fps
  await video.add(timestamp,Math.min(1/fps,end-timestamp))
  frame++
  const limit=Math.min(last,Math.round(frame*SR/fps))
  const data=new Float32Array((limit-offset)*2)
  for(let n=offset;n<limit;n++){
   const voice=pcm[n]||0
   const idx=n%beat[0].length
   for(let k=0;k<2;k++){
    const v=voice+beat[k][idx]*volume
    data[2*(n-offset)+k]=Math.abs(v)<.91?v:Math.sign(v)*(.91+.088*Math.tanh((Math.abs(v)-.91)/.088))
   }
  }
  if(data.length){
   const chunk=new AudioSample({data,format:'f32',numberOfChannels:2,sampleRate:SR,timestamp:offset/SR})
   try{await audio.add(chunk)}finally{chunk.close()}
   offset=limit
  }
  const pct=Math.floor(frame*100/total)
  if(pct!==reported){progress('내 PC에서 MP4 저장 중 · '+pct+'%');reported=pct}
  if(frame%(light?5:15)===0)await rest(light?9:1)
 }
 const first=await track.getFirstTimestamp()
 const startFrame=await sink.getCanvas(sourceTimestamp(clips[0],clips[0].at,first,0))
 if(!startFrame)throw Error('첫 화면을 읽을 수 없습니다. 어절 시간을 확인하세요.')
 hold.drawImage(startFrame.canvas,0,0)
 async function gap(to){
  if(frame>=to)return
  ctx.drawImage(frozen,0,0)
  while(frame<to)await writeFrame()
 }
 for(const [index,c] of clips.entries()){
  await gap(Math.ceil(c.at*fps-1e-7))
  const stop=Math.min(total,Math.ceil(c.stop*fps-1e-7))
  if(stop<=frame)continue
  const times=Array.from({length:stop-frame},(_,i)=>sourceTimestamp(c,(frame+i)/fps,first,index))
  const ink=c.show?await caption(index):null
  try{
   for await(const result of sink.canvasesAtTimestamps(times)){
    if(!result)throw Error('클립을 읽지 못했습니다. 어절 시작 시간을 확인하세요.')
    ctx.drawImage(result.canvas,0,0)
    if(frame===stop-1)hold.drawImage(surface,0,0)
    if(ink)ctx.drawImage(ink,0,0)
    await writeFrame()
   }
  }finally{ink?.close()}
 }
 await gap(total)
 video.close();audio.close()
 await output.finalize()
 postMessage({done:true,result:await dest.file(),codec})
}
self.onmessage=async({data})=>{
 if('caption' in data){resolveInk(data.caption);return}
 let input
 try{
  input=new Input({formats:ALL_FORMATS,source:new BlobSource(data.file,{maxCacheSize:4*1024*1024})})
  const track=await input.getPrimaryVideoTrack()
  if(!track)throw Error('영상 트랙을 찾을 수 없습니다.')
  if(data.action==='decode')await decode(input,track,data.skipASR)
  else await render(track,data)
 }catch(err){console.error(err);postMessage({error:err.message||String(err)})}
 finally{input?.dispose()}
}
