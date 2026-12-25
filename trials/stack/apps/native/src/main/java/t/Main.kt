package t
import android.graphics.*
import android.os.*
import android.view.Choreographer
import androidx.activity.*
import androidx.activity.compose.setContent
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.viewinterop.AndroidView
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.*
import org.maplibre.android.geometry.*
import org.maplibre.android.maps.*
import org.maplibre.android.style.layers.*
import org.maplibre.android.style.sources.ImageSource
import java.util.concurrent.*
import kotlin.math.*
val Ink=Color(0xFF14202B);val Slate=Color(0xFF4A5866);val Sun=Color(0xFFFFC400);val AHN=FontFamily(Font(R.font.ahn400,FontWeight.Normal),Font(R.font.ahn600,FontWeight.SemiBold))
fun ts(s:Int,l:Int,c:Color=Ink,w:FontWeight=FontWeight.Normal)=TextStyle(color=c,fontFamily=AHN,fontSize=s.sp,lineHeight=l.sp,fontWeight=w,fontFeatureSettings="tnum")
fun hm(m:Int)="%02d:%02d".format(m/60,m%60)
class Day(val path:List<DoubleArray>,val sky:DoubleArray){val rise:Int;val set:Int;val from:Int;val to:Int;val a:Int;val b:Int;val lit=ArrayList<IntRange>();val top:Double
  init{val up=(0..1439).filter{path[it][1]+.267>0};rise=up.first();set=up.last();from=rise-15;to=set+15;a=(rise+4)/5*5;b=set/5*5;var s=-1;for(i in rise..set+1){val y=i<=set&&path[i][1]+.267>sky[i];if(y&&s<0)s=i;if(!y&&s>=0){lit.add(s until i);s=-1}};top=max((from until to).maxOf{sky[it]},(from until to).maxOf{path[it][1]})}}
