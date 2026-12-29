package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.format.DateUtils
import android.view.View
import android.view.WindowInsets
import android.widget.TextView
import android.widget.Toast
import com.remo.aadhayavyaya.widget.core.Expense
import com.remo.aadhayavyaya.widget.core.Sender
import java.io.IOException
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.concurrent.thread

/** The app itself: is it connected, connect it, add the widget, open the web app. */
class MainActivity : Activity() {
    private var checking = false
    private var lookingForUpdate = false
    private var visible = false

    /** Whether the server answered the last check. Null: there was none yet. */
    private var answered: Boolean? = null

    /** Connect was tapped in the widget: open the login, unless the check finds that it is done already. */
    private var askedToConnect = false
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        keepClearOfBars()
        findViewById<View>(R.id.connect).setOnClickListener { connect() }
        findViewById<View>(R.id.add_widget).setOnClickListener { addWidget() }
        findViewById<View>(R.id.open_app).setOnClickListener { open(APP_URL) }
        findViewById<View>(R.id.refused).setOnClickListener { showRefused() }
        findViewById<View>(R.id.others).setOnClickListener { showOthers() }
        findViewById<View>(R.id.update).setOnClickListener { open("$APP_URL/widgets") }
        if (savedInstanceState == null) connectIfAsked(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        connectIfAsked(intent)
    }

    /** Back from the browser, the login may be done: look at once. */
    override fun onResume() {
        super.onResume()
        visible = true
        check()
        lookForUpdate()
        show()
    }

    override fun onPause() {
        super.onPause()
        visible = false
    }

    override fun onDestroy() {
        super.onDestroy()
        main.removeCallbacksAndMessages(null)
    }

