package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.app.Instrumentation
import android.app.UiAutomation
import android.appwidget.AppWidgetHost
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.view.KeyEvent
import android.view.View
import android.widget.TextView
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.work.WorkManager
import com.remo.aadhayavyaya.widget.core.Account
import com.remo.aadhayavyaya.widget.core.Categories
import com.remo.aadhayavyaya.widget.core.Draft
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import java.io.File
import java.util.concurrent.atomic.AtomicReference

/**
 * What the tests share. They wait for what they expect and never for "nothing moves any more":
 * the widget may have an animation that never ends.
 */
abstract class PhoneTest {
    val instrumentation: Instrumentation = InstrumentationRegistry.getInstrumentation()
    val app: Context = instrumentation.targetContext.applicationContext
    val store: Store get() = Store.get(app)

    private var server: FakeServer? = null

    /** Before Android 10 a phone has no dark mode of its own. */
    val themes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) listOf("light", "dark") else listOf("light")

    @get:Rule
    val pictureOfFailure = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) = picture("failed-${description.methodName}", screen())
    }

    @Before
    open fun clean() {
        Store.open = 3_600_000 // most tests are about the form, and some take longer than a minute
        theme("light")
        fontScale(1f)
        turn(landscape = false)
        empty()
    }

    @After
    fun stop() {
        stopServer()
        fontScale(1f)
        turn(landscape = false)
    }

    /** A new installation, not connected, without a server. */
    fun empty() {
        closeScreens()
        // Only the app's own two. Without any work left, WorkManager switches itself off, and Android loads the widget anew.
        for (name in listOf("send", "login")) WorkManager.getInstance(app).cancelUniqueWork(name).result.get()
        AppWidgetHost(app, HostedWidget.HOST).deleteHost()
        store.queue.all().forEach { store.queue.remove(it.id) }
        app.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().clear().commit()
    }

    fun startServer(connected: Boolean = true) = FakeServer(connected).also { server = it }

    /** From now on the app is offline. */
    fun stopServer() {
        server?.close()
        server = null
    }

    /** With the form in the widget, as after a tap on the logo. */
    fun connect() {
        store.connected(Account(FakeServer.UID, Categories.BUILT_IN))
        store.touch()
    }

    /** Fills the form without a tap. Like the app, only on the main thread. */
    fun fill(draft: Draft) = onMain {
        store.draft = draft
        WidgetViews.updateAll(app)
    }

    fun shell(command: String): String =
        ParcelFileDescriptor.AutoCloseInputStream(instrumentation.uiAutomation.executeShellCommand(command))
            .use { it.readBytes().toString(Charsets.UTF_8) }

    fun <T> onMain(work: () -> T): T {
        val result = AtomicReference<Result<T>>()
        instrumentation.runOnMainSync { result.set(runCatching(work)) }
        return result.get().getOrThrow()
    }

    fun waitFor(what: String, seconds: Int = 20, check: () -> Boolean) {
        val end = SystemClock.uptimeMillis() + seconds * 1000
        while (!onMain(check)) {
            if (SystemClock.uptimeMillis() > end) throw AssertionError("Waited $seconds seconds: $what. Now: ${onMain { state() }}")
            SystemClock.sleep(50)
        }
    }

    /** For the message of a failure: what Android shows, and with which settings. */
    private fun state(): String {
        fun Context.settings() = "text ${resources.configuration.fontScale}, dark ${isDark(this)}, sideways ${isSideways(this)}"
        val open = Stage.values().filter { it != Stage.DESTROYED }.flatMap { stage ->
            screens(stage).map { "${it.javaClass.simpleName} $stage, focus ${it.hasWindowFocus()}, ${it.settings()}" }
        }
        return "app ${app.settings()}; " + open.joinToString("; ").ifEmpty { "no screen" }
    }

    fun theme(name: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) shell("cmd uimode night " + if (name == "dark") "yes" else "no")
    }

    /** The text size that a person sets for the whole phone. */
    fun fontScale(scale: Float) {
        shell("settings put system font_scale $scale")
    }

    fun turn(landscape: Boolean) {
        instrumentation.uiAutomation.setRotation(if (landscape) UiAutomation.ROTATION_FREEZE_90 else UiAutomation.ROTATION_FREEZE_0)
    }

    // Screens

    inline fun <reified T : Activity> open(theme: String = "light", action: String? = null, font: Float = 1f, sideways: Boolean = false): T {
        theme(theme)
        fontScale(font)
        // As with a finger. With a keyboard, Android outlines or shades what has the focus.
        instrumentation.setInTouchMode(true)
        app.startActivity(Intent(app, T::class.java).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        if (!sideways) turnBack(T::class.java)
        return waitForScreen(T::class.java, "in $theme mode, text size $font, sideways: $sideways") { screen ->
            listOf(screen, app).all { isDark(it) == (theme == "dark") && it.resources.configuration.fontScale == font } && isSideways(screen) == sideways
        }
    }

    /** Android 15 forgets a turn while no screen of the app is open, and then a new screen is still sideways. */
    fun turnBack(type: Class<out Activity>) {
        val screen = waitForScreen(type)
        if (!onMain { isSideways(screen) }) return
        instrumentation.uiAutomation.setRotation(UiAutomation.ROTATION_UNFREEZE)
        turn(landscape = false)
        waitForScreen(type, "upright again") { !isSideways(it) }
    }

    fun isDark(context: Context) =
        context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    fun isSideways(context: Context) = context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    /** Looks for it each time: Android makes a new one when the phone is turned or the text size changes. */
    fun <T : Activity> waitForScreen(type: Class<T>, how: String = "", check: (T) -> Boolean = { true }): T {
        var found: T? = null
        var since = 0L
        waitFor("${type.simpleName} is open $how") {
            val now = screens(Stage.RESUMED).filterIsInstance(type).firstOrNull { it.hasWindowFocus() && check(it) }
            // A late change of the theme or the text size makes a new one, so it has to stay the same for a moment.
            if (now == null || now !== found) since = SystemClock.uptimeMillis()
            found = now
            now != null && SystemClock.uptimeMillis() - since >= 600
        }
        return found!!
    }

    /** Only on the main thread. */
    private fun screens(vararg stages: Stage) =
        stages.flatMap { ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(it) }

    fun closeScreens() {
        fun open() = screens(Stage.CREATED, Stage.STARTED, Stage.RESUMED, Stage.PAUSED, Stage.STOPPED, Stage.RESTARTED)
        onMain { open().forEach { it.finish() } }
        waitFor("all screens are closed") { open().isEmpty() }
    }

    fun Activity.shows(id: Int) = findViewById<View>(id)?.isShown == true

    fun Activity.text(id: Int) = findViewById<TextView>(id).text.toString()

    fun Activity.tap(id: Int) {
        waitFor("there is something to tap") { shows(id) }
        onMain { findViewById<View>(id).performClick() }
    }

    /** With keys, as from a keyboard: the field itself decides what it takes. */
    fun Activity.type(id: Int, text: String) {
        onMain { findViewById<View>(id).requestFocus() }
        waitFor("the field has the focus") { hasWindowFocus() && findViewById<View>(id).isFocused }
        instrumentation.sendStringSync(text)
    }

    /** The first Back can close only the keyboard. */
    fun Activity.back() {
        repeat(3) {
            if (onMain { isFinishing || isDestroyed || !hasWindowFocus() }) return@repeat
            instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
            SystemClock.sleep(700)
        }
        waitFor("Back closes it") { isFinishing || isDestroyed }
    }

    // Pictures

    /** @param settle time for the last frame, and for the keyboard */
    fun screen(settle: Long = 700): Bitmap {
        SystemClock.sleep(settle)
        repeat(5) {
            instrumentation.uiAutomation.takeScreenshot()?.let { shot -> return shot.copy(Bitmap.Config.ARGB_8888, false) }
            SystemClock.sleep(500)
        }
        throw AssertionError("No screenshot")
    }

    /** run.sh takes them from there. */
    fun picture(name: String, bitmap: Bitmap, scale: Float = 0.5f) {
        val small = Bitmap.createScaledBitmap(bitmap, (bitmap.width * scale).toInt(), (bitmap.height * scale).toInt(), true)
        val folder = File(app.filesDir, "pictures").apply { mkdirs() }
        File(folder, "$name.jpg").outputStream().use { small.compress(Bitmap.CompressFormat.JPEG, 78, it) }
    }
}