class Model(val act:ComponentActivity){
  val n=(Runtime.getRuntime().availableProcessors()-2).coerceIn(2,4);val main=Handler(Looper.getMainLooper())
  val pool=Executors.newFixedThreadPool(n){r->Thread{Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);r.run()}}
  val grids=FutureTask{Calc.load(act.assets)}.also{pool.execute(it)}
  var minute by mutableIntStateOf(720);var on by mutableStateOf(true);var busy by mutableStateOf(true);var day by mutableStateOf<Day?>(null);var line by mutableStateOf("Move the map, drag the sun")
  var map:MapLibreMap?=null;var w=0f;var h=0f;var cy=0f;var id=0;var q:Region?=null;val done=HashMap<Int,ByteArray>();val fly=HashSet<Int>();var free=n;var part=-1;var partO:ByteArray?=null;var left=0;val todo=ArrayDeque<IntArray>();var want=0L;var first=true;var shown:ByteArray?=null
  val shades=ArrayList<Double>();val day0=1797811200000L
  fun step()=(minute/5.0).roundToInt()*5
  fun rest(){val m=map?:return;val d=act.resources.displayMetrics.density;val c=m.projection.fromScreenLocation(PointF(w*d/2,cy*d));val z=m.cameraPosition.zoom;id++;busy=true
    val u=Calc.mercU(c.longitude);val v=Calc.mercV(c.latitude);val r=Region(ceil(w/2).toInt(),ceil(h/2).toInt(),-w/2+1.0,-cy+1.0,2.0.pow(12-z),u,v,z,c.latitude,c.longitude,Calc.mpp(c.latitude,12.0),day0);q=r;done.clear();fly.clear();part=-1;todo.clear();want=SystemClock.elapsedRealtimeNanos();val my=id
    pool.execute{val g=grids.get();val p=(0..1439).map{Calc.sun(day0+(it-60)*60000L,c.latitude,c.longitude)};val s=DoubleArray(1440){if(p[it][1]>-8)Calc.ridge(g,u,v,r.mp,p[it][0])else -9.0};val dd=Day(p,s);main.post{if(my==id){day=dd;busy=false;pump()}}}}
  fun pump(){val r=q?:return;val dd=day?:return;if(!on||r.z<11||busy)return
    while(free>0){val s=step();if(s !in done&&part!=s){part=s;partO=ByteArray(r.cols*r.rows);left=n;if(want==0L)want=SystemClock.elapsedRealtimeNanos();todo.clear();for(i in 0 until n)todo.add(intArrayOf(s,r.rows*i/n,r.rows*(i+1)/n))}
      val my=id
      if(todo.isNotEmpty()){val j=todo.removeFirst();val o=partO!!;free--;pool.execute{val a=r.day+(j[0]-60)*60000L;val p=Calc.sun(a,r.lat,r.lon);if(my==id)Calc.shade(grids.get(),r,p[0],p[1]+.267,j[1],j[2],o);main.post{free++;if(my==id&&part==j[0]&&o===partO&&--left==0){done[j[0]]=o;part=-1;if(step()==j[0]){show();if(want!=0L){if(first)first=false else shades.add((SystemClock.elapsedRealtimeNanos()-want)/1e6);want=0;report()}}};pump()}}}
      else{val k=(dd.a..dd.b step 5).filter{it !in done&&it !in fly}.minByOrNull{abs(it-s)}?:return;fly.add(k);free--;pool.execute{val o=ByteArray(r.cols*r.rows);val p=Calc.sun(r.day+(k-60)*60000L,r.lat,r.lon);if(my==id)Calc.shade(grids.get(),r,p[0],p[1]+.267,0,r.rows,o);main.post{free++;if(my==id){fly.remove(k);done[k]=o;if(k==step())show()};pump()}}}}}
  fun show(){val o=done[step()]?:return;val r=q?:return;val s=map?.style?:return;if(!on||o===shown)return;shown=o;val px=IntArray(o.size){if(o[it].toInt()!=0)0x993A6496.toInt() else 0};val b=Bitmap.createBitmap(px,r.cols,r.rows,Bitmap.Config.ARGB_8888)
    val k=2.0.pow(-r.z)/512;fun c(x:Double,y:Double)=LatLng(Calc.lat(r.v+y*k),(r.u+x*k)*360-180)
    val x0=-w/2.0;val y0=-cy.toDouble();val x1=x0+r.cols*2;val y1=y0+r.rows*2;val quad=LatLngQuad(c(x0,y0),c(x1,y0),c(x1,y1),c(x0,y1))
    val i=s.getSourceAs<ImageSource>("shade");if(i==null){s.addSource(ImageSource("shade",quad,b));s.addLayer(RasterLayer("shade","shade").withProperties(PropertyFactory.rasterResampling(Property.RASTER_RESAMPLING_NEAREST),PropertyFactory.rasterFadeDuration(0f)))}else{i.setCoordinates(quad);i.setImage(b)}}
  fun set(m:Int){val d=day?:return;val k=m.coerceIn(d.a,d.b);if(k==minute)return;minute=k;if(step() in done)show()else pump()}
  fun toggle(){on=!on;map?.style?.getLayer("shade")?.setProperties(PropertyFactory.visibility(if(on)Property.VISIBLE else Property.NONE));if(on){shown=null;if(step() in done)show()else pump()}}
  // gaps between frames while a finger moves something
  var acts=0;var moving=false;var last=0L;var sum=0.0;var cnt=0;var longest=0.0
  val tick=object:Choreographer.FrameCallback{override fun doFrame(t:Long){if(acts>0||moving){if(last!=0L){val g=(t-last)/1e6;sum+=g;cnt++;if(g>longest)longest=g};last=t}else{if(last!=0L)report();last=0};Choreographer.getInstance().postFrameCallback(this)}}
  fun act(d:Int){acts+=d;last=0}
  fun report(){line=(if(cnt>0)"${(1000/(sum/cnt)).roundToInt()} fps, gap ${longest.roundToInt()} ms" else "Move the map, drag the sun")+(if(shades.isNotEmpty())" · shade ${shades.sorted()[shades.size/2].roundToInt()} ms" else "")}
  fun reset(){sum=0.0;cnt=0;longest=0.0;shades.clear();report()}
}
class Main:ComponentActivity(){
  lateinit var mv:MapView
  override fun onCreate(s:Bundle?){enableEdgeToEdge(SystemBarStyle.light(0,0),SystemBarStyle.light(0,0));super.onCreate(s);MapLibre.getInstance(this);val m=Model(this);mv=MapView(this,MapLibreMapOptions.createFromAttributes(this).textureMode(intent.getBooleanExtra("tex",false)).logoEnabled(false).attributionEnabled(false).compassEnabled(false).rotateGesturesEnabled(false).tiltGesturesEnabled(false).minZoomPreference(8.0).maxZoomPreference(16.9));mv.onCreate(s);Choreographer.getInstance().postFrameCallback(m.tick);setContentView(object:android.widget.FrameLayout(this){override fun gatherTransparentRegion(r:android.graphics.Region?):Boolean{r?.setEmpty();return true}}.apply{addView(mv);addView(ComposeView(context).apply{setContent{Screen(m,mv)}})})}
  override fun onStart(){super.onStart();mv.onStart()};override fun onResume(){super.onResume();mv.onResume()};override fun onPause(){mv.onPause();super.onPause()};override fun onStop(){mv.onStop();super.onStop()};override fun onDestroy(){mv.onDestroy();super.onDestroy()}
}
const val STYLE="""{"version":8,"sources":{"otm":{"type":"raster","tileSize":256,"maxzoom":17,"tiles":["https://a.tile.opentopomap.org/{z}/{x}/{y}.png","https://b.tile.opentopomap.org/{z}/{x}/{y}.png","https://c.tile.opentopomap.org/{z}/{x}/{y}.png"]}},"layers":[{"id":"bg","type":"background","paint":{"background-color":"#e1e6eb"}},{"id":"otm","type":"raster","source":"otm","paint":{"raster-fade-duration":0}}]}"""
@Composable fun Screen(m:Model,mv:MapView)=BoxWithConstraints(Modifier.fillMaxSize()){val bars=WindowInsets.systemBars.union(WindowInsets.displayCutout).asPaddingValues();val top=bars.calculateTopPadding();val bot=bars.calculateBottomPadding();val W=maxWidth.value;val H=maxHeight.value;val base=H-144-bot.value;val CY=(H*.41f).roundToInt().toFloat();val den=LocalDensity.current
  LaunchedEffect(W,H){m.w=W;m.h=H;m.cy=CY;val pb=((H-2*CY)*den.density).toDouble()
    mv.getMapAsync{map->val fresh=m.map==null;m.map=map;if(fresh){map.setStyle(Style.Builder().fromJson(m.act.intent.getStringExtra("tiles")?.let{t->STYLE.replace(Regex("https://[abc].tile.opentopomap.org"),t)}?:STYLE)){map.moveCamera(CameraUpdateFactory.newCameraPosition(CameraPosition.Builder().target(LatLng(46.5935,7.9091)).zoom(12.0).padding(0.0,0.0,0.0,pb).build()));map.addOnCameraMoveStartedListener{m.moving=true;m.last=0};map.addOnCameraIdleListener{if(m.moving||m.q==null){m.moving=false;m.rest()}};if(m.q==null)m.rest()}}else{map.moveCamera(CameraUpdateFactory.paddingTo(0.0,0.0,0.0,pb));m.shown=null;m.rest()}}}
  val d=m.day;val sc=if(d==null)3.0 else min(3.0,170/d.top);fun x(q:Double)=if(d==null)0f else (14+(q-d.from)/(d.to-d.from)*(W-28)).toFloat()
  fun y(e:Double)=(base-max(0.0,e)*sc).toFloat()
  if(d!=null){
    val land=remember(d,W,H){Path().apply{moveTo(0f,y(d.sky[d.from]));for(i in d.from..d.to)lineTo(x(i.toDouble()),y(d.sky[i]));lineTo(W,y(d.sky[d.to]));lineTo(W,H+20);lineTo(0f,H+20);close()}};val edge=remember(d,W,H){Path().apply{moveTo(0f,y(d.sky[d.from]));for(i in d.from..d.to)lineTo(x(i.toDouble()),y(d.sky[i]));lineTo(W,y(d.sky[d.to]))}}
    fun seg(a:Int,b:Int)=Path().apply{var i=a;moveTo(x(i.toDouble()),y(d.path[i][1]));while(i<b){i=min(b,i+3);lineTo(x(i.toDouble()),y(d.path[i][1]))}}
    val track=remember(d,W,H){seg(d.rise,d.set)};val lit=remember(d,W,H){d.lit.map{seg(it.first,it.last+1)}}
    val sh=remember(den.density){Paint().asFrameworkPaint().apply{isAntiAlias=true;color=-1;setShadowLayer(3f,0f,-1f,0x5914202B)}}
    Canvas(Modifier.fillMaxSize()){val now=m.minute;val busy=m.busy;scale(density,density,Offset.Zero){drawIntoCanvas{it.nativeCanvas.drawPath(land.asAndroidPath(),sh)}
      val r=StrokeCap.Round;val dash={a:Float,b:Float->PathEffect.dashPathEffect(floatArrayOf(a,b))};drawPath(edge,Ink,alpha=.6f,style=Stroke(1.2f,pathEffect=if(busy)dash(4f,4f)else null));drawPath(track,Color.White,alpha=.8f,style=Stroke(5f,cap=r));drawPath(track,Slate,style=Stroke(1.5f,cap=r,pathEffect=dash(1f,5f)))
      if(!busy){lit.forEach{drawPath(it,Ink,style=Stroke(6.5f,cap=r))};lit.forEach{drawPath(it,Sun,style=Stroke(4f,cap=r))}}
      val (az,el)=d.path[now];val night=now<d.rise||now>d.set;val sunny=d.lit.any{now in it};val col=if(busy)Color(0xFFE1E6EB)else if(night)Color(0xFF0E1B2C)else if(sunny)Sun else Color.White;val sx=x(now.coerceIn(d.from,d.to).toDouble());val sy=y(el);drawLine(Ink,Offset(sx,sy+10),Offset(sx,base),1.2f);drawCircle(col,10f,Offset(sx,sy));drawCircle(Ink,10f,Offset(sx,sy),style=Stroke(1.8f,pathEffect=if(sunny||night)null else dash(3f,3f)))
      val a=az*PI/180;val s=sin(a).toFloat();val c=-cos(a).toFloat();val o=Offset(W/2,CY);if(!night){val p=o+Offset(11*s,11*c);val e=o+Offset(80*s,80*c);drawLine(Color.White,p,e,5f,r);drawLine(Ink,p,e,1.8f,r,if(sunny)null else dash(5f,5f));val b=o+Offset(88*s,88*c);drawCircle(col,8f,b);drawCircle(Ink,8f,b,style=Stroke(1.8f))}
      drawCircle(Color.White,9f,o,style=Stroke(5f));drawCircle(Ink,9f,o,style=Stroke(1.8f));drawCircle(Ink,2f,o)}}
    fun Modifier.drag(tap:Boolean)=this.pointerInput(d,W){awaitEachGesture{val e=awaitFirstDown();val at={px:Float->(d.from+(px-14)/(W-28)*(d.to-d.from)).let{(it/5).roundToInt()*5}};var px=if(tap)e.position.x/density else x(m.minute.toDouble());m.act(1);if(tap)m.set(at(px));e.consume();while(true){val c=awaitPointerEvent().changes.first();if(!c.pressed)break;px+=c.positionChange().x/density;c.consume();m.set(at(px))};m.act(-1)}}
    Box(Modifier.align(Alignment.BottomStart).fillMaxWidth().height(144.dp+bot).drag(true)){
      for(q in ((d.from+20+59)/60*60)..(d.to-35) step 60)BasicText("${q/60}",Modifier.offset(x=(x(q.toDouble())-20).dp,y=4.dp).width(40.dp),ts(14,20,Slate).copy(textAlign=androidx.compose.ui.text.style.TextAlign.Center))
      val now=m.minute;val l=d.lit.find{now in it};val nx=d.lit.find{it.first>now};val head=if(m.busy)"Sun …" else if(now<d.rise)"Night until ${hm(d.rise)}" else if(now>d.set)"Night" else if(d.lit.isEmpty())"In shade all day" else if(l!=null)"In the sun until ${hm(l.last+1)}" else if(nx!=null)"In shade until ${hm(nx.first)}" else "In shade until sunset"
      BasicText(head,Modifier.offset(20.dp,28.dp),ts(20,26,Ink,FontWeight.SemiBold));BasicText(if(m.busy)" " else if(d.lit.isEmpty())"No sun on this day" else "Sun "+d.lit.joinToString{"${hm(it.first)}–${hm(it.last+1)}"},Modifier.offset(20.dp,54.dp),ts(15,20,Slate))
      Row(Modifier.offset(y=78.dp).padding(horizontal=12.dp).fillMaxWidth().height(48.dp),Arrangement.SpaceBetween,Alignment.CenterVertically){BasicText("Mon 21 Dec",Modifier.padding(8.dp),ts(16,22));BasicText(hm(now),Modifier.padding(8.dp),ts(16,22));BasicText("Noon",Modifier.clickable{m.set(720)}.padding(8.dp),ts(16,22))}}
    Box(Modifier.offset{IntOffset(((x(m.minute.toDouble())-28)*density).roundToInt(),((y(d.path[m.minute][1])-28)*density).roundToInt())}.size(56.dp).semantics{contentDescription="Time of day"}.drag(false))
    val tg={val sx=x(m.minute.toDouble());val sy=min(y(d.path[m.minute][1])-10,y(d.sky[m.minute]))-34;IntOffset(((sx-32).coerceIn(6f,W-70)*den.density).roundToInt(),(sy*den.density).roundToInt())}
    BasicText(hm(m.minute),Modifier.offset{tg()}.shadow(2.dp,RoundedCornerShape(12.dp)).background(Color.White,RoundedCornerShape(12.dp)).padding(horizontal=8.dp),ts(18,24,Ink,FontWeight.SemiBold))}
  Column(Modifier.padding(start=12.dp,top=top+12.dp,end=72.dp).shadow(2.dp,RoundedCornerShape(20.dp)).background(Color.White,RoundedCornerShape(20.dp)).clickable{m.reset()}.padding(16.dp,8.dp)){BasicText(m.line,style=ts(14,20));BasicText("© OpenStreetMap, OpenTopoMap, Mapterhorn",style=ts(12,17,Slate))}
  Box(Modifier.align(Alignment.TopEnd).padding(top=top+12.dp,end=12.dp).size(48.dp).shadow(2.dp,CircleShape).background(if(m.on)Color(0xFFFFF0B8)else Color.White,CircleShape).clickable{m.toggle()}.semantics{contentDescription="Sun and shade"},Alignment.Center){Canvas(Modifier.size(24.dp)){scale(density,density,Offset.Zero){drawCircle(Sun,3.5f,Offset(17f,7f));drawCircle(Ink,3.5f,Offset(17f,7f),style=Stroke(1.5f));val p=Path().apply{moveTo(2f,20f);lineTo(9f,8f);lineTo(13f,15f);lineTo(15f,12f);lineTo(22f,20f);close()};drawPath(p,Color(0xFF3A6496));drawPath(p,Ink,style=Stroke(1.5f,join=StrokeJoin.Round))}}}
}
