// This worker receives only mono PCM. Its network requests are fixed model/runtime downloads.
import {pipeline,env} from '../vendor/transformers.js'
env.allowLocalModels=false
env.useBrowserCache=true
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
env.backends.onnx.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/'
const rate=16000
function progress(text){postMessage({text})}
function sections(samples){
 // End at a quiet 80 ms window to avoid cutting voiced syllables.
 const result=[]
 let a=0
 while(a<samples.length){
  let b=samples.length
  if(b-a>rate*24){
   let min=Infinity
   for(let i=a+rate*17;i<a+rate*24-1280;i+=320){
    let energy=0
    for(let k=i;k<i+1280;k+=4)energy+=samples[k]**2
    if(energy<=min){min=energy;b=i+640}
   }
  }
  result.push([a,b]);a=b
 }
 return result
}
function timed(chunks,offset,duration){
 const words=[]
 for(let i=0;i<chunks.length;i++){
  const ch=chunks[i],parts=ch.text.normalize('NFC').trim().split(/\s+/).filter(Boolean)
  if(!parts.length)continue
  let a=Math.max(0,ch.timestamp[0]??0),b=Math.min(duration,ch.timestamp[1]??chunks[i+1]?.timestamp[0]??a+Math.max(.45,parts.join("").length*.18))
  if(a>=duration)continue
  b=Math.min(duration,Math.max(b,a+.06))
  // Coarse ASR priors only. The acoustic pass determines the cuts.
  const unit=(b-a)/parts.reduce((n,t)=>n+Array.from(t).length,0)
  for(const text of parts){
   const end=a+unit*Array.from(text).length
   words.push({text,start:+(offset+a).toFixed(4),end:+(offset+end).toFixed(4)})
   a=end
  }
 }
 return words
}
self.onmessage=async({data:{samples,lang,quality}})=>{
 try{
  const model=quality==='small'?'Xenova/whisper-small':quality==='base'?'Xenova/whisper-base':'Xenova/whisper-tiny'
  let last=0
  const transcribe=await pipeline('automatic-speech-recognition',model,{
   dtype:'q8',device:'wasm',progress_callback:p=>{
    if(p.status==='progress'&&performance.now()-last>350){
     last=performance.now()
     progress('음성 모델 준비 · '+p.file.split('/').pop().split('_')[0]+' '+(p.progress?Math.round(p.progress)+'%':Math.round(p.loaded/1048576)+' MB'))
    }
   }})
  const words=[],blocks=sections(samples)
  for(const [i,[start,end]] of blocks.entries()){
   progress('이 PC에서 음성 분석 중 · '+(i+1)+' / '+blocks.length)
   const block=samples.slice(start,end)
   // Remove DC and lift quiet passages on the ASR copy only.
   let mean=0,peak=0
   for(const v of block)mean+=v
   mean/=block.length
   for(const v of block)peak=Math.max(peak,Math.abs(v-mean))
   if(peak<.003)continue
   const scale=Math.min(6,.92/peak)
   for(let j=0;j<block.length;j++)block[j]=(block[j]-mean)*scale
   if(!block.some(x=>Math.abs(x)>.003))continue
   const result=await transcribe(block,{language:lang==='ko'?'korean':'english',task:'transcribe',return_timestamps:'word',do_sample:false,num_beams:1,max_new_tokens:224})
   words.push(...timed(result.chunks||[],start/rate,block.length/rate))
  }
  if(quality!=='tiny')postMessage({done:true,words,samples},[samples.buffer])
  else postMessage({done:true,words})
 }catch(err){console.error(err);postMessage({error:'음성 모델을 실행하지 못했어요. 연결을 확인하고 가벼운 모드로 다시 시도하세요.'})}
}
