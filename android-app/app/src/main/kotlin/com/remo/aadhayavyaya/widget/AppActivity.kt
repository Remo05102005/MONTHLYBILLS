package com.remo.aadhayavyaya.widget

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.remo.aadhayavyaya.widget.core.Link
import kotlin.concurrent.thread

/**
 * The app: the web app itself, without a browser around it. It always is the newest one, because it comes from the
 * website; only the app around it and the widget need an update. What a web page cannot do here is in PageBridge.
 */
class AppActivity : Activity(), PageBridge.Screen {
    private val main = Handler(Looper.getMainLooper())
    private lateinit var bridge: PageBridge
    private var web: WebView? = null
    private var visible = false

    /** The page that has to be loaded as soon as there is something to load it. */
    private var wanted: String? = null
    private var failed = false
    private var fromCache = false
    private var lastCrash = 0L
    private var lateScript: String? = null
    private var lookingForUpdate = false

    /** Connect was tapped in the widget: open the login, unless the check finds that it is done already. */
    private var askedToConnect = false

    private var chosen: ValueCallback<Array<Uri>>? = null

    /** Where the camera puts the photo that the page waits for. */
    private var photo: PageFile? = null
    private var toSave: PageFile? = null
    private var network: ConnectivityManager.NetworkCallback? = null

