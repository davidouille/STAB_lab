const $=id=>document.getElementById(id),v=$('video'),cv=$('view'),g=cv.getContext('2d')
let prefs={}
try{prefs=JSON.parse(localStorage.getItem('stab001')||'{}')}catch{}
let raw=false,file,worker,track,frames,url,busy=false
const knobs=['Temporel','Smooth','Horizontal','Vertical','Rotation','Zoom','Lock','Motion','Netteté','Fusion 7'],defaults=[55,100,100,100,100,0,0,0,0,100]
if(prefs.lock===false&&prefs.values)prefs.values[6]=0
$('adaptive').checked=prefs.adaptive??true
$('adaptive').onchange=refresh
function page(name){
 for(const el of document.querySelectorAll('[data-page]')){
  const on=el.dataset.page===name
  $(el.dataset.page).hidden=!on
  el.classList.toggle('pageOpen',on)
  el.setAttribute('aria-pressed',on)
 }
 if(name==='motion'&&track){raw=false;$('ab').textContent='Original';draw()}
}
for(const el of document.querySelectorAll('[data-page]'))el.onclick=()=>page(el.dataset.page)
page('clip')
knobs.forEach((name,i)=>{
 const label=document.createElement('label')
 label.innerHTML=name+'<input type="range" id="k'+i+'" value="'+(prefs.values?.[i]??defaults[i])+'"><output></output>'
 $(i<2?'filters':i<6?'axes':i===6?'blend':i===9?'seven':'details').append(label)
 $('k'+i).oninput=refresh
})
$('auto').checked=prefs.auto??true
function message(s){$('status').textContent=s}
function clearResult(){
 if(url)URL.revokeObjectURL(url)
 url=null;$('download').hidden=true;$('save').hidden=false
}
cv.onclick=e=>{
 if(!frames||!v.paused||raw||busy)return
 const r=cv.getBoundingClientRect(),s=Math.min(r.width/cv.width,r.height/cv.height)
 focusX=.5+(e.clientX-r.left-r.width/2)/(cv.width*s)
 focusY=.5+(e.clientY-r.top-r.height/2)/(cv.height*s);page("motion")
 draw()
}
let exportingNow=false,restoreTime,seekHandler
let snapshot=null,stillWorker=null,stillTimer,frameIndex=0
function discardStill(){
 clearTimeout(stillTimer)
 stillWorker?.terminate();stillWorker=null
 snapshot?.close();snapshot=null
 $('stillMsg').textContent='Loupe sans fusion'
 $('still').disabled=!frames||busy||!v.paused
}
$('still').onclick=()=>{
 if(!frames||busy||!v.paused||v.seeking)return
 discardStill()
 raw=false;before=false;$('ab').textContent='Original'
 $('still').disabled=true;$('stillMsg').textContent='Calcul…'
 const task=stillWorker=new Worker(window.engineURL||'engine.js')
 const fail=()=>{if(task===stillWorker){discardStill();$('stillMsg').textContent='Aperçu indisponible'}}
 stillTimer=setTimeout(fail,45000)
 task.onerror=fail
 task.onmessage=({data})=>{
  if(task!==stillWorker)return
  if(!data.still)return fail()
  clearTimeout(stillTimer);snapshot=data.still;task.terminate();stillWorker=null
  $('stillMsg').textContent='Aperçu calculé'
  draw()
 }
 task.postMessage({file,start,end,previewIndex:frameIndex,frames,amount:$('k9').value/100,scale:1,motion:$('k7').value/100,sharp:$('k8').value/100})
}
v.addEventListener('seeking',discardStill)
v.addEventListener('play',discardStill)
function refresh(){
 discardStill()
 clearResult()
 const values=knobs.map((_,i)=>{
  const el=$('k'+i)
  el.nextElementSibling.value=el.value+' %'
  return +el.value
 })
 const auto=$('auto').checked
 try{localStorage.setItem('stab001',JSON.stringify({values,auto,adaptive:$('adaptive').checked}))}catch{}
 $('size').textContent=''
 $('hint').textContent=values[6]===100?'Lock total sur les axes à 100 %. Aucun mouvement résiduel à lisser.':'Smooth lisse les '+(100-values[6])+' % restants. Temporel règle la durée du lissage.'
 $('estimate').textContent=$('adaptive').checked?'Motion fixe le plafond par image.':'Intensité manuelle.'
 $('save').disabled=true;$('factor').textContent='—'
 if(!track){$('inspection').hidden=true;return}
 let {path,W,H,lost}=track
 const scale=+$('scale').value
 $('size').textContent=W*scale+' × '+H*scale+' px'+(scale===2?' · Interpolation, export plus lent.':'')
 let [time,power,...axes]=values.slice(0,6).map(x=>x/100)
 let out=correction(path,W,H,true,time,power,axes,auto,values[6]/100)
 frames=out.frames
 if(frames)frames.forEach((f,i)=>f.push(velocity(path,i,f),$('adaptive').checked?track.blur[i]:1,track.need[i]))
 $('save').disabled=!frames||busy
 $('factor').textContent=frames?'× '+out.crop.toFixed(2):'Impossible'
 message(!frames?'Le centre sort du cadre. Réduis la correction ou diminue Lock.':
 path.length+' images analysées · '+lost+' sans suivi'+(out.crop>1.5?' · Crop important, réduis la correction.':''))
 draw()
}
function draw(time=v.currentTime){
 $('still').disabled=!!stillWorker||!frames||busy||!v.paused||v.seeking
 $('inspection').hidden=exportingNow||!frames||raw||!v.paused||v.seeking
 if(v.readyState<2||exportingNow)return
 let w=cv.width,h=cv.height
 g.resetTransform();g.fillStyle='#101114';g.fillRect(0,0,w,h)
 if(frames&&!raw){
  let l=0,r=frames.length-1
  while(l<r){let m=(l+r)>>1;if(frames[m+1][0]<=time+.0001)l=m+1;else r=m}
  frameIndex=l
  $('need').textContent='Flou estimé '+Math.round(100*frames[l][7])+' % · plafond de fusion '+Math.round(frames[l][7]*$('k9').value)+' %'
  let [,a,b,x,y]=frames[l]
  g.setTransform(a,b,-b,a,w/2+x*w/track.W,h/2+y*h/track.H)
  g.drawImage(v,-w/2,-h/2,w,h)
  if(!$('inspection').hidden&&!$('motion').hidden){
   preview(l)
   $('estimate').textContent=($('adaptive').checked?'Motion effectif · ':'Motion manuel · ')+Math.round(frames[l][6]*$('k7').value)+' %'
  }
 }else g.drawImage(v,0,0,w,h)
 $('tag').textContent=raw||!frames?'ORIGINAL':'STAB'
 $('seek').value=time
 $('clock').textContent=Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0')
}
function stop(){
 if(seekHandler){v.removeEventListener('seeked',seekHandler);seekHandler=null}
 $('transport').inert=false
 if(exportingNow){
  exportingNow=false
  if(restoreTime!=null&&v.readyState>=1)v.currentTime=restoreTime
  restoreTime=null;draw()
 }
 clearTimeout(watch);$('trim').inert=false
 worker?.terminate();worker=null;busy=false
 $('bar').hidden=$('cancel').hidden=true
 $('compat').disabled=false;$('scale').disabled=false;document.querySelector('.panel').inert=false
 $('replace').disabled=false;$('save').disabled=!frames;$('still').disabled=!frames||!v.paused
}
function run(exporting,compat=false){
 discardStill()
 exportingNow=exporting
 if(exporting){
  $('transport').inert=true;$('inspection').hidden=true
  if(compat)restoreTime=v.currentTime
 }
 v.pause();$('trim').inert=true;busy=true;$('save').disabled=true
 $('replace').disabled=true
 $('compat').disabled=exporting;$('scale').disabled=exporting;document.querySelector('.panel').inert=exporting
 $('bar').hidden=$('cancel').hidden=false;$('bar').value=0
 const title=compat?'Export de secours · image par image':exporting?'Export':'Analyse'
 message(title+'…')
 function fail(e){
  stop()
  if(exporting&&!compat&&/decod|déco[d]|codec non pris|aucune progression|lecture source/i.test(e)){
   run(true,true);return
  }
  message(title+' interrompu · '+e)
 }
 try{
 worker=new Worker(window.engineURL||'engine.js')
 worker.onerror=e=>fail(e.message||'Utilise la version autonome ou HTTPS.')
 const arm=()=>{clearTimeout(watch);watch=setTimeout(()=>fail('Aucune progression depuis 45 s. Essaie un extrait plus court.'),45000)}
 arm()
 worker.onmessage=({data:d})=>{
  arm()
  if(d.error)return fail(d.error)
  if('seek'in d){
   $('bar').value=d.progress;message(title+' · '+Math.round(100*d.progress)+' %')
   const current=worker
   seekHandler=async()=>{
    seekHandler=null
    try{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     if(current!==worker)return
     const bitmap=await createImageBitmap(v)
     if(current!==worker){bitmap.close();return}
     current.postMessage({bitmap},[bitmap])
    }catch(e){if(current===worker)fail('Lecture native · '+e.message)}
   }
   v.addEventListener('seeked',seekHandler,{once:true})
   v.currentTime=d.seek
   return
  }
  if('progress'in d){$('bar').value=d.progress;message(title+' · '+Math.round(100*d.progress)+' %');return}
  stop()
  if(d.path){track=d;page('stab');$('ab').disabled=false;refresh();return}
  url=URL.createObjectURL(new Blob([d.buffer],{type:'video/'+d.ext}))
  const link=$('download');link.href=url;link.download='STAB_v007.'+d.ext
  link.hidden=false;$('save').hidden=true
  message((compat?'Secours · ':'')+'Export prêt · '+d.ext.toUpperCase()+' · '+(d.buffer.byteLength/1e6).toFixed(1)+' Mo')
 }
 worker.postMessage({file,amount:exporting?+$('k9').value/100:0,compat,start,end,prints:compat?track.prints:null,scale:+$('scale').value,motion:$('k7').value/100,sharp:$('k8').value/100,frames:exporting?frames:null})
 }catch(e){fail(e.message)}
}
let start=0,end=0,opening=false,watch,openingTimer,ready=false
function bounds(){
 $('tin').value=start.toFixed(2)+' s';$('tout').value=end.toFixed(2)+' s'
 $('span').textContent='Durée · '+(end-start).toFixed(2)+' s'
 $('seek').min=start;$('seek').max=end
}
function resetTrack(){
 track=frames=null;raw=false;refresh()
 $('ab').disabled=true;$('ab').textContent='Original'
}
for(const id of ['start','end'])$(id).oninput=()=>{
 v.pause();resetTrack()
 const gap=Math.min(.15,v.duration)
 start=Math.min(+$('start').value,end-gap)
 end=Math.max(+$('end').value,start+gap)
 $('start').value=start;$('end').value=end
 bounds();v.currentTime=id==='start'?start:Math.max(start,end-.015)
 message('Passage modifié. Lance l’analyse.')
}
$('analyse').onclick=()=>{resetTrack();v.currentTime=start;run(false)}
$('cancel').onclick=()=>{stop();message(track?'Export annulé.':'Analyse annulée.')}
$('choose').onclick=$('replace').onclick=()=>$('file').click()
$('file').onchange=e=>{
 const f=e.target.files[0];if(!f)return
 focusX=focusY=.5;before=false;file=f;e.target.value='';stop();resetTrack()
 $('empty').hidden=true;$('replace').hidden=false
 openFile()
}
function openFile(){
 page('clip')
 clearTimeout(openingTimer)
 v.pause();opening=true;ready=false
 $('trim').hidden=$('retry').hidden=$('tag').hidden=true
 $('transport').disabled=true
 g.resetTransform();g.clearRect(0,0,cv.width,cv.height)
 if(v.src)URL.revokeObjectURL(v.src)
 $('info').textContent=(file.size/1e6).toFixed(1)+' Mo'
 message('Lecture des métadonnées…')
 v.muted=true;v.src=URL.createObjectURL(file);v.load()
 // Request a decoded frame inside the file selection or retry gesture.
 v.play().catch(()=>{})
 openingTimer=setTimeout(()=>{
  if(!opening)return
  $('retry').hidden=false
  message('Première image indisponible. Relance la lecture ou essaie un MP4 H.264.')
 },8000)
}
$('retry').onclick=openFile
function metadata(){
 if(!opening||ready||!v.videoWidth||!Number.isFinite(v.duration)||v.duration<=0)return
 ready=true
 let w=v.videoWidth,h=v.videoHeight,s=Math.min(1,1080/Math.max(w,h))
 cv.width=Math.round(w*s);cv.height=Math.round(h*s)
 $('info').textContent=w+' × '+h+' · '+v.duration.toFixed(1)+' s'
 start=0;end=v.duration
 for(let id of ['start','end'])$(id).max=end
 $('start').value=0;$('end').value=end;bounds()
 message('Décodage de la première image…')
 if(v.readyState<2&&end>.01)v.currentTime=.001
}
function firstFrame(){
 if(!opening||v.readyState<2)return
 metadata();if(!ready)return
 clearTimeout(openingTimer);opening=false
 v.pause();v.currentTime=0;v.muted=false
 $('retry').hidden=true
 $('transport').disabled=$('trim').hidden=$('tag').hidden=false
 draw();message('Ajuste le passage ou analyse tout le plan.')
}
v.onerror=()=>{
 opening=false;clearTimeout(openingTimer);stop()
 $('retry').hidden=true;$('trim').hidden=true;$('transport').disabled=true
 resetTrack();$('retry').hidden=false
 message('Lecture impossible ('+(v.error?.code||'vidéo')+'). Essaie un MP4 H.264.')
}
v.onloadedmetadata=metadata
v.onloadeddata=v.oncanplay=v.onplaying=v.ondurationchange=firstFrame
v.onseeked=()=>{firstFrame();draw()}
function tick(){
 if(opening)firstFrame()
 else if(!v.paused&&v.currentTime>=end){v.pause();v.currentTime=start}
}
v.ontimeupdate=()=>{tick();if(!v.requestVideoFrameCallback)draw()}
if(v.requestVideoFrameCallback){
 function frame(_,m){tick();draw(m.mediaTime);v.requestVideoFrameCallback(frame)}
 v.requestVideoFrameCallback(frame)
}
$('seek').oninput=e=>{v.pause();v.currentTime=+e.target.value}
$('play').onclick=()=>{if(v.paused){if(v.currentTime>=end-.02)v.currentTime=start;v.play().catch(()=>message('Lecture refusée.'))}else v.pause()}
v.onplay=()=>{$('play').textContent='Ⅱ';$('inspection').hidden=true}
v.onpause=()=>{$('play').textContent='▶';draw()}
$('ab').onclick=()=>{raw=!raw;$('ab').textContent=raw?'Corrigé':'Original';draw()}
$('save').onclick=()=>run(true,$('compat').checked)
$('scale').onchange=$('auto').onchange=refresh
$('reset').onclick=()=>{$('scale').value=1;defaults.forEach((x,i)=>$('k'+i).value=x);$('auto').checked=true;$('adaptive').checked=true;refresh()}
refresh()
if(!window.engineURL&&navigator.serviceWorker)navigator.serviceWorker.register('sw.js').catch(()=>{})
$('update').onclick=async()=>{
 if(window.engineURL||location.protocol==='file:')return alert('Version autonome v007. Mise à jour manuelle.')
 try{
 const response=await fetch('manifest.json?t='+Date.now(),{cache:'no-store'})
 const version=(await response.json()).version
 if(!/^v\d+$/.test(version))throw Error()
 if(+version.slice(1)<=7)return alert('v007 à jour')
 if(confirm(version+' disponible. Le rechargement effacera le plan et le suivi en cours. Continuer ?')){
 const reg=await navigator.serviceWorker?.getRegistration()
 if(reg){navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});await reg.update();alert('Vérification lancée. Si nécessaire, ferme puis rouvre l’atelier.')}
 else location.reload()
 }
 }catch{alert('Version distante inaccessible.')}
}
