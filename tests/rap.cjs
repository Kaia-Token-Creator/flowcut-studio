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
 assert(stop<=end&&rests>=5&&tight>=4&&off>0&&aligned>=28)
 console.log({bpm,rests,tight,off,aligned})
}
// A 200 Hz calibration tone should retain pitch through time compression.
const tone=Float32Array.from({length:sr},(_,i)=>Math.sin(i*2*Math.PI*200/sr))
for(const rate of [.5,.75,1,1.06,1.13,1.21,1.30,2,3]){
 const out=Rap.stretch(tone,rate)
 assert.equal(out.length,Math.round(sr/rate))
 assert(out.every(Number.isFinite))
 const crossings=out.reduce((n,y,i)=>n+(y>0&&out[i-1]<=0),0)
 assert(Math.abs(crossings*sr/out.length-200)<4)
}
// Multiple vowels must keep time order and both endpoints through a warp.
const vowels=new Float32Array(sr)
for(const t of [.11,.315,.54,.87])vowels.fill(.65,t*sr,(t+.045)*sr)
const beat=new Float32Array(2*sr)
for(let i=0;i<16;i++)beat.fill(i%4?.6:1,i*6000,i*6000+900)
const plan=Rap.arrange([{start:0,end:1,text:'테스트용'}],vowels,{duration:2,getChannelData:()=>beat},120)
const {knots,rate,accent}=plan.clips[0]
assert(knots.length>=5)
assert.equal(Rap.sourceTime(knots,0,rate),0)
assert.equal(Rap.sourceTime(knots,1/rate,rate),1)
for(let i=1;i<knots.length;i++){
 const [a,b]=knots[i-1],[c,d]=knots[i]
 const localRate=(d-b)/(c-a)
 assert(localRate>=.889&&localRate<=1.621)
}
const rendered=Rap.level(Rap.stretch(vowels,rate,knots),accent)
assert(rendered.every(Number.isFinite)&&rendered.some(x=>x>.05))
assert.equal(rendered.length,Math.round(sr/rate))
