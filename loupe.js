const lens=document.getElementById('lens'),lc=lens.getContext('2d',{willReadFrequently:true})
const tile=document.createElement('canvas'),tc=tile.getContext('2d',{willReadFrequently:true})
let focusX=.5,focusY=.5,zoom=2,before=false,drag=null,spanX,spanY
function preview(i){
 const [_,a,b,x,y,flow]=frames[i],{W,H}=track
 const w=Math.min(1024/zoom,Math.max(1,Math.floor(W/zoom)),Math.floor(H*1.8)),h=Math.round(w/1.8)
 spanX=w/W;spanY=h/H
 const left=Math.max(0,Math.min(W-w,Math.round(focusX*W-w/2)))
 const top=Math.max(0,Math.min(H-h,Math.round(focusY*H-h/2)))
 focusX=(left+w/2)/W;focusY=(top+h/2)/H
 // Include a filter margin and align the local flow grid to the full frame.
 const ox=Math.max(0,Math.floor((left-6)/16)*16),oy=Math.max(0,top-6)
 const tw=Math.min(W-ox,left+w+22-ox),th=Math.min(H-oy,top+h+6-oy)
 if(tile.width!==tw||tile.height!==th){tile.width=tw;tile.height=th}
 tc.resetTransform();tc.fillStyle='black';tc.fillRect(0,0,tw,th)
 tc.setTransform(a,b,-b,a,W/2+x-ox,H/2+y-oy)
 tc.drawImage(v,-W/2,-H/2,W,H)
 const [u,r,c,d]=flow,X=ox+tw/2-W/2,Y=oy+th/2-H/2
 if(!before&&!snapshot)enhance(tc,tw,th,1,[u+c*X-d*Y,r+d*X+c*Y,c,d],$('k7').value/100*frames[i][6],$('k8').value/100)
 if(!before&&snapshot)lc.drawImage(snapshot,left,top,w,h,0,0,lens.width,lens.height)
 else lc.drawImage(tile,left-ox,top-oy,w,h,0,0,lens.width,lens.height)
 $('magnify').textContent='×'+(W/w).toFixed(1)
 $('compare').textContent=before?'Afficher après':'Afficher avant'
 $('state').textContent=before?'Avant':'Après'
}
function moveLens(e){
 if(!drag)return
 const rect=lens.getBoundingClientRect()
 focusX=drag.x-(e.clientX-drag.px)*spanX/rect.width
 focusY=drag.y-(e.clientY-drag.py)*spanY/rect.height
 draw()
}
lens.onpointerdown=e=>{lens.setPointerCapture(e.pointerId);drag={px:e.clientX,py:e.clientY,x:focusX,y:focusY}}
lens.onpointermove=moveLens
lens.onlostpointercapture=()=>drag=null
document.getElementById('magnify').onclick=()=>{zoom=zoom===2?4:zoom===4?8:2;draw()}
document.getElementById('compare').onclick=()=>{before=!before;draw()}
