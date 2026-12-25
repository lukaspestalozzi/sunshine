// shared by the page and its workers
export const G=[{w:2553,h:2855,x0:1093632,y0:739545,z:12},{w:2400,h:2400,x0:546124,y0:369340,z:11},{w:2600,h:2600,x0:272361,y0:183970,z:10}];
export const load=()=>Promise.all(['m12','m11','m10'].map(async n=>new Uint16Array(await(await fetch(n+'.bin')).arrayBuffer())));
const R=6371000,C=.87/(2*R),r=Math.PI/180;
export const merc=(lat,lon)=>[(lon+180)/360,(1-Math.log(Math.tan(lat*r)+1/Math.cos(lat*r))/Math.PI)/2];
export const unmerc=(u,v)=>[Math.atan(Math.sinh(Math.PI*(1-2*v)))/r,u*360-180];
export const mpp=(lat,z)=>2*Math.PI*R*Math.cos(lat*r)/(512*2**z);
// ms: UTC; returns [azimuth, apparent elevation] in degrees
export function sun(ms,lat,lon){const c=(ms-946728000000)/864e5/36525,L=(280.46646+c*(36000.76983+c*.0003032))%360,M=357.52911+c*(35999.05029-.0001537*c),e=.016708634-c*(.000042037+.0000001267*c);
const K=Math.sin(r*M)*(1.914602-c*(.004817+.000014*c))+Math.sin(2*r*M)*(.019993-.000101*c)+Math.sin(3*r*M)*.000289,o=125.04-1934.136*c,la=L+K-.00569-.00478*Math.sin(r*o),ep=23+(26+(21.448-c*(46.815+c*(.00059-c*.001813)))/60)/60+.00256*Math.cos(r*o);
const de=Math.asin(Math.sin(r*ep)*Math.sin(r*la)),y=Math.tan(r*ep/2)**2,q=4/r*(y*Math.sin(2*r*L)-2*e*Math.sin(r*M)+4*e*y*Math.sin(r*M)*Math.cos(2*r*L)-.5*y*y*Math.sin(4*r*L)-1.25*e*e*Math.sin(2*r*M));
const m=(ms%864e5)/6e4,ha=r*(((m+q+4*lon)%1440)/4-180),p=r*lat,h=Math.asin(Math.sin(p)*Math.sin(de)+Math.cos(p)*Math.cos(de)*Math.cos(ha)),az=(Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(p)-Math.tan(de)*Math.cos(p))/r+180)%360,hd=h/r;
return [az,hd+(hd>-1?1.02/Math.tan(r*(hd+10.3/(hd+5.11)))/60:0)]}
function bil(a,w,x,y){const xi=x|0,yi=y|0,p=yi*w+xi,f=x-xi,g=y-yi;return (a[p]*(1-f)+a[p+1]*f)*(1-g)+(a[p+w]*(1-f)+a[p+w+1]*f)*g}
const END=[6000,25000,60000];
// highest terrain angle from (u,v) towards an azimuth, in degrees
export function ridge(g,u,v,mp,az){const sx=Math.sin(az*r),sy=-Math.cos(az*r),X=u*2097152-.5,Y=v*2097152-.5,h0=bil(g[0],G[0].w,X-G[0].x0,Y-G[0].y0)/10-1000;let best=-1,d=mp;
for(let l=0;l<3;l++){const s=G[l],k=1<<l,st=mp*k;for(;d<END[l];d+=st){const x=(u*2097152)/k-.5-s.x0+sx*d/st,y=(v*2097152)/k-.5-s.y0+sy*d/st;if(x<0||y<0||x>=s.w-1||y>=s.h-1)break;const t=(bil(g[l],s.w,x,y)/10-1000-h0-d*d*C)/d;if(t>best)best=t}}return [Math.atan(best)/r,h0]}
// rows r0..r1 of cells of 2 pt; 1 = shade
export function shade(g,q,az,el,r0,r1){const n=q.cols,o=new Uint8Array(n*(r1-r0)),tan=Math.tan(el*r)*10,mp=q.mp,sx=Math.sin(az*r),sy=-Math.cos(az*r),c=C*10,A=q.u*2097152,B=q.v*2097152,s0=G[0];
if(el<=0)return o.fill(1);
for(let j=r0;j<r1;j++)for(let i=0;i<n;i++){const ox=(q.ox+i*2)*q.sc,oy=(q.oy+j*2)*q.sc,hx=A+ox-.5-s0.x0,hy=B+oy-.5-s0.y0;if(hx<0||hy<0||hx>=s0.w-1||hy>=s0.h-1)continue;const h0=bil(g[0],s0.w,hx,hy);if(h0<100)continue;let d=mp;
o:for(let l=0;l<3;l++){const s=G[l],a=g[l],w=s.w,h=s.h,k=1<<l,st=mp*k,end=END[l];let x=(A+ox)/k-.5-s.x0+sx*(d/st),y=(B+oy)/k-.5-s.y0+sy*(d/st);
for(;d<end;d+=st,x+=sx,y+=sy){const z=h0+d*tan+d*d*c;if(z>58100)break o;const xi=x|0,yi=y|0;if(xi<0||yi<0||xi>=w-1||yi>=h-1)break;const p=yi*w+xi,f=x-xi,e=y-yi;if((a[p]*(1-f)+a[p+1]*f)*(1-e)+(a[p+w]*(1-f)+a[p+w+1]*f)*e>z){o[(j-r0)*n+i]=1;break o}}}}
return o}
