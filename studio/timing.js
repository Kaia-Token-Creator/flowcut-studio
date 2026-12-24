// Refine ASR hints against the original mono audio, in 5 ms frames.
function speechTiming(pcm,rate){
 const hop=Math.round(rate/200), n=Math.ceil(pcm.length/hop), rms=new Float32Array(n)
 for(let i=0;i<n;i++){
  let sum=0
  for(let j=i*hop;j<Math.min(pcm.length,(i+1)*hop);j++)sum+=pcm[j]*pcm[j]
  rms[i]=Math.sqrt(sum/hop)
 }
 return function refine(w,next){
  const a=Math.round(w.start*200), b=Math.min(n,Math.round(w.end*200))
  if(b-a<12)return w
  const levels=rms.slice(Math.max(0,a-50),b+65).sort()
  const peak=levels[Math.floor(levels.length*.95)]
  if(peak<.001)return w
  const low=Math.max(.0003,peak*.05,Math.min(peak*.17,levels[Math.floor(levels.length*.1)]*2))
  const high=Math.max(peak*.12,low*1.45)
  const attack=i=>rms[i]>high&&rms[i+1]>high&&(rms[i+2]>high||rms[i+3]>high)
  let first=a
  while(first<b-3&&!attack(first))first++
  if(first>=b-3)return w
  // Keep quiet consonants and recover an onset just before a late label.
  let start=first
  const left=Math.max(0,a-22)
  while(start>left&&rms[start-1]>low)start--
  if(start===left&&left>0)start=a
  else start=Math.max(0,start-1)
  if(a-start<3&&start<a)start=a
  const terminal=/(니다|세요|어요|아요|해요|죠|[.!?。])[^가-힣a-z]*$/i.test(w.text)
  const boundary=next?Math.max(b,Math.round(next.start*200)):n
  // Some ASR outputs attach the final syllable and a long pause to
  // the next word. Only cross that label if another onset follows the gap.
  const cap=Math.min(n,b+(terminal?110:56),terminal&&next?Math.round(next.end*200)-10:boundary)
  let last=b
  while(last>first&&rms[last-1]<low)last--
  let end=b
  if(b-last>=20)end=last+5
  else{
   // Extend only to a verified release. Short closures before a final
   // syllable are not word breaks. Avoid borrowing a continuous next word.
   let voiced=last,quiet=0
   for(let i=last;i<Math.min(n,cap+22);i++){
    if(rms[i]>=low){if(i>=cap)break;voiced=i+1;quiet=0}
    else if(++quiet>=(terminal?22:16)){
     end=Math.min(cap,voiced+5);break
    }
   }
  }
  if(end>boundary){
   let resume=end+24
   const limit=Math.min(n,Math.round(next.end*200))
   while(resume<limit&&!attack(resume))resume++
   if(resume>=limit||rms.subarray(end,end+24).some(x=>x>low))end=boundary
  }
  if(end-start<10)return w
  return {...w,start:start/200,end:Math.min(pcm.length/rate,end/200)}
 }
}
