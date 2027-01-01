package com.sunshine.app

import android.Manifest.permission.POST_NOTIFICATIONS
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.TextView
import android.window.OnBackInvokedDispatcher
import android.window.SystemOnBackInvokedCallbacks
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.core.content.edit
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import java.util.TimeZone
import org.json.JSONObject

/** The one screen of the shell: the page over the whole window. */
class MainActivity : ComponentActivity() {
    /** Nothing while the phone's web view is too old. */
    var web: WebView? = null
        private set

    private val sunshine by lazy { Sunshine.of(this) }
    private val asking by lazy { Asking(sunshine) }
    private val pickers = Pickers(this) { send("sunshinepicked", it?.let(JSONObject::quote)) }
    private val reader by lazy { getSystemService(AccessibilityManager::class.java) }
    private lateinit var locator: Locator
    /** How the app started, for the page. */
    private lateinit var start: String
    private var insets: Insets? = null
    /** How far the keyboard reaches up from the lower edge of the window. */
    private var keyboard = 0
    private var startScript: ScriptHandler? = null
    private val tellInternet = { runOnUiThread { web?.let { tell(it, "sunshineonline") } } }
    private val tellSlowed = { runOnUiThread { web?.let { tell(it, "sunshineslowed") } } }
    private val tellRegions = {
        runOnUiThread {
            sunshine.background.look()
            web?.let { tell(it, "sunshineregions") }
        }
    }
    private val noticeQuestion = registerForActivityResult(RequestPermission()) {}
    private val tellReader = AccessibilityManager.TouchExplorationStateChangeListener { web?.let { tell(it, "sunshinewindow") } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val clear = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        enableEdgeToEdge(clear, clear)
        leaveWithBack()
        // Android gives the state back after it has ended the app, and only then (ANDROID-3).
        val isLaunch = savedInstanceState == null
        start = "{ isLaunch: $isLaunch, kept: ${kept(sunshine.state, "state")}, settings: ${kept(sunshine.settings, "settings")} }"
        locator = Locator(this, sunshine.state, LocationPage())
        if (webViewIsNewEnough()) showPage() else showTooOld()
    }

    /** A text that the page has kept, as JavaScript. */
    private fun kept(file: SharedPreferences, name: String): String? = file.getString(name, null)?.let(JSONObject::quote)

    override fun onStart() {
        super.onStart()
        // The phone may have come to another time zone meanwhile (CLOCK-1).
        web?.let { tell(it, "sunshinetimezone") }
        locator.comeToFront()
        sunshine.background.comeToFront()
        sunshine.regions.listeners += tellRegions
        tellRegions()
    }

    override fun onStop() {
        sunshine.regions.listeners -= tellRegions
        locator.leaveFront()
        super.onStop()
    }

    override fun onDestroy() {
        pickers.close()
        web?.let {
            sunshine.internet.listeners -= tellInternet
            sunshine.winterGate.slowedListeners -= tellSlowed
            reader.removeTouchExplorationStateChangeListener(tellReader)
            asking.dropAll()
            // Android wants it out of the window first.
            (it.parent as ViewGroup).removeView(it)
            it.destroy()
        }
        // Some messages for the page may still be on their way. Web view 124 would end the whole app with one.
        web = null
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        web?.let { tell(it, "sunshinewindow") }
        pickers.fitWindow()
    }

