// Inter-frame optical displacement at each output location. Transform the
// original flow, not the residual motion, into the corrected frame's axes.
function velocity(path,i,frame){
 const [,a,b,x,y]=frame
 const flow=[0,0,0,0]
 let n=0
 for(const k of [i-1,i+1]){
  if(!path[k])continue
  const [,X,Y,R,Z]=path[i], [,U,V,S,T]=path[k]
  if(X===U&&Y===V&&R===S&&Z===T)return [0,0,0,0]
  const h=k-i,c=(Math.cos(S-R)*Math.exp(T-Z)-1)/h,d=Math.sin(S-R)*Math.exp(T-Z)/h
  const u=(U-X)/h-c*X+d*Y,v=(V-Y)/h-d*X-c*Y
  flow[0]+=a*u-b*v-c*x+d*y
  flow[1]+=b*u+a*v-d*x-c*y
  flow[2]+=c;flow[3]+=d;n++
 }
 return flow.map(v=>v/n)
}
// Bounded directional high boost in luminance, plus independent fine detail.
let light
function enhance(ctx,w,h,ratio,flow,motion,sharp){
 if(!motion&&!sharp)return
 const image=ctx.getImageData(0,0,w,h),p=image.data
 if(!light||light.length!==w*h)light=new Uint8Array(w*h)
 const L=light
 for(let i=0,j=0;i<L.length;i++,j+=4)L[i]=(77*p[j]+150*p[j+1]+29*p[j+2])>>8
 const [u,v,c,d]=flow
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x+=16){
  const X=Math.min(w-1,x+8)-w/2,Y=y-h/2
  const dx=u*ratio+c*X-d*Y,dy=v*ratio+d*X+c*Y
  const length=Math.sqrt(dx*dx+dy*dy)
  const factor=Math.min(.22,5/(length||1))
  const ax=Math.round(dx*factor),ay=Math.round(dy*factor)
  const offset=ax+w*ay,amount=motion*Math.min(1,length/5)
  const bound=Math.min(x+16,w-1)
  for(let xx=x;xx<bound;xx++){
   const i=y*w+xx,k=i*4,bri=L[i]
   let boost=sharp*(bri-(L[i-1]+L[i+1]+L[i-w]+L[i+w])*.25)
   if(amount&&xx>=Math.abs(ax)&&xx+Math.abs(ax)<w&&y>=Math.abs(ay)&&y+Math.abs(ay)<h)
    boost+=amount*(bri-(L[i-offset]+L[i+offset])*.5)
   const delta=Math.round(boost*20/(20+Math.abs(boost)))
   p[k]+=delta;p[k+1]+=delta;p[k+2]+=delta
  }
 }
 ctx.putImageData(image,0,0)
}
globalThis.enhance=enhance
