const $=id=>document.getElementById(id),v=$('video'),cv=$('view'),g=cv.getContext('2d')
let prefs={}
try{prefs=JSON.parse(localStorage.getItem('stab001')||'{}')}catch{}
let lock=prefs.lock??false,raw=false,file,worker,track,frames,url,busy=false
const knobs=['Temporel','Spatial','Horizontal','Vertical','Rotation','Zoom'],defaults=[55,100,100,100,100,0]
knobs.forEach((name,i)=>{
 const label=document.createElement('label')
 label.innerHTML=name+'<input type="range" id="k'+i+'" value="'+(prefs.values?.[i]??defaults[i])+'"><output></output>'
 $(i<2?'filters':'axes').append(label)
 $('k'+i).oninput=refresh
})
$('auto').checked=prefs.auto??true
function message(s){$('status').textContent=s}
function clearResult(){
 if(url)URL.revokeObjectURL(url)
 url=null;$('download').hidden=true;$('save').hidden=false
}
function refresh(){
 clearResult()
 const values=knobs.map((_,i)=>{
  const el=$('k'+i)
  el.nextElementSibling.value=el.value+' %'
  return +el.value
 })
 const auto=$('auto').checked
 try{localStorage.setItem('stab001',JSON.stringify({lock,values,auto}))}catch{}
 $('lock').setAttribute('aria-pressed',lock);$('smooth').setAttribute('aria-pressed',!lock)
 $('filters').hidden=lock
 $('hint').textContent=lock?'Référence fixe sur la première image.':values[0]===100?'Trajectoire globale à trois points.':'Temporel pour la durée, spatial pour l’intensité.'
 $('save').disabled=true;$('factor').textContent='—'
 if(!track)return
 let {path,W,H,lost}=track
 let [time,power,...axes]=values.map(x=>x/100)
 let out=correction(path,W,H,lock,time,power,axes,auto)
 frames=out.frames
 $('save').disabled=!frames||busy
 $('factor').textContent=frames?'× '+out.crop.toFixed(2):'Impossible'
 message(!frames?'Le centre sort du cadre. Réduis la correction ou passe en Smooth.':
 path.length+' images analysées · '+lost+' sans suivi'+(out.crop>1.5?' · Crop important, réduis la correction.':''))
 draw()
}
function draw(time=v.currentTime){
 if(v.readyState<2)return
 let w=cv.width,h=cv.height
 g.resetTransform();g.fillStyle='#101114';g.fillRect(0,0,w,h)
 if(frames&&!raw){
  let l=0,r=frames.length-1
  while(l<r){let m=(l+r)>>1;if(frames[m+1][0]<=time+.0001)l=m+1;else r=m}
  let [,a,b,x,y]=frames[l]
  g.setTransform(a,b,-b,a,w/2+x*w/track.W,h/2+y*h/track.H)
  g.drawImage(v,-w/2,-h/2,w,h)
 }else g.drawImage(v,0,0,w,h)
 $('tag').textContent=raw||!frames?'ORIGINAL':lock?'LOCK':'SMOOTH'
 $('seek').value=time
 $('clock').textContent=Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0')
}
function stop(){
 worker?.terminate();worker=null;busy=false
 $('bar').hidden=$('cancel').hidden=true
 document.querySelector('.panel').inert=false
 $('replace').disabled=false;$('save').disabled=!frames
}
function run(exporting){
 v.pause();busy=true;$('save').disabled=true
 $('replace').disabled=true
 document.querySelector('.panel').inert=exporting
 $('bar').hidden=$('cancel').hidden=false;$('bar').value=0
 const title=exporting?'Export':'Analyse'
 message(title+'…')
 function fail(e){stop();message(title+' interrompu · '+e)}
 try{
 worker=new Worker(window.engineURL||'engine.js')
 worker.onerror=e=>fail(e.message||'Utilise la version autonome ou HTTPS.')
 worker.onmessage=({data:d})=>{
  if(d.error)return fail(d.error)
  if('progress'in d){$('bar').value=d.progress;message(title+' · '+Math.round(100*d.progress)+' %');return}
  stop()
  if(d.path){track=d;$('ab').disabled=false;refresh();return}
  url=URL.createObjectURL(new Blob([d.buffer],{type:'video/'+d.ext}))
  const link=$('download');link.href=url;link.download='STAB_v001.'+d.ext
  link.hidden=false;$('save').hidden=true
  message('Export prêt · '+d.ext.toUpperCase()+' · '+(d.buffer.byteLength/1e6).toFixed(1)+' Mo')
 }
 worker.postMessage({file,frames:exporting?frames:null})
 }catch(e){fail(e.message)}
}
$('cancel').onclick=()=>{stop();message(track?'Export annulé.':'Analyse annulée. Réimporte le plan pour recommencer.')}
$('choose').onclick=$('replace').onclick=()=>$('file').click()
$('file').onchange=e=>{
 const f=e.target.files[0];if(!f)return
 file=f;e.target.value='';v.pause();stop();track=frames=null;raw=false;refresh()
 $('ab').disabled=true;$('ab').textContent='Original';$('transport').disabled=true
 $('empty').hidden=true;$('replace').hidden=false;$('tag').hidden=true
 g.resetTransform();g.clearRect(0,0,cv.width,cv.height)
 if(v.src)URL.revokeObjectURL(v.src)
 message('Ouverture…');v.src=URL.createObjectURL(file)
}
v.onerror=()=>{stop();message('Lecture indisponible. Essaie un MP4 H.264.')}
v.onloadeddata=()=>{
 let w=v.videoWidth,h=v.videoHeight,s=Math.min(1,1080/Math.max(w,h))
 cv.width=Math.round(w*s);cv.height=Math.round(h*s)
 $('info').textContent=w+' × '+h+' · '+v.duration.toFixed(1)+' s'
 $('seek').max=v.duration;$('transport').disabled=false;$('tag').hidden=false
 draw();run(false)
}
v.onseeked=()=>draw()
if(v.requestVideoFrameCallback){
 function tick(_,m){draw(m.mediaTime);v.requestVideoFrameCallback(tick)}
 v.requestVideoFrameCallback(tick)
}else v.ontimeupdate=()=>draw()
$('seek').oninput=e=>{v.pause();v.currentTime=+e.target.value}
$('play').onclick=()=>v.paused?v.play():v.pause()
v.onplay=()=>$('play').textContent='Ⅱ'
v.onpause=()=>$('play').textContent='▶'
$('ab').onclick=()=>{raw=!raw;$('ab').textContent=raw?'Corrigé':'Original';draw()}
$('save').onclick=()=>run(true)
$('lock').onclick=()=>{lock=true;refresh()}
$('smooth').onclick=()=>{lock=false;refresh()}
$('auto').onchange=refresh
$('reset').onclick=()=>{defaults.forEach((x,i)=>$('k'+i).value=x);$('auto').checked=true;lock=false;refresh()}
refresh()
if(!window.engineURL&&navigator.serviceWorker)navigator.serviceWorker.register('sw.js').catch(()=>{})
$('update').onclick=async()=>{
 if(window.engineURL||location.protocol==='file:')return alert('Version autonome v001. Mise à jour manuelle.')
 try{
 const response=await fetch('manifest.json?t='+Date.now(),{cache:'no-store'})
 const version=(await response.json()).version
 if(!/^v\d+$/.test(version))throw Error()
 if(+version.slice(1)<=1)return alert('v001 à jour')
 if(confirm(version+' disponible. Le rechargement effacera le plan et le suivi en cours. Continuer ?')){
 const reg=await navigator.serviceWorker?.getRegistration()
 if(reg){navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});await reg.update();alert('Vérification lancée. Si nécessaire, ferme puis rouvre l’atelier.')}
 else location.reload()
 }
 }catch{alert('Version distante inaccessible.')}
}
