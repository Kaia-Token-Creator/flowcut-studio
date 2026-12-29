// A .flowcut file is an 8-byte magic, uint32 LE JSON length, UTF-8 manifest,
// then the original media bytes. Blob slices avoid base64 and video-sized strings.
const ProjectFile=(()=>{
 const magic='FLOWCUT1',maxJSON=32*1024*1024
 const requireValid=ok=>{if(!ok)throw Error('손상되었거나 지원하지 않는 편집 파일입니다. 현재 작업은 유지됩니다.')}
 const range=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
 const str=(x,max=4096)=>typeof x==='string'&&x.length<=max
 function validate(state,defaults,tempos,duration=1800.1){
  const {words,clips,style,end,manual,bpm,selected}=state
  requireValid(tempos.includes(bpm)&&range(end,.04,1800)&&typeof manual==='boolean')
  requireValid(Array.isArray(words)&&words.length<=50000&&Array.isArray(clips)&&clips.length<=6000)
  function checkStyle(s){
   requireValid(s&&Object.keys(s).length===Object.keys(defaults).length)
   for(const [key,v] of Object.entries(defaults)){
    const value=s[key]
    requireValid(Object.hasOwn(s,key)&&typeof value===typeof v)
    if(typeof v==='number')requireValid(range(value,-500,500))
    if(typeof v==='string')requireValid(str(value,200)&&(key==='font'||/^#[a-f0-9]{6}$/i.test(value)))
   }
  }
  checkStyle(style)
  for(const w of words)requireValid(str(w.text)&&range(w.start,0,duration)&&range(w.end,w.start,duration+.001)&&w.end>w.start)
  const ids=new Set()
  for(const c of clips){
   requireValid(Number.isSafeInteger(c.id)&&c.id>0&&c.id<1e12&&!ids.has(c.id)&&Number.isInteger(c.w)&&words[c.w])
   ids.add(c.id)
   const original=words[c.w],rate=c.rate??1
   requireValid(range(c.trim??0,0,original.end-original.start))
   const w={start:original.start+(c.trim??0),end:original.end}
   requireValid(w.end>w.start)
   requireValid(range(rate,.5,4501)&&range(c.at,0,1800)&&(w.end-w.start)/rate+c.at<=1800.0001)
   requireValid((c.text==null||str(c.text))&&(c.accent==null||range(c.accent,.1,3)))
   checkStyle(c.style)
   if(c.knots!=null){
    requireValid(Array.isArray(c.knots)&&c.knots.length>=2&&c.knots.length<=6000)
    let a=-1,b=-1
    for(const pair of c.knots){
     requireValid(Array.isArray(pair)&&pair.length===2&&range(pair[0],0,301)&&range(pair[1],0,301)&&pair[0]>a&&pair[1]>b)
     ;[a,b]=pair
    }
    requireValid(Math.abs(b-(w.end-w.start))<.001&&Math.abs(a-b/rate)<.001)
   }
  }
  requireValid(selected===null||ids.has(selected))
  const group=state.groupIds??[]
  requireValid(Array.isArray(group)&&group.length<=clips.length&&new Set(group).size===group.length&&group.every(id=>ids.has(id))&&(!group.length||group.includes(selected)))
 }
 function pack(state,view,video,beat,fonts){
  const assets=[video,beat,...fonts.map(f=>f.file)]
  const meta={state,view,fonts:fonts.map(f=>f.id),assets:assets.map(f=>({size:f.size,name:f.name||'beat.mp3',type:f.type,lastModified:f.lastModified}))}
  const data=new TextEncoder().encode(JSON.stringify(meta))
  requireValid(data.length<=maxJSON)
  const size=new Uint8Array(4)
  new DataView(size.buffer).setUint32(0,data.length,true)
  return new Blob([magic,size,data,...assets],{type:'application/octet-stream'})
 }
 async function unpack(blob,defaults,tempos){
  const header=await blob.slice(0,12).arrayBuffer()
  requireValid(header.byteLength===12&&new TextDecoder().decode(header.slice(0,8))===magic)
  const n=new DataView(header).getUint32(8,true)
  requireValid(n>0&&n<=maxJSON&&12+n<blob.size)
  const {state,view,fonts,assets}=JSON.parse(await blob.slice(12,12+n).text())
  validate(state,defaults,tempos)
  requireValid(Array.isArray(fonts)&&fonts.length<=128&&assets.length===fonts.length+2)
  requireValid(range(view.at,0,state.end+.001)&&range(view.zoom,36,480)&&range(view.volume,0,100)&&range(view.left,0,1e7))
  requireValid(['ko','en'].includes(view.lang)&&['small','base','tiny','manual'].includes(view.model)&&['eco','full'].includes(view.quality))
  requireValid(['abc','time','review'].includes(view.sort)&&str(view.search)&&str(view.snap)&&range(view.top,0,1e8))
  let offset=12+n
  const files=assets.map(({size,name,type,lastModified},i)=>{
   requireValid(Number.isSafeInteger(size)&&size>0&&offset+size<=blob.size&&str(name,1024)&&str(type,256))
   if(i)requireValid(size<=(i===1?16:64)*1024*1024)
   const part=blob.slice(offset,offset+size)
   offset+=size
   return new File([part],name,{type,lastModified:lastModified??0})
  })
  requireValid(offset===blob.size&&new Set(fonts).size===fonts.length&&fonts.every(id=>str(id,50)&&/^FlowcutLocal\d+$/.test(id)))
  return {state,view,video:files[0],beat:files[1],fonts:fonts.map((id,i)=>({id,file:files[i+2]}))}
 }
 return {pack,unpack,validate}
})()
