'use strict'
// Decode the acoustic peaks once, keeping CTC blanks between repeated labels.
// A monotonic edit path can skip recognition errors on either side.
function alignTranscript(words,{frames,blank,space,vocab}){
 // Bound the alignment matrix for long recordings. Keep context at each edge.
 if(frames.length>3000){
  const hints=[],separators=[]
  frames.forEach((f,i)=>{if(f.best===space)separators.push(i*4+2)})
  for(let i=0;i<words.length;){
   let j=i+1
   while(j<words.length&&j-i<100&&words[j].start<words[i].start+45)j++
   const start=Math.max(0,Math.floor(words[i].start*50)-75)
   const stop=Math.min(start+3000,Math.ceil(words[j-1].end*50)+75)
   const group=words.slice(i,j).map(w=>({...w,start:w.start-start/50,end:w.end-start/50}))
   const part=alignTranscript(group,{frames:frames.slice(start,stop),blank,space,vocab})
   for(const h of part.hints){
    if(h.a!=null){h.a+=start*4;h.b+=start*4}
    hints.push(h)
   }
   i=j
  }
  return {hints,separators}
 }
 const peaks=[],separators=[],letters=[],groups=words.map(()=>[])
 let prev=-1
 for(let t=0;t<frames.length;t++){
  const f=frames[t]
  if(f.best===space)separators.push(t*4+2)
  if(f.best!==blank&&f.best!==space){
   if(f.best===prev)peaks.at(-1).last=t
   else peaks.push({id:f.best,t,last:t,scores:f.scores})
  }
  prev=f.best
 }
 words.forEach((w,i)=>{
  const chars=Array.from(w.text.normalize('NFC').toUpperCase().replace(/’/g,"'")).filter(x=>/[가-힣A-Z0-9']/.test(x))
  chars.forEach((x,k)=>{
   const l={id:vocab[x],w,i,k,hit:null}
   letters.push(l);groups[i].push(l)
  })
 })
 const width=peaks.length+1
 if(width*(letters.length+1)>4e7)throw Error('Alignment too large')
 const trace=new Uint8Array(width*(letters.length+1))
 let row=new Float32Array(width),next=row.slice()
 for(let i=1;i<=letters.length;i++){
  const {id,w}=letters[i-1]
  for(let j=1;j<width;j++){
   const p=peaks[j-1],t=p.t/50
   const outside=Math.max(0,w.start-t,t-w.end)
   const exact=id===p.id,score=p.scores[id]
   const gain=(exact?5:score!=null?3+.32*score:.52)-outside*(exact?3.8:5)
   let value=row[j],dir=1
   if(next[j-1]>value){value=next[j-1];dir=2}
   if(outside<1.25&&row[j-1]+gain>value){value=row[j-1]+gain;dir=3}
   next[j]=value;trace[i*width+j]=dir
  }
  const tmp=row;row=next;next=tmp
 }
 let i=letters.length,j=peaks.length
 while(i&&j){
  const d=trace[i*width+j]
  if(d===3){
   const l=letters[i-1],p=peaks[j-1]
   l.hit={a:p.t*4+2,b:p.last*4+2,match:l.id===p.id||p.scores[l.id]>=-3}
  }
  if(d!==2)i--
  if(d!==1)j--
 }
 const hints=groups.map(g=>{
  const hits=g.filter(l=>l.hit),matches=hits.filter(l=>l.hit.match)
  if(!hits.length)return {review:true}
  const first=hits[0],last=hits.at(-1)
  return {a:first.hit.a,b:last.hit.b,first:first.k===0,last:last.k===g.length-1,
   startMatch:!!g[0].hit?.match,endMatch:!!g.at(-1).hit?.match,support:matches.length,
   review:matches.length<g.length*.6||!g[0].hit?.match||!g.at(-1).hit?.match}
 })
 return {hints,separators}
}

// The model marks a sound within a word, not the exact cut. Locate the
// surrounding attacks, decays and inter-word valleys in the original signal.
function speechTiming(pcm,rate){
 const hop=Math.round(rate/200),n=Math.ceil(pcm.length/hop),power=new Float32Array(n)
 for(let i=0;i<n;i++){
  let sum=0
  for(let j=i*hop;j<Math.min(pcm.length,(i+1)*hop);j++){
   const x=pcm[j],delta=x-(pcm[j-1]||0)
   sum+=x*x+2*delta*delta
  }
  power[i]=Math.sqrt(sum/hop)
 }
 function region(w,h={}){
  const a=Math.max(0,Math.round(w.start*200)),b=Math.min(n,Math.round(w.end*200))
  const left=h.first?h.a:Math.min(h.a??a,a),right=h.last?h.b:Math.max(h.b??b,b)
  const levels=power.slice(Math.max(0,left-62),right+76).sort()
  const peak=levels[Math.floor(levels.length*.93)]||0
  const noise=levels[Math.floor(levels.length*.08)]||0
  const low=Math.max(.00002,peak*.055,Math.min(peak*.36,noise*1.85))
  const high=Math.max(peak*.115,low*1.35)
  const strong=i=>power[i]>high&&power[i+1]>high&&power[i+2]>low
  let start=left,end=right
  if(!h.first){
   while(start<right-2&&!strong(start))start++
   if(start>=right-2)start=left
  }
  // Find a nearby closure without crossing a previous voiced region.
  let s=start
  while(s>Math.max(0,start-39)&&!(power[s-1]<low&&power[s-2]<low))s--
  if(start-s<39)start=s
  else if(h.first)start=Math.max(0,start-11)
  const limit=Math.min(n,h.first?left+19:right-2)
  while(start<limit&&!strong(start))start++
  if(start===limit&&h.first&&!strong(start))start=Math.max(0,left-9)
  while(start>0&&start>left-42&&power[start-1]>low)start--
  start=Math.max(0,start-1)
  if(!h.last){
   while(end>start+5&&power[end-1]<low)end--
   if(end<=start+5)end=right
  }
  let quiet=0,release=-1
  for(let t=end;t<Math.min(n,end+120);t++){
   if(power[t]<low)quiet++
   else quiet=0
   if(quiet>=16){release=t+1-quiet;break}
  }
  if(release>=0)end=release+4
  else if(h.last)end=Math.min(n,right+33)
  end=Math.min(n,Math.max(end,(h.b??0)+5,start+4))
  if(h.a!=null)start=Math.min(start,h.a)
  // Do not discard weak consonants immediately beside noisy vowels.
  if(h.first&&start>=left-1)start=Math.max(0,left-7)
  return {start,end,review:h.review||peak<.0001||noise>peak*.48||end-start<8}
 }
 function cut(words,acoustic){
  const {hints,separators}=acoustic?alignTranscript(words,acoustic):{hints:[],separators:[]}
  const ranges=words.map((w,i)=>region(w,hints[i]))
  for(let i=1;i<ranges.length;i++){
   const p=ranges[i-1],q=ranges[i],l=hints[i-1],r=hints[i]
   // A guessed word in the preceding release must not steal a verified
   // final sound. Keep an ungrounded recognition as a review candidate.
   if(l?.endMatch&&!r?.support&&q.start<p.end){
    const after=separators.find(t=>t>l.b&&t<l.b+75)
    const release=Math.min(p.end,after!=null?after+5:l.b+72)
    if(q.end<=release+8){q.unplaced=true;continue}
    p.end=release;q.start=release
    continue
   }
   if(!l?.support&&r?.startMatch&&p.end>q.start){
    if(p.start>=q.start-8)p.unplaced=true
    else p.end=q.start
    continue
   }
   const lo=Math.max(p.start+2,(l?.b??p.start)+1),hi=Math.min(q.end-2,(r?.a??q.end)-1)
   if(hi<=lo){p.review=q.review=true;continue}
   const shared=l?.last&&r?.first
   let target=shared?Math.round((lo+hi)/2):Math.round((words[i-1].end+words[i].start)*100)
   const boundary=separators.find(t=>t>lo&&t<hi&&t-lo<65)
   if(boundary!=null&&(shared||l?.endMatch))target=boundary
   // Reserve the release after the final acoustic peak, even when the
   // next word's ASR timestamp starts on that peak.
   const tail=l?.endMatch?(/[가-힣]/.test(words[i-1].text)?12:4):0
   const floor=Math.min(hi,lo+Math.min(tail,Math.floor((hi-lo)*.57)))
   target=Math.min(hi,Math.max(lo,target))
   if(p.end<=q.start&&(!shared||q.start-p.end>=12))continue
   let split=target,cost=Infinity
   for(let k=Math.max(floor,target-13);k<=Math.min(hi,target+13);k++){
    const c=Math.log(.00001+power[k]+power[k-1]+power[k+1])+.07*Math.abs(k-target)
    if(c<cost){cost=c;split=k}
   }
   if(shared&&Math.abs(q.start-p.end)<16){
    p.end=split;q.start=split
   }else{
    p.end=Math.min(p.end,split);q.start=Math.max(q.start,split)
   }
  }
  const out=[]
  let cursor=0
  for(let i=0;i<words.length;i++){
   const r=ranges[i],start=Math.max(cursor,r.start/200),end=Math.min(pcm.length/rate,r.end/200)
   if(r.unplaced||end-start<.025){
    // Never silently drop a transcript entry. Unverified intervals are
    // kept separate so they can't move the following trusted cut.
    const w=words[i]
    out.push({...w,review:true,unplaced:true})
    continue
   }
   cursor=end
   out.push({...words[i],start,end,review:!!r.review})
  }
  return out
 }
 return cut
}
