// Analyze 5 ms energy envelopes. Use a sustained early vowel peak instead of a
// single sample (often a click or plosive). All input audio is decoded at 48 kHz.
const Rap = (() => {
 const sr=48000
 function envelope(x,start=0,end=x.length){
  const a=[]
  for(let i=start;i<end;i+=240){
   let power=0
   for(let j=i;j<Math.min(i+240,end);j++)power+=x[j]*x[j]
   a.push(Math.sqrt(power/240))
  }
  return a.map((v,i)=>(2*v+(a[i-1]??v)+(a[i+1]??v))/4)
 }
 function targets(buf,bpm){
  const a=envelope(buf.getChannelData(0)),n=a.length,step=15/bpm
  const strength=a.map((v,i)=>v+.65*Math.max(0,v-a[(i+n-5)%n]))
  const max=Math.max(.001,...strength)
  return Array.from({length:Math.round(buf.duration/step)},(_,k)=>{
   let best=-Infinity,offset=0
   for(let d=-7;d<=7;d++){
    const j=(Math.round(k*step*200)+d+n)%n
    const score=strength[j]/max-.012*Math.abs(d)
    if(score>best){best=score;offset=d}
   }
   return {delta:offset*.005,weight:best}
  })
 }
 function anchor(x,w){
  const a=envelope(x,Math.round(w.start*sr),Math.min(x.length,Math.round(w.end*sr)))
  let best=-1,p=0
  a.forEach((v,i)=>{
   const score=v/(1+.009*i+.032*Math.max(0,i-42))
   if(score>best){p=i;best=score}
  })
  return Math.min(w.end-w.start,(p+.5)*.005)
 }
 function arrange(words,x,buf,bpm){
  const list=words.map((w,i)=>({...w,i})).filter(w=>!w.joined).sort((a,b)=>a.start-b.start)
  if(!list.length)throw Error('인식한 어절이 없어요. 언어나 분석 모드를 확인하세요.')
  if(list.length>600)throw Error('600어절을 넘었어요. 짧은 영상으로 나눠 주세요.')
  const hits=targets(buf,bpm),step=15/bpm
  let beam=[{stop:0,k:-1,cost:0,rate:1}],phrase=0,lastRest=-1
  for(const [i,w] of list.entries()){
   const prev=list[i-1],duration=w.end-w.start,peak=anchor(x,w)
   if(!(duration>0&&w.start>=0&&w.end<=x.length/sr+.001))throw Error('어절 구간을 먼저 보정해 주세요.')
   const gap=prev?w.start-prev.end:0
   const boundary=prev&&(gap>.26||/[.!?。！？]["'”’)]?$|(?:습니다|입니다|했어요|네요|까요|죠)$/.test(prev.text))
   if(boundary)phrase++
   const rest=i>0&&((boundary&&(phrase-lastRest>=2||gap>.65))||gap>.9)
   if(rest)lastRest=phrase
   const pickup=!rest&&[2,5,7].includes(i%8)
   const ideal=duration<.13?1:rest?1.06:pickup?1.19:1.13
   const rates=duration<.13?[1]:[1,1.06,1.13,1.21,1.30]
   const choices=new Map()
   // Beam search across neighbouring sixteenths and speed choices. Keep
   // distinct end times so a short pickup can resolve onto the next downbeat.
   for(const parent of beam)for(const rate of rates){
    const earliest=parent.stop+peak/rate
    const first=Math.max(parent.k+1,Math.floor(earliest/step))
    for(let k=first;k<=first+(rest?6:3);k++){
     const hit=hits[k%hits.length]
     const target=k*step+hit.delta
     const at=Math.max(parent.stop,target-peak/rate)
     const miss=at+peak/rate-target
     if(miss>.055)continue
     const stop=at+duration/rate
     const space=(at-parent.stop)/step
     const desired=rest?(gap>.65?3:2):boundary ? .42 : .055
     const accent=k%4===0?1:k%2===0?.48:0
     const groove=pickup?(k%2?1:0):accent
     const cost=parent.cost+Math.abs(space-desired)*(rest ? .63 : 1.28)
      +Math.pow(miss/.023,2)+11*(rate-ideal)**2+.75*Math.abs(rate-parent.rate)
      -.92*hit.weight-.84*groove-(rest&&k%8===0 ? .58 : 0)
     const key=k+':'+rate
     if(!choices.has(key)||choices.get(key).cost>cost)
      choices.set(key,{parent,k,cost,at,stop,rate,w:w.i})
    }
   }
   beam=[...choices.values()].sort((a,b)=>a.cost-b.cost).slice(0,20)
  }
  let node=beam[0]
  if(!node||node.stop>300)throw Error('배치 결과가 5분을 넘어요. 더 짧은 구간을 사용하세요.')
  const end=Math.min(300,Math.ceil((node.stop+.12)/(2*step))*2*step)
  const clips=[]
  for(;node.parent;node=node.parent)clips.push({w:node.w,at:node.at,rate:node.rate})
  return {clips:clips.reverse(),end}
 }
 // Pitch-preserving waveform similarity overlap-add. Match the previous
 // grain's tail, constrain drift, and keep the original attack and release.
 function stretch(x,rate){
  if(rate===1)return x.slice()
  const n=Math.round(x.length/rate),out=new Float32Array(n)
  const hop=960,overlap=576
  out.set(x.subarray(0,Math.min(n,hop+overlap)))
  for(let i=hop;i<n-overlap;i+=hop){
   const last=n-i<=2*hop+overlap
   const len=last?n-i:hop+overlap
   let pos=last?x.length-len:Math.round(i*rate),best=-Infinity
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
 return {arrange,stretch}
})()
