// Speech is sampled at 48 kHz.
const Rap = (() => {
 const sr=48000
 function sourceTime(knots,t,rate){
  if(!knots)return t*rate
  let i=1
  while(i<knots.length-1&&knots[i][0]<t)i++
  const [a,b]=knots[i-1],[c,d]=knots[i]
  return b+(t-a)*(d-b)/(c-a)
 }
 function level(y,accent){
  let power=0
  for(const v of y)power+=v*v
  const rms=Math.sqrt(power/y.length)
  const gain=Math.max(.38,Math.min(2.2,(.100/Math.max(.001,rms))**.82))*accent
  for(let i=0;i<y.length;i++)y[i]=.78*Math.tanh(y[i]*gain/.78)
  return y
 }
 // Detect a sustained attack in 2 ms frames, then refine to a sample.
 function leadingSilence(x,w){
  const a=Math.round(w.start*sr),b=Math.min(x.length,Math.round(w.end*sr))
  const rms=[]
  let peak=0
  for(let i=a;i<b;i+=96){
   let sum=0
   for(let j=i;j<Math.min(i+96,b);j++)sum+=x[j]*x[j]
   const v=Math.sqrt(sum/96)
   peak=Math.max(peak,v);rms.push(v)
  }
  const gate=Math.max(.00025,peak*.024)
  const first=rms.findIndex((v,i)=>v>=gate&&(rms[i+1]>=gate||rms[i+2]>=gate))
  if(first<0)return 0
  let p=a+first*96
  while(p<b&&Math.abs(x[p])<gate*.5)p++
  if(p>=b||b-p<96)return 0
  return Math.max(0,p/sr-w.start)
 }
 function arrange(words,x,buf,bpm){
  const list=words.map((w,i)=>({...w,i})).filter(w=>!w.joined).sort((a,b)=>a.start-b.start)
  if(!list.length)throw Error('인식한 어절이 없어요. 언어나 분석 모드를 확인하세요.')
  if(list.length>6000)throw Error('6000어절을 넘었어요. 짧은 영상으로 나눠 주세요.')
  const beat=60/bpm
  if(!(beat>0&&Number.isFinite(beat)))throw Error('반주 BPM을 확인하세요.')
  const end=list.length*2*beat
  if(end>1800.000001)throw Error('1·3박 배치가 30분을 넘어요. 더 빠른 반주나 짧은 영상을 선택하세요.')
  const clips=list.map((w,i)=>{
   if(!(w.end>w.start&&w.start>=0&&w.end<=x.length/sr+.001))throw Error('어절 구간을 먼저 보정해 주세요.')
   const trim=leadingSilence(x,w)
   const duration=w.end-w.start-trim
   return {w:w.i,at:2*i*beat,trim,rate:duration>beat+1e-9?duration/beat:1,accent:1}
  })
  return {clips,end:Math.min(1800,end)}
 }
 // Pitch-preserving waveform similarity overlap-add. Match the previous
 // grain's tail, constrain drift, and keep the original attack and release.
 function stretch(x,rate,knots){
  if(rate===1&&!knots)return x.slice()
  const n=Math.round(x.length/rate),out=new Float32Array(n)
  // Both the attack and final grain must fit even on short slowed clips.
  const shortest=Math.min(x.length,n)
  if(shortest<96){
   for(let i=0;i<n;i++)out[i]=x[Math.round(i*(x.length-1)/Math.max(1,n-1))]
   return out
  }
  const hop=Math.min(768,Math.floor(shortest/4)),overlap=Math.round(hop*528/768)
  out.set(x.subarray(0,Math.min(n,hop+overlap)))
  for(let i=hop;i<n-overlap;i+=hop){
   const last=n-i<=2*hop+overlap
   const len=last?n-i:hop+overlap
   let pos=last?x.length-len:Math.min(x.length-len,Math.round(sr*sourceTime(knots,i/sr,rate))),best=-Infinity
   if(!last){
    const center=pos
    for(let j=Math.max(0,center-288);j<=Math.min(x.length-len,center+288);j+=3){
     let dot=0,power=1e-9
     for(let k=0;k<overlap;k+=6){
      dot+=out[i+k]*x[j+k];power+=x[j+k]**2
     }
     const score=dot/Math.sqrt(power)
     if(score>best){best=score;pos=j}
    }
   }
   for(let k=0;k<len;k++){
    const t=Math.min(1,k/overlap)
    out[i+k]+=(x[pos+k]-out[i+k])*t
   }
   if(last)break
  }
  return out
 }
 return {arrange,stretch,sourceTime,level}
})()