    /** From Android 15 on the screen reaches under the system bars. Before that, these insets are 0. */
    private fun keepClearOfBars() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        findViewById<View>(R.id.screen).setOnApplyWindowInsetsListener { view, insets ->
            val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsets.CONSUMED
        }
    }

    private fun connectIfAsked(intent: Intent) {
        // Not when the app is opened again from the list of recent apps, which repeats the old intent.
        val again = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (intent.action != CONNECT || again) return
        askedToConnect = true
        main.postDelayed(::openLoginIfAsked, 4_000) // weak internet: do not wait for the check any longer
    }

    private fun openLoginIfAsked() {
        if (!askedToConnect) return
        askedToConnect = false
        if (visible && Store.get(this).uid == null) connect()
    }

    private fun connect() {
        if (open(Store.get(this).loginUrl)) SendWorker.waitForLogin(this)
    }

    private fun open(address: String): Boolean = try {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(address)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show()
        false
    }

    private fun check() {
        if (checking) return
        checking = true
        val app = applicationContext
        thread {
            val store = Store.get(app)
            val before = store.checkedAt
            val outcome = store.sender.run(check = true)
            val reply = outcome == Sender.Outcome.LOG_IN || store.checkedAt != before
            if (outcome == Sender.Outcome.TRY_LATER) SendWorker.ensure(app)
            WidgetViews.updateAll(app)
            runOnUiThread {
                checking = false
                answered = reply
                if (!isDestroyed) {
                    show()
                    openLoginIfAsked()
                }
            }
        }
    }

    private fun lookForUpdate() {
        val store = Store.get(this)
        if (lookingForUpdate || !store.updateIsDue) return
        lookingForUpdate = true
        thread {
            store.askForUpdate()
            runOnUiThread {
                lookingForUpdate = false
                if (!isDestroyed) show()
            }
        }
    }

    private fun installedVersion(): Long {
        val info = packageManager.getPackageInfo(packageName, 0)
        @Suppress("DEPRECATION")
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()
    }

    /** When the server answered last, or that it does not. */
    private fun checkedLine(store: Store): String? {
        val now = System.currentTimeMillis()
        val at = store.checkedAt
        val last = when {
            store.uid == null || at !in 1..now -> null
            now - at < DateUtils.MINUTE_IN_MILLIS -> getString(R.string.just_now)
            else -> DateUtils.getRelativeTimeSpanString(at, now, DateUtils.MINUTE_IN_MILLIS)
        }?.let { getString(R.string.last_checked, it) }
        return when {
            checking -> getString(R.string.checking)
            answered == false -> listOfNotNull(getString(R.string.no_answer), last).joinToString("\n")
            else -> last
        }
    }

    private fun show() {
        val store = Store.get(this)
        val connected = store.uid != null
        text(R.id.status, getString(if (connected) R.string.connected else R.string.not_connected))
        findViewById<View>(R.id.status_dot).setBackgroundResource(if (connected) R.drawable.dot_on else R.drawable.dot_off)
        findViewById<View>(R.id.connect).visibility = if (connected) View.GONE else View.VISIBLE
        text(R.id.checked, checkedLine(store))
        text(R.id.update, store.update?.nameIfNewerThan(installedVersion())?.let { getString(R.string.new_version, it) })
        val waiting = store.queue.waiting(store.uid).size
        val others = store.queue.ofOthers(store.uid).size
        text(R.id.waiting, if (waiting > 0) resources.getQuantityString(R.plurals.waiting_long, waiting, waiting) else null)
        text(R.id.others, if (others > 0) resources.getQuantityString(R.plurals.others_long, others, others) else null)
        val refused = store.queue.refused(store.uid).size
        text(R.id.refused, if (refused > 0) resources.getQuantityString(R.plurals.refused_long, refused, refused) else null)
    }

    private fun text(id: Int, value: String?) {
        val view = findViewById<TextView>(id)
        if (view.text.toString() != value.orEmpty()) view.text = value // else TalkBack would read it out again
        view.visibility = if (value == null) View.GONE else View.VISIBLE
    }

    private fun addWidget() {
        val manager = getSystemService(AppWidgetManager::class.java)
        val asked = manager != null && manager.isRequestPinAppWidgetSupported &&
            manager.requestPinAppWidget(ComponentName(this, ExpenseWidget::class.java), null, null)
        if (!asked) Toast.makeText(this, R.string.add_by_hand, Toast.LENGTH_LONG).show()
    }

    /** Expenses that the database did not take: the person decides. */
    private fun showRefused() {
        val queue = Store.get(this).queue
        val list = queue.refused(Store.get(this).uid)
        if (list.isEmpty()) return show()
        AlertDialog.Builder(this)
            .setTitle(R.string.refused_title)
            .setMessage(lines(list))
            .setPositiveButton(R.string.try_again) { _, _ -> change { queue.retryRefused(); SendWorker.sendNow(this) } }
            .setNegativeButton(R.string.remove) { _, _ -> change { list.forEach { queue.remove(it.id) } } }
            .setNeutralButton(R.string.cancel, null)
            .show()
    }

    /** They wait until that account is connected again, which may never be: they can be removed here. */
    private fun showOthers() {
        val queue = Store.get(this).queue
        val list = queue.ofOthers(Store.get(this).uid)
        if (list.isEmpty()) return show()
        AlertDialog.Builder(this)
            .setTitle(R.string.others_title)
            .setMessage(lines(list))
            .setNegativeButton(R.string.remove) { _, _ -> change { list.forEach { queue.remove(it.id) } } }
            .setNeutralButton(R.string.cancel, null)
            .show()
    }

    private fun lines(list: List<Expense>): String {
        val day = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
        return list.joinToString("\n") { it.label + ", " + day.format(it.day(ZoneId.systemDefault())) }
    }

    private fun change(work: () -> Unit) {
        try {
            work()
        } catch (_: IOException) {
            Toast.makeText(this, R.string.not_changed, Toast.LENGTH_LONG).show()
        }
        WidgetViews.updateAll(this)
        show()
    }

    companion object {
        const val CONNECT = "com.remo.aadhayavyaya.widget.CONNECT"
    }
}
