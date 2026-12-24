// Separate worker: the transcription model is released before this pass.
import {AutoModelForCTC,Tensor,env} from '../vendor/transformers.js'
env.allowLocalModels=false
env.useBrowserCache=true
env.backends.onnx.wasm.numThreads=1
env.backends.onnx.wasm.proxy=false
env.backends.onnx.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/'
// Slow gain control on analysis PCM only. A quiet speaker should not vanish
// next to a loud one. Do not normalize silent gaps independently.
function levelAnalysis(x){
 const hop=1600,levels=[]
 for(let i=0;i<x.length;i+=hop){
  let sum=0
  for(let j=i;j<Math.min(x.length,i+hop);j++)sum+=x[j]*x[j]
  levels.push(Math.sqrt(sum/hop))
 }
 const sorted=levels.slice().sort((a,b)=>a-b)
 const target=sorted[Math.floor(sorted.length*.92)]
 if(!target)return
 const gains=levels.map((_,i)=>{
  const band=levels.slice(Math.max(0,i-7),i+8).sort((a,b)=>a-b)
  const peak=band[Math.floor(band.length*.88)]
  return peak>Math.max(.00006,target*.023)?Math.min(12,Math.max(1,target/(peak*1.8))):1
 })
 let gain=gains[0]
 for(let i=0;i<x.length;i++){
  const k=Math.floor(i/hop)
  gain+=(gains[k]-gain)/2400
  x[i]*=gain
 }
}
const packs={
 ko:['XDcobra/wav2vec2-large-xlsr-53-korean-ONNX','a6162331bac7e12c609ffe34c0a641b3efa6df62','int8'],
 en:['Xenova/wav2vec2-base-960h','a19f851b3d42865797e410752b4c570c871e4825','q8']
}
const tell=text=>postMessage({text})
self.onmessage=async({data:{samples,lang}})=>{
 try{
  levelAnalysis(samples)
  const [id,revision,dtype]=packs[lang]
  tell('발음 정렬 모델 준비 중…')
  const response=await fetch('https://huggingface.co/'+id+'/resolve/'+revision+'/vocab.json')
  if(!response.ok)throw Error('vocab')
  const vocab=await response.json(),blank=vocab['[PAD]']??vocab['<pad>'],space=vocab['|']
  let updated=0
  const model=await AutoModelForCTC.from_pretrained(id,{revision,device:'wasm',dtype,progress_callback:p=>{
   if(p.status==='progress'&&performance.now()-updated>400){
    updated=performance.now()
    tell('발음 정렬 모델 준비 · '+Math.round(p.loaded/1e6)+' MB')
   }
  }})
  const frames=[],stride=320,core=400,total=Math.ceil(samples.length/stride)
  for(let base=0;base<total;base+=core){
   tell('원본과 발음 대조 중 · '+(1+base/core)+' / '+Math.ceil(total/core))
   const left=Math.max(0,base-50),right=Math.min(total,base+core+50)
   const data=samples.slice(left*stride,right*stride)
   let mean=0,sum=0
   for(const x of data)mean+=x
   mean/=data.length
   for(const x of data)sum+=(x-mean)**2
   const scale=1/Math.sqrt(sum/data.length+1e-7)
   const input=new Float32Array((right-left)*stride+80)
   for(let i=0;i<data.length;i++)input[i]=(data[i]-mean)*scale
   const tensor=new Tensor('float32',input,[1,input.length])
   const {logits}=await model({input_values:tensor})
   tensor.dispose()
   const [,count,width]=logits.dims
   if(width!==Object.keys(vocab).length||count!==right-left)throw Error('Unexpected alignment dimensions')
   for(let t=base;t<Math.min(base+core,total);t++){
    const j=(t-left)*width,a=logits.data.subarray(j,j+width)
    let top=-Infinity,best=-1
    for(let k=0;k<width;k++)if(a[k]>top){top=a[k];best=k}
    if(!Number.isFinite(top))throw Error('Invalid alignment scores')
    // Keep the competitive labels, not a video-length tensor.
    const scores={}
    for(let k=0;k<width;k++)if(a[k]>top-9)scores[k]=Math.round((a[k]-top)*100)/100
    frames.push({best,scores})
   }
   logits.dispose()
  }
  postMessage({done:true,frames,vocab,blank,space})
 }catch(e){console.error(e);postMessage({error:'발음 정렬 모델 실행 실패'})}
}
