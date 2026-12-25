// node tests/rap.cjs
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const Rap=vm.runInNewContext(fs.readFileSync(__dirname+'/../studio/rap.js','utf8')+'\nRap')
const sr=48000
const voice=new Float32Array(16*sr)
const words=Array.from({length:32},(_,i)=>{
 const start=i*.5,end=start+.39
 voice.fill(.6,start*sr+3600,start*sr+4320)
 return {start,end,text:i%4===3?'끝.':'말'}
})
words.push({...words[0],joined:true})
for(const bpm of [90,100,120]){
 const step=15/bpm,beat=new Float32Array(Math.round(16*step*sr))
 for(let k=0;k<16;k++){
  const pos=Math.round(k*step*sr)+720
  beat.fill(k%4?.55:1,pos,pos+720)
 }
 const buf={duration:beat.length/sr,getChannelData:()=>beat}
 const {clips,end}=Rap.arrange(words,voice,buf,bpm)
 assert.equal(clips.length,32)
 let stop=0,rests=0,tight=0,off=0,aligned=0
 for(const [i,c] of clips.entries()){
  assert.equal(c.w,i)
  assert(c.at>=stop-1e-6)
  const gap=c.at-stop
  if(gap>.2)rests++
  if(gap<.04)tight++
  const peak=c.at+.0825/c.rate,k=Math.round(peak/step)
  if(k%2)off++
  if(Math.abs(peak-k*step-.0225)<.03)aligned++
  stop=c.at+.39/c.rate
 }
 assert(stop<=end&&rests>0&&tight>0&&off>0&&aligned>=28)
 console.log({bpm,rests,tight,off,aligned})
}
// A 200 Hz calibration tone should retain pitch through time compression.
const tone=Float32Array.from({length:sr},(_,i)=>Math.sin(i*2*Math.PI*200/sr))
for(const rate of [1,1.06,1.13,1.21,1.30]){
 const out=Rap.stretch(tone,rate)
 assert.equal(out.length,Math.round(sr/rate))
 assert(out.every(Number.isFinite))
 const crossings=out.reduce((n,y,i)=>n+(y>0&&out[i-1]<=0),0)
 assert(Math.abs(crossings*sr/out.length-200)<4)
}
