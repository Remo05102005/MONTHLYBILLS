package com.remo.aadhayavyaya.widget

import android.accessibilityservice.AccessibilityService
import android.app.Activity
import android.app.Instrumentation
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PointF
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.TextView
import androidx.webkit.WebViewFeature
import com.remo.aadhayavyaya.widget.core.Draft
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/** The app that shows the web app, with a small page in its place (FakeServer), and the window that updates it. */
class AppTest : PhoneTest() {
    /** The emulators with an old Android also have the web view of that time, and no Play Store to renew it. */
    private val fits = runCatching { WebSettings.getDefaultUserAgent(app) }.isSuccess && // the one with Android 8 has none at all
        WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)

    private fun AppActivity.web() = findViewById<ViewGroup>(R.id.page).getChildAt(0) as WebView?

    private fun AppActivity.waitForPage(path: String) = waitFor("$path is open") { !shows(R.id.cover) && web()?.url == APP_URL + path }

    private fun AppActivity.js(code: String): String {
        val done = CountDownLatch(1)
        var answer = ""
        onMain { web()!!.evaluateJavascript(code) { answer = it; done.countDown() } }
        assertTrue("the page answers", done.await(20, TimeUnit.SECONDS))
        return answer
    }

    private fun AppActivity.waitForJs(code: String) {
        val end = SystemClock.uptimeMillis() + 20_000
        while (js(code) != "true") {
            if (SystemClock.uptimeMillis() > end) throw AssertionError("Waited: $code, title ${js("document.title")}")
            SystemClock.sleep(100)
        }
    }

    /** Newer web views skip a page on the way back that nobody has touched. So this is a real touch, on an empty place. */
    private fun AppActivity.touchPage() {
        val at = onMain { IntArray(2).also { web()!!.getLocationOnScreen(it) }.let { (x, y) -> PointF(x + web()!!.width / 2f, y + web()!!.height / 2f) } }
        val start = SystemClock.uptimeMillis()
        for ((action, time) in listOf(MotionEvent.ACTION_DOWN to start, MotionEvent.ACTION_UP to start + 60)) {
            val touch = MotionEvent.obtain(start, time, action, at.x, at.y, 0)
            instrumentation.sendPointerSync(touch)
            touch.recycle()
        }
        waitForJs("!navigator.userActivation || navigator.userActivation.hasBeenActive")
    }

    private fun pressBack() = instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)

    @Test
    fun tooOldWebViewIsSaidAndNothingCrashes() {
        assumeTrue(!fits)
        startServer()
        val screen = open<AppActivity>()
        waitFor("it says so") { screen.shows(R.id.problem) && screen.text(R.id.problem_title) == app.getString(R.string.old_web_view) }
        picture("page-1-old-web-view", screen())
        screen.tap(R.id.problem_widget)
        waitForScreen(MainActivity::class.java)
    }

    @Test
    fun opens() {
        assumeTrue(fits)
        startServer()
        for (theme in themes) {
            val screen = open<AppActivity>(theme)
            screen.waitForPage("/")
            assertEquals("true", screen.js("navigator.userAgent.includes('AadhayavyayaApp/')"))
            picture("page-2-open-$theme", screen())
            closeScreens()
        }
    }

    @Test
    fun filesOfThePage() {
        assumeTrue(fits)
        startServer()
        val screen = open<AppActivity>()
        screen.waitForPage("/")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            screen.js("save()")
            waitFor("it is saved") { screen.shows(R.id.notice) && screen.text(R.id.notice_text) == app.getString(R.string.file_saved, "Report.csv") }
            picture("page-3-saved", screen())
        }
        screen.js("share()")
        waitFor("the list of apps is there") { !screen.hasWindowFocus() }
        screen.waitForJs("document.title === 'shared'")
        picture("page-4-share", screen(1500))
        // The list belongs to Android, and a test may not send keys to other apps.
        assertTrue(instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK))
        waitFor("the list is closed") { screen.hasWindowFocus() }
        screen.js("copy()")
        screen.waitForJs("document.title === 'copied'")
    }

    /** The assistant's photo button. The gallery itself belongs to Android, so its answer is made here. */
    @Test
    fun aPickedPhotoReachesThePage() {
        assumeTrue(fits && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
        val photo = app.contentResolver.insert(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "bill-${SystemClock.uptimeMillis()}.png")
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            },
        )!!
        app.contentResolver.openOutputStream(photo)!!.use {
            Bitmap.createBitmap(300, 400, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.PNG, 100, it)
        }
        val asked = AtomicReference<Intent?>()
        var answer: Uri? = photo
        val gallery = object : Instrumentation.ActivityMonitor() {
            override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                if (intent.action != Intent.ACTION_GET_CONTENT) return null
                asked.set(intent)
                return answer?.let { Instrumentation.ActivityResult(Activity.RESULT_OK, Intent().setData(it)) }
                    ?: Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null)
            }
        }
        instrumentation.addMonitor(gallery)
        try {
            startServer()
            val screen = open<AppActivity>()
            screen.waitForPage("/")
            screen.js(
                """
                window.pick = document.createElement('input');
                pick.type = 'file';
                pick.accept = 'image/*';
                pick.onchange = () => {
                  const image = new Image();
                  image.onload = () => { document.title = 'photo ' + image.naturalWidth + ' ' + image.naturalHeight; };
                  image.src = URL.createObjectURL(pick.files[0]);
                };
                document.body.append(pick);
                """,
            )
            // Closed without a photo, the button has to work again.
            answer = null
            screen.touchPage()
            screen.js("pick.click()")
            waitFor("the gallery is asked for") { asked.getAndSet(null) != null }
            answer = photo
            SystemClock.sleep(1000)
            screen.touchPage()
            screen.js("pick.click()")
            screen.waitForJs("document.title === 'photo 300 400'")
            assertEquals("image/*", asked.get()?.type)
        } finally {
            instrumentation.removeMonitor(gallery)
            app.contentResolver.delete(photo, null, null)
        }
    }

    @Test
    fun backClosesWhatIsOpenThenGoesBack() {
        assumeTrue(fits)
        startServer()
        val screen = open<AppActivity>()
        screen.waitForPage("/")
        screen.touchPage()
        screen.js("location.href = '/second'")
        screen.waitForPage("/second")
        // The address changes a moment before the page does.
        screen.waitForJs("location.pathname === '/second' && document.readyState === 'complete' && !!window.phoneBack")
        screen.js("openDialog()")
        pressBack()
        screen.waitForJs("document.title === 'closed'")
        assertEquals("$APP_URL/second", onMain { screen.web()!!.url })
        pressBack()
        screen.waitForPage("/")
        pressBack()
        waitFor("the app goes behind the Home screen") { !screen.hasWindowFocus() }
        assertFalse(screen.isFinishing)
    }

    @Test
    fun withoutAServerItSaysSoAndTriesAgain() {
        assumeTrue(fits)
        val screen = open<AppActivity>()
        onMain { screen.web()!!.clearCache(true) }
        waitFor("it says so", 40) { screen.shows(R.id.problem) && screen.text(R.id.problem_title) == app.getString(R.string.no_page) }
        picture("page-5-no-server", screen())
        startServer()
        screen.tap(R.id.problem_action)
        screen.waitForPage("/")
    }

    @Test
    fun aCrashOfThePageDoesNotEndTheApp() {
        assumeTrue(fits)
        startServer()
        val screen = open<AppActivity>()
        screen.waitForPage("/")
        val old = onMain { screen.web() }
        onMain { screen.web()!!.loadUrl("chrome://crash") }
        waitFor("there is a new page", 40) { screen.web() != null && screen.web() != old && !screen.shows(R.id.cover) }
        assertEquals("$APP_URL/", onMain { screen.web()!!.url })
    }

    @Test
    fun connectOpensTheLoginInTheApp() {
        assumeTrue(fits)
        val server = startServer(connected = false)
        val screen = open<AppActivity>(action = AppActivity.CONNECT)
        waitFor("the login is open") { !screen.shows(R.id.cover) && screen.web()?.url == store.loginUrl }
        server.connected = true
        screen.js("location.href = 'intent://connected#Intent;scheme=aadhayavyaya;package=com.remo.aadhayavyaya.widget;end'")
        screen.waitForPage("/")
        waitFor("the widget is connected") { store.uid == FakeServer.UID }
    }

    @Test
    fun linksOfTheWidgetsPage() {
        assumeTrue(fits)
        startServer()
        val screen = open<AppActivity>()
        screen.waitForPage("/")
        screen.js("location.href = 'aadhayavyaya://widget'")
        waitForScreen(MainActivity::class.java)
    }

    /** The real installation is in update.sh, because it ends the app and with it the test. */
    @Test
    fun update() {
        val server = startServer().apply { newest = 9_999 }
        connect()
        val screen = open<AppActivity>()
        waitFor("it tells of the new version") { screen.shows(R.id.notice) && screen.text(R.id.notice_text) == app.getString(R.string.new_version, "9.9") }
        picture("update-1-notice", screen())
        screen.tap(R.id.notice_action)
        val window = waitForScreen(UpdateActivity::class.java)
        waitFor("it offers it") { window.shows(R.id.update_go) && window.text(R.id.update_title) == app.getString(R.string.new_version, "9.9") }
        assertEquals("not allowed yet", app.getString(R.string.update_allow), onMain { window.text(R.id.update_text) })
        picture("update-2-allow", screen())
        shell("appops set ${app.packageName} REQUEST_INSTALL_PACKAGES allow")
        // The server has no app file.
        waitFor("it is allowed") { app.packageManager.canRequestPackageInstalls() }
        window.tap(R.id.update_go)
        waitFor("it says what went wrong") { window.text(R.id.update_text) == app.getString(R.string.update_no_answer) && window.shows(R.id.update_go) }
        picture("update-3-failed", screen())
        server.newest = 1
        closeScreens()
        val newest = open<UpdateActivity>()
        waitFor("nothing newer") { newest.text(R.id.update_title) == app.getString(R.string.up_to_date) }
        // It stays allowed: when the permission is taken away, Android ends the app, and with it all tests.
    }

    @Test
    fun laterHidesTheLine() {
        startServer().newest = 9_999
        val screen = open<AppActivity>()
        waitFor("it tells of the new version") { screen.shows(R.id.notice) }
        screen.tap(R.id.notice_close)
        waitFor("it is gone") { !screen.shows(R.id.notice) }
        closeScreens()
        val again = open<AppActivity>()
        SystemClock.sleep(1500)
        assertFalse(onMain { again.shows(R.id.notice) })
        assertEquals("9.9", store.newVersion?.name) // the widget still has it
        onMain { store.draft = Draft() }
    }
}
