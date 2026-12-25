import * as ml from './maplibre-gl.mjs';import {merc,unmerc,mpp} from './calc.js';
const $=i=>document.getElementById(i),P=new URLSearchParams(location.search),T=+(P.get('t')||0),B=+(P.get('b')||0);document.documentElement.style.setProperty('--t',T+'px');document.documentElement.style.setProperty('--b',B+'px');
const DAY=Date.UTC(2026,11,21),STEP=5;let W=innerWidth,H=innerHeight,base,CY,minute=720,on=true,S=null,busy=true;
const f=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const map=new ml.Map({container:'map',center:[7.9091,46.5935],zoom:12,minZoom:8,maxZoom:16.9,dragRotate:false,pitchWithRotate:false,touchPitch:false,attributionControl:false,fadeDuration:0,style:{version:8,sources:{otm:{type:'raster',tileSize:256,maxzoom:17,tiles:['a','b','c'].map(s=>`https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`)}},layers:[{id:'bg',type:'background',paint:{'background-color':'#e1e6eb'}},{id:'otm',type:'raster',source:'otm'}]}});
map.touchZoomRotate.disableRotation();globalThis.map=map;
// ---- work ----
const N=Math.max(2,Math.min(4,(navigator.hardwareConcurrency||4)-2)),ws=Array.from({length:N},()=>{const w=new Worker('worker.js',{type:'module'});w.free=true;w.onmessage=e=>got(w,e.data);w.onerror=e=>$('m1').textContent='Error: '+e.message;return w});
let first=true,id=0,Q=null,done=new Map(),part=null,todo=[],want=0,shades=[];const cv=document.createElement('canvas');cv.width=cv.height=2;
function rest(){const c=map.getCenter(),z=map.getZoom();id++;const [u,v]=merc(c.lat,c.lng);busy=true;draw();
const n=Math.ceil(W/2),rows=Math.ceil(H/2);Q={cols:n,rows,ox:-W/2+1,oy:-CY+1,sc:2**(12-z),u,v,z,lat:c.lat,lon:c.lng,mp:mpp(c.lat,12),day:DAY};done=new Map();part=null;ws.forEach(w=>w.postMessage({region:Q}));sky={u,v,mp:Q.mp,lat:c.lat,lon:c.lng,day:DAY};todo=[];want=performance.now();pump()}
let sky=null;const step=()=>Math.round(minute/STEP)*STEP;
function pump(){for(const w of ws){if(!w.free)continue;let j=null;if(sky){j={sky,id};sky=null}else if(on&&Q&&Q.z>=11&&S){const s=step();if(!done.has(s)&&(!part||part.m!==s)){part={m:s,o:new Uint8Array(Q.cols*Q.rows),left:N};if(!want)want=performance.now();todo=Array.from({length:N},(_,i)=>({id,m:s,r0:Math.floor(Q.rows*i/N),r1:Math.floor(Q.rows*(i+1)/N)}))}
if(todo.length)j=todo.shift();else{let b=1e9,k=-1;for(let m=S.a;m<=S.b;m+=STEP)if(!done.has(m)&&!fly.has(m)&&Math.abs(m-s)<b){b=Math.abs(m-s);k=m}if(k>=0){fly.add(k);j={id,m:k,r0:0,r1:Q.rows,all:1}}}}
if(!j)return;w.free=false;w.job=j;w.postMessage(j)}}
const fly=new Set();
function got(w,d){const j=w.job;w.free=true;if(j.all)fly.delete(j.m);if(d.id===id){if(d.sky){S={sky:d.sky,path:d.path,h:d.h};day();busy=false;fly.clear();draw()}else if(j.all){done.set(d.m,d.o);if(d.m===step())show()}else if(part&&part.m===d.m){part.o.set(d.o,d.r0*Q.cols);if(!--part.left){done.set(d.m,part.o);part=null;if(d.m===step()&&want){if(first)first=false;else shades.push(performance.now()-want);want=0;report()}if(d.m===step())show()}}}pump()}
let shown=null;
function show(){const o=done.get(step());if(!o||!on||shown===o)return;shown=o;if(cv.width!==Q.cols||cv.height!==Q.rows){cv.width=Q.cols;cv.height=Q.rows}const x=cv.getContext('2d'),im=x.createImageData(Q.cols,Q.rows),p=new Uint32Array(im.data.buffer);for(let i=0;i<o.length;i++)if(o[i])p[i]=0x9996643a;x.putImageData(im,0,0);
const k=2**(-Q.z)/512,c=(x,y)=>{const [a,b]=unmerc(Q.u+x*k,Q.v+y*k);return [b,a]},x0=-W/2,y0=-CY,x1=x0+Q.cols*2,y1=y0+Q.rows*2,q=[c(x0,y0),c(x1,y0),c(x1,y1),c(x0,y1)];
const s=map.getSource('shade');if(!s){map.addSource('shade',{type:'canvas',canvas:cv,coordinates:q,animate:false});map.addLayer({id:'shade',type:'raster',source:'shade',paint:{'raster-resampling':'nearest','raster-fade-duration':0}})}else{s.setCoordinates(q);s.play();map.triggerRepaint();requestAnimationFrame(()=>s.pause())}}
// ---- the day at the crosshair ----
function day(){const p=S.path,up=[];for(let i=0;i<1440;i++)if(p[i][1]+.267>0)up.push(i);S.rise=up[0];S.set=up[up.length-1];S.from=S.rise-15;S.to=S.set+15;S.a=Math.ceil(S.rise/STEP)*STEP;S.b=Math.floor(S.set/STEP)*STEP;S.lit=[];let s=-1;for(let i=S.rise;i<=S.set+1;i++){const y=i<=S.set&&p[i][1]+.267>S.sky[i];if(y&&s<0)s=i;if(!y&&s>=0){S.lit.push([s,i]);s=-1}}
S.s=Math.min(3,170/Math.max(...S.sky.slice(S.from,S.to),...p.slice(S.from,S.to).map(e=>e[1])))}
const X=m=>14+(m-S.from)/(S.to-S.from)*(W-28),Y=e=>base-Math.max(0,e)*S.s;
function draw(){$('time').textContent=$('tag').textContent=f(minute);if(!S)return;const p=S.path,line=(a,b)=>{let o='';for(let i=a;;i=Math.min(b,i+3)){o+=(o?'L':'M')+X(i).toFixed(1)+' '+Y(p[i][1]).toFixed(1);if(i>=b)return o}};
if(draw.S!==S||draw.b!==busy){draw.S=S;draw.b=busy;let e='M0 '+Y(S.sky[S.from]).toFixed(1);for(let i=S.from;i<=S.to;i++)e+='L'+X(i).toFixed(1)+' '+Y(S.sky[i]).toFixed(1);e+='L'+W+' '+Y(S.sky[S.to]).toFixed(1);$('edge').setAttribute('d',e);$('edge').setAttribute('stroke-dasharray',busy?'4 4':'none');$('land').setAttribute('d',e+'V'+(H+20)+'H0Z');const t=line(S.rise,S.set);$('halo').setAttribute('d',t);$('track').setAttribute('d',t);const l=busy?'':S.lit.map(q=>line(q[0],q[1])).join('');$('lit1').setAttribute('d',l);$('lit2').setAttribute('d',l);
let h='';for(let q=Math.ceil((S.from+20)/60)*60;q<=S.to-35;q+=60)h+=`<span style="left:${X(q).toFixed(1)}px">${q/60}</span>`;$('hours').innerHTML=h;$('list').textContent=busy?' ':S.lit.length?'Sun '+S.lit.map(q=>f(q[0])+'–'+f(q[1])).join(', '):'No sun on this day'}
const m=minute,q=Math.max(S.from,Math.min(S.to,m)),[az,el]=p[m],night=m<S.rise||m>S.set,l=S.lit.find(a=>m>=a[0]&&m<a[1]),n=S.lit.find(a=>a[0]>m),x=X(q),y=Y(el),col=busy?'#e1e6eb':night?'#0e1b2c':l?'#ffc400':'#fff';
$('head').textContent=busy?'Sun …':night?(m<S.rise?'Night until '+f(S.rise):'Night'):!S.lit.length?'In shade all day':l?'In the sun until '+f(l[1]):n?'In shade until '+f(n[0]):'In shade until sunset';
$('disc').setAttribute('transform',`translate(${x} ${y})`);$('disc').setAttribute('fill',col);$('disc').setAttribute('stroke-dasharray',l||night?'none':'3 3');$('needle').setAttribute('d',`M${x} ${y+10}V${base}`);$('grab').style.transform=`translate(${x}px,${y}px)`;
$('tag').style.transform=`translate(${Math.max(6,Math.min(W-70,x-32))}px,${Math.min(y-10,Y(S.sky[q]))-34}px)`;
const a=az*Math.PI/180,s=Math.sin(a),c=-Math.cos(a),cx=W/2;$('cr').setAttribute('transform',`translate(${cx} ${CY})`);const bd=night?'':`M${cx+11*s} ${CY+11*c}L${cx+80*s} ${CY+80*c}`;$('bl').setAttribute('d',bd);$('bi').setAttribute('d',bd);$('bi').setAttribute('stroke-dasharray',l?'none':'5 5');$('bs').setAttribute('cx',cx+88*s);$('bs').setAttribute('cy',CY+88*c);$('bs').setAttribute('fill',col);$('bs').style.display=night?'none':''}
function size(){W=innerWidth;H=innerHeight;base=H-144-B;CY=Math.round(H*.41);map.setPadding({top:0,left:0,right:0,bottom:H-2*CY})}
// ---- input ----
let raf=0;const setM=m=>{minute=m;if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw();if(done.has(step()))show();else pump()})};
const drag=(el,tap)=>{let on=false;el.addEventListener('pointerdown',e=>{if(!S||e.target.closest('button'))return;on=true;el.setPointerCapture(e.pointerId);act(1);if(tap)go(e)});const go=e=>setM(Math.max(S.a,Math.min(S.b,Math.round((S.from+(e.clientX-14)/(W-28)*(S.to-S.from))/STEP)*STEP)));el.addEventListener('pointermove',e=>on&&go(e));const end=()=>{if(on){on=false;act(-1)}};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)};
drag($('grab'));drag($('low'),true);$('now').onclick=()=>setM(720);
$('shade').onclick=()=>{on=!on;$('shade').classList.toggle('on',on);if(map.getLayer('shade'))map.setLayoutProperty('shade','visibility',on?'visible':'none');if(on){shown=null;if(done.has(step()))show();else pump()}};
// ---- how it runs: gaps between frames while a finger moves something ----
let acts=0,moving=false,last=0,gaps=[],longest=0;const act=d=>{acts+=d;last=0};
const tick=t=>{if(acts>0||moving){if(last){const g=t-last;gaps.push(g);if(g>longest)longest=g}last=t}else{if(last)report();last=0}requestAnimationFrame(tick)};requestAnimationFrame(tick);
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
function report(){const g=gaps.length?`${Math.round(1000/(gaps.reduce((a,b)=>a+b)/gaps.length))} fps, gap ${Math.round(longest)} ms`:'Move the map, drag the sun';$('m1').textContent=g+(shades.length?` · shade ${Math.round(med(shades))} ms`:'')}
$('info').onclick=()=>{gaps=[];longest=0;shades=[];report()};globalThis.stats=()=>({gaps,longest,shades,done:done.size,S,busy,minute});
map.on('movestart',()=>{moving=true;last=0});map.on('moveend',()=>{moving=false;rest()});
size();map.once('load',()=>rest());let rz=0;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>{size();shown=null;rest()},150)});
