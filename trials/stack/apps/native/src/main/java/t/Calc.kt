package t
import android.content.res.AssetManager
import java.nio.*
import kotlin.math.*
class Grid(val w:Int,val h:Int,val x0:Int,val y0:Int,val a:ShortArray)
class Region(val cols:Int,val rows:Int,val ox:Double,val oy:Double,val sc:Double,val u:Double,val v:Double,val z:Double,val lat:Double,val lon:Double,val mp:Double,val day:Long)
object Calc{
  const val R=6371000.0;const val C=.87/(2*R);const val D=PI/180;private val END=doubleArrayOf(6000.0,25000.0,60000.0)
  fun load(m:AssetManager)=listOf(Triple("m12",2553 to 2855,1093632 to 739545),Triple("m11",2400 to 2400,546124 to 369340),Triple("m10",2600 to 2600,272361 to 183970)).map{(n,s,o)->
    val b=ByteBuffer.wrap(m.open("$n.bin").use{it.readBytes()}).order(ByteOrder.LITTLE_ENDIAN);val a=ShortArray(b.remaining()/2);b.asShortBuffer().get(a);Grid(s.first,s.second,o.first,o.second,a)}
  fun mercU(lon:Double)=(lon+180)/360
  fun mercV(lat:Double)=(1-ln(tan(lat*D)+1/cos(lat*D))/PI)/2
  fun lat(v:Double)=atan(sinh(PI*(1-2*v)))/D
  fun mpp(lat:Double,z:Double)=2*PI*R*cos(lat*D)/(512*2.0.pow(z))
  fun sun(ms:Long,lat:Double,lon:Double):DoubleArray{val c=(ms-946728000000L)/864e5/36525;val l=(280.46646+c*(36000.76983+c*.0003032))%360;val m=357.52911+c*(35999.05029-.0001537*c);val e=.016708634-c*(.000042037+.0000001267*c)
    val k=sin(D*m)*(1.914602-c*(.004817+.000014*c))+sin(2*D*m)*(.019993-.000101*c)+sin(3*D*m)*.000289;val o=125.04-1934.136*c;val la=l+k-.00569-.00478*sin(D*o);val ep=23+(26+(21.448-c*(46.815+c*(.00059-c*.001813)))/60)/60+.00256*cos(D*o)
    val de=asin(sin(D*ep)*sin(D*la));val y=tan(D*ep/2).pow(2);val q=4/D*(y*sin(2*D*l)-2*e*sin(D*m)+4*e*y*sin(D*m)*cos(2*D*l)-.5*y*y*sin(4*D*l)-1.25*e*e*sin(2*D*m))
    val t=(ms%86400000L)/6e4;val ha=D*(((t+q+4*lon)%1440)/4-180);val p=D*lat;val h=asin(sin(p)*sin(de)+cos(p)*cos(de)*cos(ha));val az=(atan2(sin(ha),cos(ha)*sin(p)-tan(de)*cos(p))/D+180)%360;val hd=h/D
    return doubleArrayOf(az,hd+(if(hd>-1)1.02/tan(D*(hd+10.3/(hd+5.11)))/60 else 0.0))}
  @Suppress("NOTHING_TO_INLINE") private inline fun g(a:ShortArray,p:Int)=(a[p].toInt() and 0xFFFF).toDouble()
  private fun bil(a:ShortArray,w:Int,x:Double,y:Double):Double{val xi=x.toInt();val yi=y.toInt();val p=yi*w+xi;val f=x-xi;val e=y-yi;return (g(a,p)*(1-f)+g(a,p+1)*f)*(1-e)+(g(a,p+w)*(1-f)+g(a,p+w+1)*f)*e}
  fun ridge(gs:List<Grid>,u:Double,v:Double,mp:Double,az:Double):Double{val sx=sin(az*D);val sy=-cos(az*D);val s0=gs[0];val hx=u*2097152-.5-s0.x0;val hy=v*2097152-.5-s0.y0;if(hx<0||hy<0||hx>=s0.w-1||hy>=s0.h-1)return 0.0;val h0=bil(s0.a,s0.w,hx,hy)/10-1000;var best=-1.0;var d=mp
    for(l in 0..2){val s=gs[l];val k=1 shl l;val st=mp*k;while(d<END[l]){val x=u*2097152/k-.5-s.x0+sx*d/st;val y=v*2097152/k-.5-s.y0+sy*d/st;if(x<0||y<0||x>=s.w-1||y>=s.h-1)break;val t=(bil(s.a,s.w,x,y)/10-1000-h0-d*d*C)/d;if(t>best)best=t;d+=st}};return atan(best)/D}
  fun shade(gs:List<Grid>,q:Region,az:Double,el:Double,r0:Int,r1:Int,o:ByteArray){val n=q.cols;val tn=tan(el*D)*10;val mp=q.mp;val sx=sin(az*D);val sy=-cos(az*D);val c=C*10;val aa=q.u*2097152;val bb=q.v*2097152;val s0=gs[0]
    if(el<=0){java.util.Arrays.fill(o,r0*n,r1*n,1);return}
    for(j in r0 until r1)for(i in 0 until n){val ox=(q.ox+i*2)*q.sc;val oy=(q.oy+j*2)*q.sc;val hx=aa+ox-.5-s0.x0;val hy=bb+oy-.5-s0.y0;if(hx<0||hy<0||hx>=s0.w-1||hy>=s0.h-1)continue;val h0=bil(s0.a,s0.w,hx,hy);if(h0<100)continue;var d=mp
      ray@for(l in 0..2){val s=gs[l];val a=s.a;val w=s.w;val h=s.h;val k=1 shl l;val st=mp*k;val end=END[l];var x=(aa+ox)/k-.5-s.x0+sx*(d/st);var y=(bb+oy)/k-.5-s.y0+sy*(d/st)
        while(d<end){val z=h0+d*tn+d*d*c;if(z>58100)break@ray;val xi=x.toInt();val yi=y.toInt();if(xi<0||yi<0||xi>=w-1||yi>=h-1)break;val p=yi*w+xi;val f=x-xi;val e=y-yi
          if((g(a,p)*(1-f)+g(a,p+1)*f)*(1-e)+(g(a,p+w)*(1-f)+g(a,p+w+1)*f)*e>z){o[j*n+i]=1;break@ray};d+=st;x+=sx;y+=sy}}}}
}
