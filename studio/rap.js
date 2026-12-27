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
  if(buf.numberOfChannels>1){
   const right=envelope(buf.getChannelData(1))
   for(let i=0;i<n;i++)a[i]=Math.hypot(a[i],right[i])*.707107
  }
  const strength=a.map((v,i)=>{
   let past=0
   for(let j=2;j<=8;j++)past+=a[(i+n-j)%n]/7
   return v+1.6*Math.max(0,v-past)
  })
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
 // Local vowel nuclei, separated by at least 100 ms. Ignore weak ripples.
 function nuclei(x,w){
  const a=envelope(x,Math.round(w.start*sr),Math.min(x.length,Math.round(w.end*sr)))
  const smooth=a.map((_,i)=>a.slice(Math.max(0,i-3),i+4).reduce((s,v)=>s+v,0)/7)
  let top=.00001
  for(const v of smooth)top=Math.max(top,v)
  const candidates=[]
  for(let i=0;i<smooth.length;i++){
   const v=smooth[i]
   if(v<.32*top||v<(smooth[i-1]||0)||v<=(smooth[i+1]||0))continue
   const left=i<18?0:Math.min(...smooth.slice(i-18,i))
   const right=i+18>=smooth.length?0:Math.min(...smooth.slice(i+1,i+19))
   const prominence=v-Math.max(left,right)
   if(prominence>.10*top)candidates.push({t:(i+.5)*.005,p:(v+.4*prominence)/top})
  }
  const chosen=[]
  for(const n of candidates.sort((a,b)=>b.p-a.p)){
   if(chosen.every(c=>Math.abs(c.t-n.t)>.10))chosen.push(n)
  }
  if(!chosen.length)chosen.push({t:Math.min(.06,(w.end-w.start)/2),p:1})
  return chosen.sort((a,b)=>a.t-b.t)
 }
 // Use a monotone map of output time to source time. Bound local speed
 // changes and preserve both ends, including weak final consonants.
 function warp(notes,duration,rate,at,step,hitAt){
  const knots=[[0,0]],end=duration/rate
  for(const n of notes){
   const natural=n.t/rate
   const k=Math.round((at+natural)/step)
   const wanted=k*step+hitAt(k).delta-at
   const [t,x]=knots.at(-1)
   if(n.t-x<.055||duration-n.t<.055)continue
   const lo=Math.max(t+(n.t-x)/1.62,end-(duration-n.t)/.89,natural-.048)
   const hi=Math.min(t+(n.t-x)/.89,end-(duration-n.t)/1.62,natural+.048)
   if(hi>=lo)knots.push([Math.max(lo,Math.min(hi,wanted)),n.t])
  }
  knots.push([end,duration])
  return knots
 }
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
 function arrange(words,x,buf,bpm,room=1){
  const list=words.map((w,i)=>({...w,i})).filter(w=>!w.joined).sort((a,b)=>a.start-b.start)
  if(!list.length)throw Error('인식한 어절이 없어요. 언어나 분석 모드를 확인하세요.')
  if(list.length>6000)throw Error('6000어절을 넘었어요. 짧은 영상으로 나눠 주세요.')
  const hits=targets(buf,bpm),step=15/bpm
  const hitAt=k=>hits[k%hits.length]
  const profiles=[]
  // A held call, a short reply, then four-note runs with recurring
  // cadences. Durations are flexible, and no transcript entry is repeated.
  const pattern=[0,4,8,10,12,14,18,20,22,24,28,30,32,34]
  let beam=[{stop:0,k:-1,cost:0,rate:1}],slot=0
  for(const [i,w] of list.entries()){
   const prev=list[i-1],duration=w.end-w.start
   if(!(duration>0&&w.start>=0&&w.end<=x.length/sr+.001))throw Error('어절 구간을 먼저 보정해 주세요.')
   const notes=profiles[w.i]=nuclei(x,w)
   const peak=notes.reduce((a,b)=>b.p/(1+1.1*b.t)>a.p/(1+1.1*a.t)?b:a).t
   const gap=prev?w.start-prev.end:0
   const boundary=prev&&(gap>.26||/[.!?。！？]["'”’)]?$|(?:습니다|입니다|했어요|네요|까요|죠)$/.test(prev.text))
   if(boundary&&slot!==0&&![2,6,10].includes(slot)&&gap>.55)slot=0
   const hold=slot===0,lead=hold||[2,6,10].includes(slot)
   const tail=[1,5,9,13].includes(slot),pickup=[3,7,11].includes(slot)
   const rest=i>0&&(lead||boundary)
   const breath=hold?2.8:lead?1.85:boundary?1.35:slot===1 ? .65:.12
   const ideal=duration<.13?1:hold?1.13-.19*room:tail?1.15-.09*room:pickup?1.34:1.26
   const rates=duration<.13?[1]:[.92,1,1.06,1.12,1.18,1.24,1.30,1.36,1.42]
   const desired=i===0?0:room*breath
   const interval=slot===0?4:pattern[slot]-pattern[slot-1]
   const choices=new Map()
   // Beam search across neighbouring sixteenths and speed choices. Keep
   // distinct end times so a short pickup can resolve onto the next downbeat.
   for(const parent of beam)for(const rate of rates){
    const earliest=parent.stop+peak/rate
    const first=Math.max(parent.k+1,Math.floor(earliest/step))
    for(let k=first;k<=first+(rest?8:4);k++){
     const hit=hits[k%hits.length]
     const target=k*step+hit.delta
     const at=Math.max(parent.stop,target-peak/rate)
     const miss=at+peak/rate-target
     if(miss>.055)continue
     const stop=at+duration/rate
     const space=(at-parent.stop)/step
     const accent=k%4===0?1:k%2===0 ? .46:0
     const groove=lead?1.5*accent:pickup?(k%2?1:.15):tail?(k%4===2?1:.3):.45*accent
     // Reuse the spacing of the preceding four-word run when it fits.
     let stride=interval
     if(slot>=7&&!lead){
      const echo=parent.parent.parent.parent
      if(echo?.parent)stride=echo.k-echo.parent.k
     }
     const cadence=lead||!i?0:Math.min(3,Math.abs(k-parent.k-stride))
     let inner=0
     for(const n of notes){
      const pos=at+n.t/rate,j=Math.round(pos/step),h=hitAt(j)
      const drift=Math.abs(pos-j*step-h.delta)
      inner+=n.p*(Math.min(1.5,drift/.048)-1.05*h.weight)
     }
     const cost=parent.cost+Math.abs(space-desired)*(rest?1.05:1.5)
      +Math.max(0,desired*.68-space)*2.8+Math.pow(miss/.019,2)
      +16*(rate-ideal)**2+.36*Math.abs(rate-parent.rate)
      +.64*cadence+inner*.7-2.2*hit.weight-.95*groove
      -(lead&&k%8===0 ? .85:0)
     const key=k+':'+rate
     if(!choices.has(key)||choices.get(key).cost>cost)
      choices.set(key,{parent,k,cost,at,stop,rate,w:w.i,accent:hold?1.16:lead?1.11:tail?1.04:pickup ? .91:.98})
    }
   }
   slot=(slot+1)%pattern.length
   beam=[...choices.values()].sort((a,b)=>a.cost-b.cost).slice(0,20)
  }
  let node=beam.find(v=>v.stop<=1800)
  if(!node&&room>0)return arrange(words,x,buf,bpm,room===1 ? .38:0)
  if(!node||node.stop>1800)throw Error('배치 결과가 30분을 넘어요. 더 짧은 구간을 사용하세요.')
  const end=Math.min(1800,Math.ceil((node.stop+.12)/(2*step))*2*step)
  const clips=[]
  for(;node.parent;node=node.parent){
   const {w,at,rate,k}=node
   const knots=warp(profiles[w],words[w].end-words[w].start,rate,at,step,hitAt)
   clips.push({w,at,rate,knots,accent:node.accent})
  }
  return {clips:clips.reverse(),end}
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
