// Ratio of short to long differences along and across the observed motion.
// Use the clip as a reference to reduce sensitivity to texture orientation.
export function measure(L,w,h,dx,dy){
 const len=Math.hypot(dx,dy)
 if(len<.35)return null
 const step=Math.round(dx/len)+w*Math.round(dy/len)
 const normal=-Math.round(dy/len)+w*Math.round(dx/len)
 let along=0,across=0,wide=0,side=0
 for(let y=6;y<h-6;y+=3)for(let x=6;x<w-6;x+=3){
  const i=y*w+x
  along+=Math.abs(L[i]-L[i+step]);wide+=Math.abs(L[i-4*step]-L[i+5*step])
  across+=Math.abs(L[i]-L[i+normal]);side+=Math.abs(L[i-4*normal]-L[i+5*normal])
 }
 if(Math.min(wide,side)<w*h*.25)return null
 return [along/wide,across/side]
}
export function dosage(stats){
 const valid=stats.filter(Boolean).flat().sort((a,b)=>a-b)
 const ref=valid[Math.floor(valid.length*.8)]||.55
 const score=stats.map(s=>s?Math.min(1,Math.max(0,1.6*(1-s[0]/(.6*s[1]+.4*ref)))):0)
 return score.map((v,i)=>stats[i]?(2*v+(score[i-1]??v)+(score[i+1]??v))/4:0)
}
