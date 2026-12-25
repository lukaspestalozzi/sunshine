import {load,sun,shade,ridge} from './calc.js';let g,q;const ready=load().then(x=>g=x);
onmessage=async({data:m})=>{await ready;if(m.region){q=m.region;return}
if(m.sky){const {day,u,v,mp,lat,lon}=m.sky,sky=[],path=[];let h=0;for(let i=0;i<1440;i++){const s=sun(day+(i-60)*6e4,lat,lon);path.push(s);if(s[1]>-8){const a=ridge(g,u,v,mp,s[0]);sky.push(a[0]);h=a[1]}else sky.push(-9)}return postMessage({sky,path,h,id:m.id})}
const [az,el]=sun(q.day+(m.m-60)*6e4,q.lat,q.lon),o=shade(g,q,az,el+.267,m.r0,m.r1);postMessage({id:m.id,m:m.m,r0:m.r0,o},[o.buffer])};
