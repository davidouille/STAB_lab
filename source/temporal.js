import j from 'jsfeat'
const clip=x=>Math.max(0,Math.min(1,x))
// Variance of a smoothed Laplacian, in analysis-proxy coordinates.
export function clarity(L,w,h){
 let e=0
 for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){
  const p=y*w+x
  const d=4*L[p]-L[p-2]-L[p+2]-L[p-2*w]-L[p+2*w]
  e+=d*d
 }
 return Math.sqrt(e/(w*h))
}
export function coefficients(q,path){
 return q.map((s,i)=>{
  const a=q.slice(Math.max(i-6,0),i+7).sort((a,b)=>a-b)
  const ref=a[Math.floor(.9*(a.length-1))]
  const prev=path[Math.max(0,i-1)],next=path[Math.min(i+1,path.length-1)]
  const speed=Math.hypot(next[1]-prev[1],next[2]-prev[2])/(i&&i+1<q.length?2:1)
  const loss=clip((1-s/Math.max(.001,ref))/.23)
  return clip((loss*.82+.18*clip(speed/10)-.09)/.8)
 })
}
function interp(data,p,stride,x,y){
 const top=data[p]+x*(data[p+1]-data[p])
 return top+y*(data[p+stride]+x*(data[p+stride+1]-data[p+stride])-top)
}
// A circular window of original luma planes. Only the current frame and
// the three future frames require RGBA. No filtered image is reused.
export class Window7 {
 constructor(W,H,amount){
  this.W=W;this.H=H;this.amount=amount;this.buf=new Map()
  const step=Math.max(1,Math.ceil(Math.max(W,H)/720))
  this.step=step;this.w=Math.floor(W/step);this.h=Math.floor(H/step)
  this.cell=10;this.nx=Math.ceil(W/step/10)+1;this.ny=Math.ceil(H/step/10)+1
  const n=this.nx*this.ny
  this.points=new Float32Array(2*n)
  for(let k=0;k<n;k++){
   this.points[k*2]=Math.min(this.w-10,Math.max(9,k%this.nx*10))
   this.points[k*2+1]=Math.min(this.h-10,Math.max(9,Math.floor(k/this.nx)*10))
  }
  this.pool=[]
 }
 push(i,image,blur){
  const {W,H,w,h,step}=this,p=image.data
  const l=this.pool.pop()||new Uint8Array(W*H)
  for(let k=0,m=0;k<l.length;k++,m+=4)l[k]=(77*p[m]+150*p[m+1]+29*p[m+2])>>8
  const pyr=new j.pyramid_t(3);pyr.allocate(w,h,j.U8_t|j.C1_t)
  const small=pyr.data[0].data
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let sum=0
   for(let dy=0;dy<step;dy++)for(let dx=0;dx<step;dx++)sum+=l[(y*step+dy)*W+x*step+dx]
   small[y*w+x]=sum/(step*step)
  }
  pyr.build(pyr.data[0],true)
  const cur={image,l,blur,pyr},prev=this.buf.get(i-1)
  this.buf.set(i,cur)
  if(prev){
   prev[1]=this.flow(prev.pyr,pyr)
   cur[-1]=this.flow(pyr,prev.pyr)
   prev.pyr=null
  }
 }
 flow(a,b){
  const count=this.nx*this.ny,xy=new Float32Array(2*count),ok=new Uint8Array(count)
  j.optical_flow_lk.track(a,b,this.points,xy,count,15,15,ok,.01,.0001)
  const dx=new Float32Array(count),dy=new Float32Array(count)
  for(let i=0;i<count;i++)if(ok[i]){
   dx[i]=xy[2*i]-this.points[2*i];dy[i]=xy[2*i+1]-this.points[2*i+1]
   if(!Number.isFinite(dx[i]+dy[i])||Math.hypot(dx[i],dy[i])>50){ok[i]=0;dx[i]=dy[i]=0}
  }
  return {dx,dy,ok}
 }
 field(i,dir,dist){
  const {nx,ny,step,cell}=this,n=nx*ny
  const dx=new Float32Array(n),dy=new Float32Array(n),weight=new Float32Array(n)
  for(let k=0;k<n;k++){
   let u=k%nx*cell,v=Math.floor(k/nx)*cell,conf=1
   const ox=u,oy=v
   for(let s=0;s<dist;s++){
    const from=this.buf.get(i+dir*s),to=this.buf.get(i+dir*(s+1))
    for(const f of [from[dir],to[-dir]]){
     const fx=Math.max(0,Math.min(nx-1.001,u/cell)),fy=Math.max(0,Math.min(ny-1.001,v/cell))
     const x=fx|0,y=fy|0,p=y*nx+x
     const at=a=>interp(a,p,nx,fx-x,fy-y)
     conf*=at(f.ok)
     if(f===from[dir]){
      var du=at(f.dx),dv=at(f.dy)
      u+=du;v+=dv
     }else conf*=Math.exp(-((du+at(f.dx))**2+(dv+at(f.dy))**2)/1.6)
    }
   }
   dx[k]=(u-ox)*step;dy[k]=(v-oy)*step;weight[k]=conf
  }
  return {dx,dy,weight}
 }
 render(i){
  const {W,H,nx,cell,step,buf}=this,mid=buf.get(i),image=mid.image
  mid.image=null
  const p=image.data,amount=mid.blur*this.amount
  if(amount>.001){
   const fields=[]
   for(const dir of [-1,1])for(let d=1;d<=3;d++){
    const f=buf.get(i+dir*d)
    if(!f||f.blur>=.999)continue
    fields.push({...this.field(i,dir,d),l:f.l,q:(1-f.blur)**2})
   }
   const scale=step*cell
   for(let y=0;y<H;y++){
    const row=(y/scale|0)*nx,fy=y/scale-(y/scale|0)
    for(let x=0;x<W;x++){
     const k=y*W+x,grid=row+(x/scale|0),fx=x/scale-(x/scale|0)
     const value=mid.l[k]
     let sum=0,weight=0,squares=0
     for(const f of fields){
      const conf=interp(f.weight,grid,nx,fx,fy)
      if(conf<.02)continue
      const u=x+interp(f.dx,grid,nx,fx,fy),v=y+interp(f.dy,grid,nx,fx,fy)
      if(u<0||v<0||u>=W-1||v>=H-1)continue
      const a=u|0,b=v|0
      const diff=interp(f.l,b*W+a,W,u-a,v-b)-value
      const w=f.q*conf/(1+(diff/38)**2)
      weight+=w;sum+=diff*w;squares+=diff*diff*w
     }
     if(!weight)continue
     // Discount incompatible references even if their average looks plausible.
     const variance=Math.max(0,squares/weight-(sum/weight)**2)
     let change=amount*sum/Math.max(1.1,weight)/(1+variance/400)
     // Keep at least 75% of a narrow ridge or valley relative to its source flanks.
     if(x>=2&&y>=2&&x<W-2&&y<H-2){
      const l=mid.l
      for(const r of [1,W,2,2*W]){
       const a=value-l[k-r],b=value-l[k+r]
       if(a*change<0&&b*change<0&&Math.min(Math.abs(a),Math.abs(b))>=5){
        const limit=.25*Math.min(Math.abs(a),Math.abs(b))
        change=Math.max(-limit,Math.min(limit,change))
       }
      }
     }
     p[4*k]+=change;p[4*k+1]+=change;p[4*k+2]+=change
    }
   }
  }
  const drop=buf.get(i-3)
  if(drop){this.pool.push(drop.l);buf.delete(i-3)}
  return image
 }
}
