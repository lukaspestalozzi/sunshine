package t
import android.graphics.Color
import android.os.Bundle
import android.webkit.*
import androidx.activity.*
import androidx.core.view.*
import androidx.webkit.WebViewAssetLoader
class Main:ComponentActivity(){
  override fun onCreate(s:Bundle?){enableEdgeToEdge(SystemBarStyle.light(0,0),SystemBarStyle.light(0,0));super.onCreate(s)
    val a=WebViewAssetLoader.Builder().addPathHandler("/",object:WebViewAssetLoader.PathHandler{val h=WebViewAssetLoader.AssetsPathHandler(this@Main)
      override fun handle(p:String):WebResourceResponse?{val r=h.handle(p)?:return null;if(p.endsWith(".js")||p.endsWith(".mjs"))r.mimeType="text/javascript";return r}}).build()
    val w=WebView(this);w.setBackgroundColor(Color.rgb(225,230,235));w.settings.javaScriptEnabled=true;w.settings.domStorageEnabled=true;w.isVerticalScrollBarEnabled=false
    w.webViewClient=object:WebViewClient(){override fun shouldInterceptRequest(v:WebView,r:WebResourceRequest)=a.shouldInterceptRequest(r.url)}
    setContentView(w);var done=false
    ViewCompat.setOnApplyWindowInsetsListener(w){_,i->if(!done){done=true;val b=i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout());val d=resources.displayMetrics.density
      w.loadUrl("https://appassets.androidplatform.net/index.html?t=${(b.top/d).toInt()}&b=${(b.bottom/d).toInt()}")};WindowInsetsCompat.CONSUMED}}
}