    /**
     * Back closes the screen, so that the next start is a launch on every Android (ANDROID-3). By itself, Android 12 and
     * newer would only put the app aside.
     */
    private fun leaveWithBack() {
        if (Build.VERSION.SDK_INT >= 36) {
            // With the system's own animation while the finger swipes.
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                SystemOnBackInvokedCallbacks.finishAndRemoveTaskCallback(this),
            )
        } else {
            onBackPressedDispatcher.addCallback(this) { finishAndRemoveTask() }
        }
    }

    @SuppressLint("SetJavaScriptEnabled", "RequiresFeature")
    private fun showPage() {
        val web = WebView(this)
        this.web = web
        web.settings.javaScriptEnabled = true
        web.settings.allowFileAccess = false
        // The app's own way to a position is the only one (AD-3).
        web.settings.setGeolocationEnabled(false)
        // The page scales its text itself (ANDROID-3).
        web.settings.textZoom = 100
        web.setBackgroundColor(getColor(R.color.fog))
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.webViewClient = PageFiles()
        WebViewCompat.addWebMessageListener(web, "sunshineAsk", setOf(ORIGIN), asking)
        fun listen(name: String, take: (String) -> Unit) =
            WebViewCompat.addWebMessageListener(web, name, setOf(ORIGIN)) { _, message, _, _, _ -> take(message.data!!) }
        listen("sunshineState") { sunshine.state.edit { putString("state", it) } }
        listen("sunshineSettings") { sunshine.settings.edit { putString("settings", it) } }
        // While a page is open, it comes before `leaveWithBack`.
        val back = onBackPressedDispatcher.addCallback(this, enabled = false) { web.evaluateJavascript(event("sunshineback"), null) }
        listen("sunshineBack") { back.isEnabled = it.toBooleanStrict() }
        listen("sunshineScreenOn") {
            val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            window.setFlags(if (it.toBooleanStrict()) flag else 0, flag)
        }
        listen("sunshineTilesLimit") { sunshine.limitKeptTiles(it.toInt()) }
        fun cleared(name: String) = { isDone: Boolean -> runOnUiThread { send(name, isDone) } }
        listen("sunshineClearTiles") { sunshine.clearKeptTiles(cleared("sunshinecleared")) }
        listen("sunshineAddRegion") { text ->
            val region = JSONObject(text)
            sunshine.regions.add(region.getLong("id"), region.getString("text"), Regions.partsOf(region.getJSONArray("ranges")))
            askForNotices()
        }
        listen("sunshineChangeRegion") { text -> JSONObject(text).run { sunshine.regions.change(getLong("id"), getString("text")) } }
        listen("sunshineDeleteRegion") { sunshine.regions.delete(it.toLong()) }
        listen("sunshineShelve") { text ->
            val message = JSONObject(text)
            val rows = message.getJSONArray("rows")
            val texts = List(rows.length()) { i -> rows.getJSONArray(i).run { getString(0) to getString(1) } }
            sunshine.shelves.put(Shelf.valueOf(message.getString("shelf").uppercase()), message.getInt("limit"), texts)
        }
        listen("sunshineClearShelves") { sunshine.shelves.clear(cleared("sunshineshelvescleared")) }
        listen("sunshinePickDate", pickers::openDate)
        listen("sunshinePickTime", pickers::openTime)
        listen("sunshineAskLocation") { locator.ask() }
        listen("sunshinePosition", locator::give)
        listen("sunshineOpenSettings") {
            when (it) {
                "app" -> open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
                "location" -> open(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                else -> error("Unknown settings: $it")
            }
        }
        sunshine.internet.listeners += tellInternet
        sunshine.winterGate.slowedListeners += tellSlowed
        reader.addTouchExplorationStateChangeListener(tellReader)
        setContentView(web)
        // At the outermost view: when the first Android 15 opens the screen anew in a running app, its frame inside takes
        // the insets for itself, although the page lies below the bars.
        ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { _, all ->
            val now = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val keyboardNow = all.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val first = insets == null
            if (now != insets || keyboardNow != keyboard) {
                insets = now
                keyboard = keyboardNow
                tell(web, "sunshinewindow")
            }
            if (first) web.loadUrl(PAGE)
            WindowInsetsCompat.CONSUMED
        }
    }

    /**
     * Tells the page how the app started, whether there is internet, whether the app's limits slow it down, the time zone, what
     * covers the window, how large text is, whether a screen reader is on, what the app knows of the location and which regions
     * there are (`app/src/platform/shell.ts`), and then sends it the event.
     */
    @SuppressLint("RequiresFeature")
    private fun tell(web: WebView, event: String) {
        val covered = insets ?: return
        val density = resources.displayMetrics.density
        val (top, right, bottom, left) = listOf(covered.top, covered.right, covered.bottom, covered.left).map { it / density }
        val script =
            "window.sunshineWindow = { textScale: ${resources.configuration.fontScale}, " +
                "insets: { top: $top, right: $right, bottom: $bottom, left: $left }, keyboard: ${keyboard / density}, " +
                "isReadAloud: ${reader.isTouchExplorationEnabled} }; " +
                "window.sunshineOnline = ${sunshine.internet.isThere}; " +
                "window.sunshineSlowed = ${sunshine.winterGate.isSlowed}; " +
                "window.sunshineTimeZone = ${JSONObject.quote(TimeZone.getDefault().id)}; " +
                "window.sunshineLocation = { access: '${locator.access}', isOn: ${locator.isOn} }; " +
                "window.sunshineRegions = ${sunshine.regions.content}; " +
                "window.sunshineStart = $start"
        startScript?.remove()
        startScript = WebViewCompat.addDocumentStartJavaScript(web, script, setOf(ORIGIN))
        web.evaluateJavascript("$script; ${event(event)}", null)
    }

    /** Whatever the answer is, the download runs (REG-5). Once the user has refused twice, the phone answers by itself. */
    private fun askForNotices() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(POST_NOTIFICATIONS) != PERMISSION_GRANTED) {
            noticeQuestion.launch(POST_NOTIFICATIONS)
        }
    }

    private fun event(name: String) = "dispatchEvent(new Event('$name'))"

    /** Sends the page an event with something to say, which is JavaScript. */
    private fun send(event: String, detail: Any?) {
        web?.evaluateJavascript("dispatchEvent(new CustomEvent('$event', { detail: $detail }))", null)
    }

    /** Opens something outside the app and leaves the app as it was. */
    private fun open(what: Intent) {
        try {
            startActivity(what.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            // The phone has no browser, or no such settings.
        }
    }

    private fun showTooOld() {
        val text = TextView(this)
        text.setText(R.string.web_view_too_old)
        text.gravity = Gravity.CENTER
        text.textSize = 17f
        text.setTextColor(getColor(R.color.ink))
        val margin = (24 * resources.displayMetrics.density).toInt()
        text.setPadding(margin, margin, margin, margin)
        setContentView(text, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    /** What the page hears of the location. */
    private inner class LocationPage : Locator.Page {
        override fun changed() {
            web?.let { tell(it, "sunshinelocation") }
        }

        override fun asked(how: String) = send("sunshinelocationasked", "'$how'")

        override fun found(fix: String) = send("sunshineposition", fix)
    }

    /** The page's files come from the app, and it gets nothing else (AD-4). */
    private inner class PageFiles : WebViewClient() {
        private val files =
            WebViewAssetLoader.Builder()
                .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this@MainActivity))
                .build()

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val file = files.shouldInterceptRequest(request.url)
            if (file?.data == null) return WebResourceResponse(null, null, 404, "Not found", emptyMap(), null)
            file.responseHeaders = mapOf("Content-Security-Policy" to "connect-src 'self'")
            return file
        }

        /** Links open in the phone's browser and leave the app as it was (VIEW-2). */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            open(Intent(Intent.ACTION_VIEW, request.url))
            return true
        }

        override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) {
            asking.dropAll()
            locator.give("stop")
        }

        /**
         * Android ends the page's process when it needs the memory. Then the page starts anew, and without the overlay when
         * that happens again and again.
         */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (sunshine.pageEnds.areTooMany(SystemClock.elapsedRealtime())) {
                val kept = sunshine.settings.getString("settings", null)
                if (kept != null) sunshine.settings.edit { putString("settings", PageEnds.withoutOverlay(kept)) }
            }
            recreate()
            return true
        }
    }

    companion object {
        const val ORIGIN = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}"
        const val PAGE = "$ORIGIN/index.html"

        private fun webViewIsNewEnough(): Boolean {
            val version = WebView.getCurrentWebViewPackage()?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0
            return version >= OLDEST_WEB_VIEW
        }

        /** The oldest one that the tests run on, of April 2024. Web view 113 can't send tiles to the page yet. */
        private const val OLDEST_WEB_VIEW = 124
    }
}
