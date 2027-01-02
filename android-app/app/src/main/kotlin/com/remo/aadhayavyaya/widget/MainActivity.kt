package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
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

/** The settings of the widget: is it connected, what waits, and the version of the app. The app itself is AppActivity. */
class MainActivity : Activity() {
    private var checking = false
    private var lookingForUpdate = false

    /** Whether the server answered the last check. Null: there was none yet. */
    private var answered: Boolean? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        keepClearOfBars()
        findViewById<View>(R.id.connect).setOnClickListener { connect() }
        findViewById<View>(R.id.add_widget).setOnClickListener { AppActivity.addWidget(this) }
        findViewById<View>(R.id.open_app).setOnClickListener { open(null) }
        findViewById<View>(R.id.refused).setOnClickListener { showRefused() }
        findViewById<View>(R.id.others).setOnClickListener { showOthers() }
        for (id in listOf(R.id.update, R.id.check_update)) findViewById<View>(id).setOnClickListener { startActivity(Intent(this, UpdateActivity::class.java)) }
        findViewById<View>(R.id.notices).setOnClickListener { openNoticeSettings() }
        findViewById<TextView>(R.id.version).text = getString(R.string.version, BuildConfig.VERSION_NAME)
    }

    /** Back from the app, the login may be done: look at once. */
    override fun onResume() {
        super.onResume()
        check()
        lookForUpdate()
        show()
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

    private fun connect() = open(AppActivity.CONNECT)

    /** The app itself; it also has the login. */
    private fun open(action: String?) {
        startActivity(Intent(this, AppActivity::class.java).setAction(action))
        finish()
    }

    /** Android has a switch there for each kind, and one for all. */
    private fun openNoticeSettings() {
        runCatching { Notices.makeChannels(this) }
        val app = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
        runCatching { startActivity(app) }.onFailure { runCatching { startActivity(Intent(Settings.ACTION_SETTINGS)) } }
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
                if (!isDestroyed) show()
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
        text(R.id.update, store.newVersion?.let { getString(R.string.new_version, it.name) })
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
}
