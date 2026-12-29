package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.TextView
import android.widget.Toast
import com.remo.aadhayavyaya.widget.core.Sender
import kotlin.concurrent.thread

/** The app itself: is it connected, connect it, add the widget, open the web app. */
class MainActivity : Activity() {
    private var checking = false
    private var visible = false

    /** Connect was tapped in the widget: open the login, unless the check finds that it is done already. */
    private var askedToConnect = false
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        findViewById<View>(R.id.connect).setOnClickListener { connect() }
        findViewById<View>(R.id.add_widget).setOnClickListener { addWidget() }
        findViewById<View>(R.id.open_app).setOnClickListener { open(APP_URL) }
        findViewById<View>(R.id.refused).setOnClickListener { showRefused() }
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
        show()
        check()
    }

    override fun onPause() {
        super.onPause()
        visible = false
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
            val outcome = store.sender.run(check = true)
            if (outcome == Sender.Outcome.TRY_LATER) SendWorker.ensure(app)
            WidgetViews.updateAll(app)
            runOnUiThread {
                checking = false
                if (!isDestroyed) {
                    show()
                    openLoginIfAsked()
                }
            }
        }
    }

    private fun show() {
        val store = Store.get(this)
        val connected = store.uid != null
        text(R.id.status, getString(if (connected) R.string.connected else R.string.not_connected))
        findViewById<View>(R.id.status_dot).setBackgroundResource(if (connected) R.drawable.dot_on else R.drawable.dot_off)
        findViewById<View>(R.id.connect).visibility = if (connected) View.GONE else View.VISIBLE
        val waiting = store.queue.waiting(store.uid).size
        val others = store.queue.ofOthers(store.uid).size
        text(R.id.waiting, if (waiting > 0) resources.getQuantityString(R.plurals.waiting_long, waiting, waiting) else null)
        text(R.id.others, if (others > 0) resources.getQuantityString(R.plurals.others_long, others, others) else null)
        val refused = store.queue.refused(store.uid).size
        text(R.id.refused, if (refused > 0) resources.getQuantityString(R.plurals.refused_long, refused, refused) else null)
    }

    private fun text(id: Int, value: String?) {
        val view = findViewById<TextView>(id)
        view.text = value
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
            .setMessage(list.joinToString("\n") { it.label + ", " + it.date.take(10) })
            .setPositiveButton(R.string.try_again) { _, _ ->
                queue.retryRefused()
                SendWorker.sendNow(this)
                show()
            }
            .setNegativeButton(R.string.remove) { _, _ ->
                list.forEach { queue.remove(it.id) }
                show()
            }
            .setNeutralButton(R.string.cancel, null)
            .show()
    }

    companion object {
        const val CONNECT = "com.remo.aadhayavyaya.widget.CONNECT"
    }
}
