import '../detail.js'
import j from 'jsfeat'
import {Input,BlobSource,ALL_FORMATS,CanvasSource,CanvasSink,Conversion,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,QUALITY_HIGH} from 'mediabunny'

// Similarity fit in centred proxy pixels. Reject independently moving features.
function fit(points){
 let best=[],seed=97
 const pick=()=>points[(seed=seed*16807%2147483647)%points.length]
 for(let i=0;i<100&&points.length>=5;i++){
  let [x,y,u,v]=pick(),[X,Y,U,V]=pick()
  X-=x;Y-=y;U-=u;V-=v
  let d=X*X+Y*Y
  if(d<400)continue
  let a=(X*U+Y*V)/d,b=(X*V-Y*U)/d
  let good=points.filter(([r,s,t,w])=>((r-x)*a-(s-y)*b-t+u)**2+((r-x)*b+(s-y)*a-w+v)**2<2.25)
  if(good.length>best.length)best=good
 }
 let n=best.length
 if(n<5||n<points.length*.32)return null
 let [x,y,u,v]=[0,1,2,3].map(k=>best.reduce((s,p)=>s+p[k],0)/n)
 let a=0,b=0,d=0
 for(let [X,Y,U,V] of best){
  X-=x;Y-=y;U-=u;V-=v
  a+=X*U+Y*V;b+=X*V-Y*U;d+=X*X+Y*Y
 }
 if(d<100*n)return null
 a/=d;b/=d
 if(Math.abs(Math.hypot(a,b)-1)>.15||Math.abs(b)>.22)return null
 return [a,b,u-a*x+b*y,v-b*x-a*y]
}
async function analyse(input,track,W,H){
 const ratio=Math.min(1,544/Math.max(W,H)),w=Math.round(W*ratio),h=Math.round(H*ratio)
 const sink=new CanvasSink(track,{width:w,height:h,fit:'fill',poolSize:2})
 const pyr=()=>{let p=new j.pyramid_t(3);p.allocate(w,h,j.U8_t|j.C1_t);return p}
 let prev=pyr(),next=pyr(),path=[],lost=0,x=0,y=0,r=0,z=0
 const corners=Array.from({length:w*h},()=>new j.keypoint_t())
 const src=new Float32Array(480),dst=new Float32Array(480),ok=new Uint8Array(240)
 const duration=await input.computeDuration()
 j.fast_corners.set_threshold(13)
 for await(let {canvas,timestamp} of sink.canvases(start,end)){
  let data=canvas.getContext('2d').getImageData(0,0,w,h).data
  j.imgproc.grayscale(data,w,h,next.data[0])
  next.build(next.data[0],true)
  if(path.length){
   let count=j.fast_corners.detect(prev.data[0],corners,10)
   let cells=new Map()
   for(let i=0;i<count;i++){
    let p=corners[i],key=(p.x>>4)+64*(p.y>>4)
    if(!cells.has(key)||cells.get(key).score<p.score)cells.set(key,p)
   }
   let n=0
   for(let p of [...cells.values()].sort((a,b)=>b.score-a.score).slice(0,240)){
    src[2*n]=p.x;src[2*n+1]=p.y;n++
   }
   if(n)j.optical_flow_lk.track(prev,next,src,dst,n,15,20,ok,.01,.0001)
   let points=[]
   for(let i=0;i<n;i++)if(ok[i])points.push([src[2*i]-w/2,src[2*i+1]-h/2,dst[2*i]-w/2,dst[2*i+1]-h/2])
   const step=fit(points)
   if(step){
    let [a,b,u,v]=step
    ;[x,y]=[a*x-b*y+u,b*x+a*y+v]
    r+=Math.atan2(b,a);z+=Math.log(Math.hypot(a,b))
   }else lost++
  }
  path.push([timestamp,x/ratio,y/ratio,r,z])
  ;[prev,next]=[next,prev]
  if(path.length%5===1)postMessage({progress:(timestamp-start)/(end-start)})
 }
 if(path.length<2||lost===path.length-1)throw Error('Suivi impossible. Essaie un plan plus texturé.')
 postMessage({path,lost,W,H})
}
async function render(input,track,W,H,frames){
 const canvas=new OffscreenCanvas(W,H),ctx=canvas.getContext('2d')
 if(scale===2&&W*H*4>4096*2160)throw Error('Export ×2 limité à la 4K. Choisis ×1.')
 const large=scale===2?new OffscreenCanvas(W*2,H*2):null
 const up=large?.getContext('2d')
 if(up)up.imageSmoothingQuality='high'
 const audio=await input.getPrimaryAudioTrack()
 let i=0
 function process(sample){
  while(i+1<frames.length&&sample.timestamp+start>(frames[i][0]+frames[i+1][0])/2)i++
  const [,a,b,x,y]=frames[i]
  ctx.resetTransform();ctx.fillStyle='black';ctx.fillRect(0,0,W,H)
  ctx.setTransform(a,b,-b,a,W/2+x,H/2+y)
  sample.draw(ctx,-W/2,-H/2,W,H)
  globalThis.enhance(ctx,W,H,1,frames[i][5],motion,sharp)
  if(up){up.drawImage(canvas,0,0,W*2,H*2);return large}
  return canvas
 }
 for(let ext of ['mp4','webm']){
  let target=new BufferTarget()
  let output=new Output({target,format:ext==='mp4'?new Mp4OutputFormat():new WebMOutputFormat()})
  if(compat){
   const codec=ext==='mp4'?'avc':'vp9'
   const source=new CanvasSource(large||canvas,{codec,bitrate:QUALITY_HIGH})
   output.addVideoTrack(source)
   const sound=audio?await Conversion.init({input,output,composable:true,tracks:'primary',trim:{start,end},video:{discard:true}}):null
   if(sound&&(!sound.isValid||!sound.utilizedTracks.includes(audio)))continue
   await output.start()
   async function write(){
    for(let j=0;j<frames.length;j++){
     const t=j===0?start:frames[j][0],next=Math.min(end,frames[j+1]?.[0]??end)
     if(next<=t)continue
     const bitmap=await new Promise(resolve=>{
      deliver=resolve
      postMessage({seek:(t+next)/2,progress:j/frames.length})
     })
     try{
      i=j
      process({timestamp:t-start,draw:(g,...args)=>g.drawImage(bitmap,...args)})
     }finally{bitmap.close()}
     await source.add(t-start,next-t)
     postMessage({progress:(j+1)/frames.length})
    }
    source.close()
   }
   await Promise.all([write().catch(e=>{throw Error('Image · '+e.message)}),sound?.execute().catch(e=>{throw Error('Audio · '+e.message)})])
   await output.finalize()
   postMessage({buffer:target.buffer,ext},[target.buffer]);return
  }
  const c=await Conversion.init({input,output,tracks:'primary',trim:{start,end},video:{process,processedWidth:W*scale,processedHeight:H*scale,allowTransformationMetadata:false,codec:ext==='mp4'?'avc':'vp9',bitrate:QUALITY_HIGH}})
  if(!c.isValid||!c.utilizedTracks.includes(track)||audio&&!c.utilizedTracks.includes(audio))continue
  c.onProgress=progress=>postMessage({progress})
  await c.execute()
  postMessage({buffer:target.buffer,ext},[target.buffer]);return
 }
 throw Error('Encodage vidéo ou audio indisponible dans ce navigateur.')
}
let start,end,scale,motion,sharp,compat,deliver
onmessage=async({data})=>{
 if(data.bitmap){deliver(data.bitmap);return}
 compat=data.compat
 const {file,frames}=data;start=data.start;end=data.end;({scale,motion,sharp}=data)
 try{
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  const t=await input.getPrimaryVideoTrack()
  if(!t||(!data.compat&&!await t.canDecode()))throw Error('Codec non pris en charge. Essaie une vidéo H.264.')
  await (frames?render:analyse)(input,t,await t.getDisplayWidth(),await t.getDisplayHeight(),frames)
 }catch(e){postMessage({error:e.message||String(e)})}
}
