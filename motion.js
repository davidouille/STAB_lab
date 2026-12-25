// Least squares quadratic via discrete orthogonal polynomials.
// At full smoothing this is a single three-control-point Bézier per channel.
function smooth(values,amount,fps){
 const n=values.length
 if(!amount||n<3)return values
 const t=values.map((_,i)=>2*i/(n-1)-1)
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const q=t.map(x=>x*x-dot2())
 function dot2(){return (n+1)/(3*(n-1))}
 const a=values.reduce((s,v)=>s+v,0)/n,b=dot(values,t)/dot(t,t),c=dot(values,q)/dot(q,q)
 const trend=t.map((x,i)=>a+b*x+c*q[i])
 if(amount===1)return trend
 let residual=values.map((v,i)=>v-trend[i])
 // Three box passes approximate a Gaussian with linear cost.
 const radius=Math.min(n-1,Math.ceil(fps*(.015*amount+amount**2*1.6)))
 for(let pass=0;pass<3;pass++){
  let sums=[0]
  for(let v of residual)sums.push(sums.at(-1)+v)
  residual=residual.map((_,i)=>{
   let l=Math.max(0,i-radius),r=Math.min(n,i+radius+1)
   return (sums[r]-sums[l])/(r-l)
  })
 }
 let strength=Math.min(1,amount*6),fade=1-amount**4
 return values.map((v,i)=>v+strength*(trend[i]+fade*residual[i]-v))
}
function correction(path,W,H,lock,time,power,axes,auto,mix=1){
 const fps=(path.length-1)/(path.at(-1)[0]-path[0][0])
 const targets=axes.map((gain,k)=>{
  let values=path.map(p=>p[k+1])
  let target=lock&&mix===1?values:smooth(values,time,fps)
  return values.map((v,i)=>{
   const residual=v+(target[i]-v)*power
   return v+((lock?1-mix:1)*residual-v)*gain
  })
 })
 let crop=1
 const frames=path.map(([t,x,y,r,z],i)=>{
  const angle=targets[2][i]-r,s=Math.exp(targets[3][i]-z)
  const a=Math.cos(angle)*s,b=Math.sin(angle)*s
  const u=targets[0][i]-a*x+b*y,v=targets[1][i]-b*x-a*y
  if(auto){
   // Invert the correction at all four output corners. Fixed crop around centre.
   const dx=s*s*W-2*Math.abs(a*u+b*v),dy=s*s*H-2*Math.abs(a*v-b*u)
   if(dx<=0||dy<=0)crop=Infinity
   else crop=Math.max(crop,(Math.abs(a)*W+Math.abs(b)*H)/dx,(Math.abs(b)*W+Math.abs(a)*H)/dy)
  }
  return [t,a,b,u,v]
 })
 if(crop>1.000001)crop*=1.003
 if(!isFinite(crop))return {crop,frames:null}
 return {crop,frames:frames.map(([t,...p])=>[t,...p.map(v=>v*crop)])}
}
