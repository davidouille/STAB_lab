import {Window7,clarity,coefficients} from './temporal.js'
import {measure,dosage} from './measure.js'
import '../detail.js'
import j from 'jsfeat'
import {Input,BlobSource,ALL_FORMATS,VideoSampleSink,canEncodeVideo,CanvasSource,CanvasSink,Conversion,Output,BufferTarget,Mp4OutputFormat,WebMOutputFormat,QUALITY_VERY_HIGH} from 'mediabunny'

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
 const stats=[],signatures=[],focus=[]
 for await(let {canvas,timestamp} of sink.canvases(start,end)){
  signatures.push(fingerprint(canvas))
  let direction=null
  let data=canvas.getContext('2d').getImageData(0,0,w,h).data
  j.imgproc.grayscale(data,w,h,next.data[0])
  focus.push(clarity(next.data[0].data,w,h))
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
    let [a,b,u,v]=step;direction=[u,v]
    ;[x,y]=[a*x-b*y+u,b*x+a*y+v]
    r+=Math.atan2(b,a);z+=Math.log(Math.hypot(a,b))
   }else lost++
  }
  stats.push(direction?measure(next.data[0].data,w,h,...direction):null)
  path.push([timestamp,x/ratio,y/ratio,r,z])
  ;[prev,next]=[next,prev]
  if(path.length%5===1)postMessage({progress:(timestamp-start)/(end-start)})
 }
 if(path.length<2||lost===path.length-1)throw Error('Suivi impossible. Essaie un plan plus texturé.')
 stats[0]=stats[1]
 postMessage({path,lost,W,H,need:coefficients(focus,path),blur:dosage(stats),prints:signatures})
}
// Compare tiny luma thumbnails with neighbouring frames after a native seek.
// Remove the mean to tolerate modest differences in colour conversion.
const thumb=new OffscreenCanvas(48,27),thumbCtx=thumb.getContext('2d',{willReadFrequently:true})
function fingerprint(image){
 thumbCtx.drawImage(image,0,0,48,27)
 const data=thumbCtx.getImageData(0,0,48,27).data
 const result=new Uint8Array(48*27)
 for(let i=0;i<result.length;i++)result[i]=(data[i*4]+2*data[i*4+1]+data[i*4+2])>>2
 return result
}
function error(a,b){
 let sum=0,sq=0
 for(let i=0;i<a.length;i++){const d=a[i]-b[i];sum+=d;sq+=d*d}
 return sq/a.length-(sum/a.length)**2
}
async function nativeFrame(j,t,next,frames){
 let shift=0
 for(let attempt=0;attempt<3;attempt++){
  const seek=Math.max(t+.01*(next-t),Math.min(next-.01*(next-t),(t+next)/2+shift*(next-t)))
  const image=await new Promise(resolve=>{
   deliver=resolve;postMessage({seek,progress:j/frames.length})
  })
  const signature=fingerprint(image),expected=error(signature,prints[j])
  let best=expected,index=j
  for(let n=Math.max(0,j-3);n<=Math.min(frames.length-1,j+3);n++){
   const e=error(signature,prints[n])
   if(e<best){best=e;index=n}
  }
  if(best+6>=expected*.74)return image
  image.close()
  shift=index<j?.37:-.37
 }
 throw Error('Image '+(j+1)+' non synchronisée après trois lectures.')
}
async function processFrames(track,W,H,frames,canvas,ctx,consume){
 const window=amount?new Window7(W,H,amount):null
 const first=previewIndex==null?0:previewIndex,last=previewIndex==null?frames.length-1:first
 const pre=Math.max(0,first-(window?3:0)),post=Math.min(frames.length-1,last+(window?3:0))
 const samples=compat?null:new VideoSampleSink(track).samples(Math.max(start,frames[pre][0]+.000001),Math.min(end,frames[post+1]?.[0]??end))
 try{
    async function load(i){
     const [ts,a,b,x,y,flow,gain]=frames[i]
     const t=i===0?start:ts,next=Math.min(end,frames[i+1]?.[0]??end)
     if(next<=t)throw Error('Horodatage invalide à l’image '+(i+1))
     ctx.resetTransform();ctx.fillStyle='black';ctx.fillRect(0,0,W,H)
     ctx.setTransform(a,b,-b,a,W/2+x,H/2+y)
     if(compat){
      const bitmap=await nativeFrame(i,t,next,frames)
      try{ctx.drawImage(bitmap,-W/2,-H/2,W,H)}finally{bitmap.close()}
     }else{
      try{
       const {value}=await samples.next()
       if(!value)throw Error('Fin prématurée')
       try{
        if(Math.abs(value.timestamp-ts)>.001)throw Error('Horodatage différent')
        value.draw(ctx,-W/2,-H/2,W,H)
       }finally{value.close()}
      }catch(e){throw Error('Lecture source '+(i+1)+' · '+e.message)}
     }
     if(window)window.push(i,ctx.getImageData(0,0,W,H),frames[i][7])
    }
    let cursor=pre
    for(let i=first;i<=last;i++){
     while(cursor<=Math.min(post,i+(window?3:0)))await load(cursor++)
     if(window)ctx.putImageData(window.render(i),0,0)
     globalThis.enhance(ctx,W,H,1,frames[i][5],motion*frames[i][6],sharp)
     const t=i===0?start:frames[i][0],next=Math.min(end,frames[i+1]?.[0]??end)
     await consume(i,t,next)
    }
 }finally{await samples?.return()}
}
async function render(input,track,W,H,frames){
 if(scale===2&&W*H*4>4096*2160)throw Error('Export ×2 limité à la 4K. Choisis ×1.')
 const canvas=new OffscreenCanvas(W,H),ctx=canvas.getContext('2d',{willReadFrequently:!!(motion||sharp||amount)})
 if(previewIndex!=null){
  return processFrames(track,W,H,frames,canvas,ctx,async()=>{
   const still=canvas.transferToImageBitmap()
   postMessage({still},[still])
  })
 }
 const large=scale===2?new OffscreenCanvas(W*2,H*2):null
 const up=large?.getContext('2d')
 if(up)up.imageSmoothingQuality='high'
 const audio=await input.getPrimaryAudioTrack()
 for(const ext of ['mp4','webm']){
  const codec=ext==='mp4'?'avc':'vp9'
  if(!await canEncodeVideo(codec,{width:W*scale,height:H*scale,quality:QUALITY_VERY_HIGH}))continue
  const target=new BufferTarget()
  const output=new Output({target,format:ext==='mp4'?new Mp4OutputFormat():new WebMOutputFormat()})
  const source=new CanvasSource(large||canvas,{codec,bitrate:QUALITY_VERY_HIGH})
  output.addVideoTrack(source)
  const sound=audio?await Conversion.init({input,output,composable:true,tracks:'primary',trim:{start,end},video:{discard:true}}):null
  if(sound&&(!sound.isValid||!sound.utilizedTracks.includes(audio)))continue
  await output.start()
  async function write(){
   try{
    await processFrames(track,W,H,frames,canvas,ctx,async(i,t,next)=>{
     if(up)up.drawImage(canvas,0,0,W*2,H*2)
     try{await source.add(t-start,next-t)}catch(e){throw Error('Encodage '+(i+1)+' · '+e.message)}
     postMessage({progress:(i+1)/frames.length})
    })
   }finally{source.close()}
  }
  await Promise.all([write(),sound?.execute().catch(e=>{throw Error('Audio · '+e.message)})])
  await output.finalize()
  postMessage({buffer:target.buffer,ext},[target.buffer]);return
 }
 throw Error('Encodage vidéo ou audio indisponible dans ce navigateur.')
}
let amount,previewIndex,start,end,scale,motion,sharp,compat,deliver,prints
onmessage=async({data})=>{
 if(data.bitmap){deliver(data.bitmap);return}
 amount=data.amount||0;previewIndex=data.previewIndex
 compat=data.compat;prints=data.prints
 const {file,frames}=data;start=data.start;end=data.end;({scale,motion,sharp}=data)
 try{
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  const t=await input.getPrimaryVideoTrack()
  if(!t||(!data.compat&&!await t.canDecode()))throw Error('Codec non pris en charge. Essaie une vidéo H.264.')
  await (frames?render:analyse)(input,t,await t.getDisplayWidth(),await t.getDisplayHeight(),frames)
 }catch(e){postMessage({error:e.message||String(e)})}
}