    // ---- The life of the screen ----

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_app)
        bridge = PageBridge(this, this)
        reachUnderBars()
        look(getColor(R.color.ground), getColor(R.color.ground))
        findViewById<View>(R.id.problem_browser).setOnClickListener { outside(wanted ?: APP_URL) }
        findViewById<View>(R.id.problem_widget).setOnClickListener { startActivity(Intent(this, MainActivity::class.java)) }
        wanted = savedInstanceState?.getString(PAGE) ?: "$APP_URL/"
        watchNetwork()
        val app = applicationContext
        thread { runCatching { Notices.ensure(app) } } // beside the start, so that the page does not wait
        if (savedInstanceState == null) {
            connectIfAsked(intent)
            if (intent.data != null) check {} // back from a browser, where the widget was connected
        }
        if (!askedToConnect) openWanted()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        when {
            intent.action == CONNECT -> connectIfAsked(intent)
            intent.data != null -> openLink(intent.data.toString()) // the way back from a browser
        }
    }

    override fun onStart() {
        super.onStart()
        if (web == null && wanted != null && !askedToConnect) openWanted() // its process ended while nobody saw it
    }

    override fun onResume() {
        super.onResume()
        visible = true
        web?.onResume()
        lookForUpdate()
        showUpdate()
    }

    override fun onPause() {
        super.onPause()
        visible = false
        web?.onPause()
        if (Store.get(this).uid == null) check {} // the login for the widget may be done
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        page()?.let { outState.putString(PAGE, it) }
    }

    override fun onDestroy() {
        super.onDestroy()
        network?.let { runCatching { getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(it) } }
        main.removeCallbacksAndMessages(null)
        chosen?.onReceiveValue(null)
        chosen = null
        removeWeb()
        bridge.close()
    }

    /** The page that is open now. Not the one with the widget's key: that is for one time. */
    private fun page(): String? = (web?.url ?: wanted)?.takeIf { Link.of(it, APP_URL) == Link.INSIDE && "/connect-widget" !in it }

    // ---- The page ----

    private fun openWanted() {
        val address = wanted ?: return
        val view = web ?: newWeb() ?: return
        wanted = null
        fromCache = false
        load(view, address)
    }

    private fun load(view: WebView, address: String) {
        cover(null)
        // Without internet, the parts that are on the phone from the last time are better than nothing.
        view.settings.cacheMode = if (online() && !fromCache) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
        view.loadUrl(address)
    }

    /** Null if this phone cannot show the web app. Then the screen says so, and nothing crashes. */
    @SuppressLint("SetJavaScriptEnabled")
    private fun newWeb(): WebView? {
        var made: WebView? = null
        val view = try {
            // First Android's own part: if a phone has no web view, WebViewFeature would stay broken until the app ends.
            WebView(this).also {
                made = it
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) throw UnsupportedOperationException()
                it.settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = false
                    setGeolocationEnabled(false)
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    // The web app sees by this that it is in the app.
                    userAgentString = "$userAgentString AadhayavyayaApp/${BuildConfig.VERSION_NAME}"
                }
                it.setBackgroundColor(getColor(R.color.ground))
                it.webViewClient = Pages()
                it.webChromeClient = Files()
                it.setDownloadListener { address, _, _, _, _ -> if (!address.startsWith("blob:")) download(address) }
                // Only pages of the web app can talk to the app, not a page of others inside them.
                val site = setOf(APP_URL)
                WebViewCompat.addWebMessageListener(it, "aadhayavyayaPhone", site) { _, message, _, isMainFrame, reply ->
                    val text = if (isMainFrame) message.data else null
                    if (text != null) bridge.receive(text) { answer -> runCatching { reply.postMessage(answer) } }
                }
                val script = assets.open("page.js").use { file -> file.readBytes().toString(Charsets.UTF_8) }
                // An older web view gets it a moment later, in onPageStarted.
                if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) WebViewCompat.addDocumentStartJavaScript(it, script, site)
                else lateScript = script
            }
        } catch (_: Exception) { // the phone's web view is too old, missing, switched off, or being updated right now
            return cannotShow(made)
        } catch (_: LinkageError) { // so says the library in some of these cases
            return cannotShow(made)
        }
        findViewById<FrameLayout>(R.id.page).addView(view, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        web = view
        return view
    }

    private fun cannotShow(view: WebView?): WebView? {
        runCatching { view?.destroy() }
        tooOld()
        return null
    }

    private fun removeWeb() {
        val view = web ?: return
        web = null
        findViewById<FrameLayout>(R.id.page).removeView(view)
        view.destroy()
    }

    private inner class Pages : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (!request.isForMainFrame) return false
            val address = request.url.toString()
            if (Link.of(address, APP_URL) == Link.INSIDE) return false
            openLink(address)
            return true
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            failed = false
            val script = lateScript
            if (script != null && Link.of(url, APP_URL) == Link.INSIDE) view.evaluateJavascript(script, null)
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) fail(view, request.url.toString())
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (request.isForMainFrame && response.statusCode >= 500) fail(view, request.url.toString())
        }

        private fun fail(view: WebView, address: String) {
            if (view != web) return
            failed = true
            if (!fromCache) {
                fromCache = true // weak internet: once more, with what is on the phone
                main.post { if (view == web) load(view, address) }
                return
            }
            wanted = address
            problem(R.string.no_page, if (online()) R.string.no_page_server else R.string.no_page_offline, R.string.try_again) { openWanted() }
        }

        override fun onPageCommitVisible(view: WebView, url: String) {
            if (!failed) findViewById<View>(R.id.cover).visibility = View.GONE
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (failed) return
            findViewById<View>(R.id.cover).visibility = View.GONE
            if (online()) view.settings.cacheMode = WebSettings.LOAD_DEFAULT
        }

        /** Android took the memory of the page, or it crashed. Without this, the whole app would end with it. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (view != web) return true
            val now = SystemClock.elapsedRealtime()
            val again = lastCrash != 0L && now - lastCrash < 30_000
            wanted = page() ?: "$APP_URL/"
            removeWeb()
            lastCrash = now
            when {
                !visible -> cover(null) // it comes back when somebody looks at it
                again -> problem(R.string.page_crashed, R.string.page_crashed_text, R.string.try_again) { openWanted() }
                else -> openWanted()
            }
            return true
        }
    }

    private inner class Files : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            chosen?.onReceiveValue(null)
            chosen = callback
            // Without a camera there are still the photos that are on the phone.
            if (params.isCaptureEnabled && params.acceptTypes.any { it.startsWith("image/") } && openCamera()) return true
            return try {
                startActivityForResult(params.createIntent(), CHOOSE_FILE)
                true
            } catch (_: ActivityNotFoundException) {
                chosen = null
                false
            }
        }

        /** The phone's own camera app. So this app needs no permission for the camera and asks for none. */
        private fun openCamera(): Boolean = try {
            val place = PageBridge.photoPlace(applicationContext)
            startActivityForResult(PageBridge.cameraIntent(this@AppActivity, place), TAKE_PHOTO)
            photo = place
            true
        } catch (_: Exception) { // no camera app, a phone that forbids it, or no storage left
            false
        }
    }

    /** What lies over the page: a waiting circle, or a problem. */
    private fun cover(problem: (() -> Unit)?) {
        findViewById<View>(R.id.cover).visibility = View.VISIBLE
        findViewById<View>(R.id.loading).visibility = if (problem == null) View.VISIBLE else View.GONE
        findViewById<View>(R.id.problem).visibility = if (problem == null) View.GONE else View.VISIBLE
        problem?.invoke()
        look(getColor(R.color.ground), getColor(R.color.ground))
    }

    private fun problem(title: Int, text: Int, action: Int, work: () -> Unit) = cover {
        findViewById<TextView>(R.id.problem_title).setText(title)
        findViewById<TextView>(R.id.problem_text).setText(text)
        findViewById<Button>(R.id.problem_action).apply {
            setText(action)
            setOnClickListener { work() }
        }
    }

    private fun tooOld() = problem(R.string.old_web_view, R.string.old_web_view_text, R.string.update_web_view) {
        val name = runCatching { WebViewCompat.getCurrentWebViewPackage(this)?.packageName }.getOrNull() ?: "com.google.android.webview"
        outside("market://details?id=$name")
    }

    // ---- Links ----

    private fun openLink(address: String) {
        when (Link.of(address, APP_URL)) {
            Link.INSIDE -> show(address)
            Link.HOME -> {
                show("$APP_URL/")
                check { if (Store.get(this).uid != null) toast(getString(R.string.widget_ready)) }
            }
            Link.WIDGET_SETTINGS -> startActivity(Intent(this, MainActivity::class.java))
            Link.ADD_WIDGET -> addWidget(this)
            Link.UPDATE -> startActivity(Intent(this, UpdateActivity::class.java))
            Link.OUTSIDE -> outside(address)
            Link.REFUSED -> Unit
        }
    }

    private fun show(address: String) {
        wanted = address
        openWanted()
    }

    private fun download(address: String) {
        when (Link.of(address, APP_URL)) {
            Link.UPDATE -> openLink(address)
            Link.INSIDE, Link.OUTSIDE -> outside(address)
            else -> Unit
        }
    }

    private fun outside(address: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            toast(getString(R.string.no_app))
        } catch (_: SecurityException) {
            toast(getString(R.string.no_app))
        }
    }

    // ---- Back ----

    /** First what lies over the page, then the page before, then the Home screen. The app stays ready behind it. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val view = web
        if (view == null || findViewById<View>(R.id.cover).visibility == View.VISIBLE) {
            moveTaskToBack(true)
            return
        }
        var answered = false
        fun leave() {
            if (answered) return
            answered = true
            if (view == web && view.canGoBack()) view.goBack() else moveTaskToBack(true)
        }
        main.postDelayed(::leave, 700) // a page that hangs does not hold anybody
        view.evaluateJavascript("window.phoneBack ? window.phoneBack() : false") { closed -> if (closed == "true") answered = true else leave() }
    }

    // ---- The widget ----

    private fun connectIfAsked(intent: Intent) {
        // Not when the app is opened again from the list of recent apps, which repeats the old intent.
        if (intent.action != CONNECT || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        askedToConnect = true
        if (web == null) cover(null)
        main.postDelayed(::openLogin, 4_000) // weak internet: do not wait for the check any longer
        check(::openLogin)
    }

    private fun openLogin() {
        if (!askedToConnect) return
        askedToConnect = false
        val store = Store.get(this)
        if (store.uid == null) {
            SendWorker.waitForLogin(this)
            show(store.loginUrl)
        } else {
            if (web == null) openWanted()
            toast(getString(R.string.widget_ready))
        }
    }

    /** Asks the server whether the widget is connected, and draws the widget. */
    private fun check(done: () -> Unit) {
        val app = applicationContext
        thread {
            Store.get(app).sender.run(check = true)
            WidgetViews.updateAll(app)
            runOnUiThread { if (!isDestroyed) done() }
        }
    }

    // ---- Files of the page ----

    override fun handle(request: PageRequest) {
        val file = request.files.firstOrNull()
        when (request.action) {
            "share" -> startActivity(PageBridge.shareIntent(this, request))
            "copy" -> PageBridge.copy(this, file!!)
            "open" -> openFile(file!!)
            "save" -> save(file!!)
            else -> throw IllegalArgumentException(request.action)
        }
    }

    override fun askForNotices() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || !visible) return
        val store = Store.get(this)
        if (store.askedForNotices || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        store.askedForNotices = true
        runCatching { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), ASK_NOTICES) }
    }

    private fun openFile(file: PageFile) {
        try {
            startActivity(PageBridge.viewIntent(this, file))
        } catch (_: ActivityNotFoundException) {
            startActivity(PageBridge.shareIntent(this, PageRequest("share", file.file.name, "", listOf(file))))
        }
    }

    private fun save(file: PageFile) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            write(file) { PageBridge.saveToDownloads(applicationContext, file) }
            return
        }
        // Before Android 10, only the person can give a place without a permission for all files.
        toSave = file
        val ask = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(file.type).putExtra(Intent.EXTRA_TITLE, file.file.name)
        try {
            startActivityForResult(ask, SAVE_FILE)
        } catch (_: ActivityNotFoundException) {
            toSave = null
            startActivity(PageBridge.shareIntent(this, PageRequest("share", file.file.name, "", listOf(file))))
        }
    }

    private fun write(file: PageFile, work: () -> Unit) {
        thread {
            val saved = runCatching(work).isSuccess
            runOnUiThread {
                if (isDestroyed) return@runOnUiThread
                if (!saved) return@runOnUiThread toast(getString(R.string.file_not_saved))
                notice(getString(R.string.file_saved, file.file.name), getString(R.string.open_file), 8_000) { openFile(file) }
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        when (requestCode) {
            CHOOSE_FILE -> {
                chosen?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
                chosen = null
            }
            TAKE_PHOTO -> {
                val taken = photo?.takeIf { resultCode == RESULT_OK && it.file.length() > 0 }
                if (taken == null) photo?.file?.delete()
                photo = null
                // Some cameras put it elsewhere and say where.
                chosen?.onReceiveValue(
                    if (taken != null) arrayOf(PageBridge.address(this, taken)) else WebChromeClient.FileChooserParams.parseResult(resultCode, data),
                )
                chosen = null
            }
            SAVE_FILE -> {
                val file = toSave
                val place = data?.data
                toSave = null
                if (resultCode == RESULT_OK && file != null && place != null) write(file) { PageBridge.write(applicationContext, file, place) }
            }
        }
    }

    // ---- The line at the bottom ----

    private val endNotice = Runnable { hideNotice() }

    /** A line about a file goes by itself. Until then it stays before the one about an update. */
    private var passing = false

    private fun notice(text: String, action: String, millis: Long, work: () -> Unit) {
        main.removeCallbacks(endNotice)
        findViewById<TextView>(R.id.notice_text).text = text
        findViewById<Button>(R.id.notice_action).apply {
            this.text = action
            setOnClickListener { hideNotice(); work() }
        }
        findViewById<Button>(R.id.notice_close).setText(if (millis > 0) R.string.close else R.string.later)
        findViewById<View>(R.id.notice_close).setOnClickListener {
            if (millis == 0L) Store.get(this).updateLater()
            hideNotice()
        }
        findViewById<View>(R.id.notice).visibility = View.VISIBLE
        passing = millis > 0
        if (millis > 0) main.postDelayed(endNotice, millis)
    }

    private fun hideNotice() {
        main.removeCallbacks(endNotice)
        findViewById<View>(R.id.notice).visibility = View.GONE
        passing = false
        showUpdate()
    }

    private fun showUpdate() {
        val store = Store.get(this)
        val update = store.newVersion?.takeIf { !store.updateIsPutOff }
        if (passing) return
        if (update == null) {
            findViewById<View>(R.id.notice).visibility = View.GONE
            return
        }
        notice(getString(R.string.new_version, update.name), getString(R.string.update_now), 0) { startActivity(Intent(this, UpdateActivity::class.java)) }
    }

    private fun lookForUpdate() {
        val store = Store.get(this)
        if (lookingForUpdate || !store.updateIsDue) return
        lookingForUpdate = true
        thread {
            store.askForUpdate()
            WidgetViews.updateAll(applicationContext)
            runOnUiThread {
                lookingForUpdate = false
                if (!isDestroyed) showUpdate()
            }
        }
    }

    // ---- The phone around it ----

    private fun online(): Boolean {
        val manager = getSystemService(ConnectivityManager::class.java) ?: return true
        return manager.getNetworkCapabilities(manager.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    }

    private fun watchNetwork() {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                main.post {
                    if (isDestroyed) return@post
                    web?.settings?.cacheMode = WebSettings.LOAD_DEFAULT
                    if (failed && wanted != null && web != null) openWanted()
                }
            }
        }
        // Some phones refuse it. Then there is still the button.
        network = callback.takeIf { runCatching { getSystemService(ConnectivityManager::class.java)!!.registerDefaultNetworkCallback(it) }.isSuccess }
    }

    /** From Android 11 on the app draws behind the bars and leaves room for them and the keyboard itself. */
    private fun reachUnderBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        window.setDecorFitsSystemWindows(false)
        window.isNavigationBarContrastEnforced = false
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.TRANSPARENT
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.TRANSPARENT
        findViewById<View>(R.id.app_screen).setOnApplyWindowInsetsListener { view, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            val keyboard = insets.getInsets(WindowInsets.Type.ime())
            view.setPadding(bars.left, 0, bars.right, 0)
            height(R.id.edge_top, bars.top)
            height(R.id.edge_bottom, maxOf(bars.bottom, keyboard.bottom))
            WindowInsets.CONSUMED
        }
    }

    private fun height(id: Int, pixels: Int) {
        val view = findViewById<View>(id)
        if (view.layoutParams.height != pixels) view.layoutParams = view.layoutParams.apply { height = pixels }
    }

    override fun look(top: Int, bottom: Int) {
        val darkTop = Color.luminance(top) < 0.4f
        val darkBottom = Color.luminance(bottom) < 0.4f
        findViewById<View>(R.id.edge_top).setBackgroundColor(top)
        findViewById<View>(R.id.edge_bottom).setBackgroundColor(bottom)
        findViewById<View>(R.id.app_screen).setBackgroundColor(bottom)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val status = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            val navigation = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.decorView.windowInsetsController?.setSystemBarsAppearance(
                (if (darkTop) 0 else status) or (if (darkBottom) 0 else navigation), status or navigation,
            )
            return
        }
        @Suppress("DEPRECATION")
        window.apply {
            statusBarColor = top
            navigationBarColor = bottom
            decorView.systemUiVisibility = (if (darkTop) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) or
                (if (darkBottom) 0 else View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
        }
    }

    private fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    companion object {
        const val CONNECT = "com.remo.aadhayavyaya.widget.CONNECT"
        private const val PAGE = "page"
        private const val CHOOSE_FILE = 1
        private const val SAVE_FILE = 2
        private const val TAKE_PHOTO = 3
        private const val ASK_NOTICES = 4

        fun addWidget(activity: Activity) {
            val manager = activity.getSystemService(AppWidgetManager::class.java)
            val asked = manager != null && manager.isRequestPinAppWidgetSupported &&
                manager.requestPinAppWidget(ComponentName(activity, ExpenseWidget::class.java), null, null)
            if (!asked) Toast.makeText(activity, R.string.add_by_hand, Toast.LENGTH_LONG).show()
        }
    }
}
