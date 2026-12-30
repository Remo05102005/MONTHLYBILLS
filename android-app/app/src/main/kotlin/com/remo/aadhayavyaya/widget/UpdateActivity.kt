package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ProgressBar
import android.widget.TextView
import com.remo.aadhayavyaya.widget.core.Update

/** The small window that updates the app: over the app itself, or over the Home screen when it comes from the widget. */
class UpdateActivity : Activity() {
    private val main = Handler(Looper.getMainLooper())

    /** The person is in the settings to allow it. On Android 11 the app is ended meanwhile, so it is kept. */
    private var allowing = false
    private var visible = false
    private val giveUp = Runnable { Updater.giveUp() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_update)
        val widest = (MAX_WIDTH_DP * resources.displayMetrics.density).toInt()
        val width = if (resources.configuration.screenWidthDp > MAX_WIDTH_DP) widest else WindowManager.LayoutParams.MATCH_PARENT
        window.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT)
        setFinishOnTouchOutside(false)
        allowing = savedInstanceState?.getBoolean(ALLOWING) ?: false
        if (savedInstanceState == null) Updater.look(this)
        else if (Updater.state == Updater.State.Looking) Updater.look(this) // the app was ended meanwhile
    }

    override fun onStart() {
        super.onStart()
        Updater.screen = ::show
    }

    override fun onResume() {
        super.onResume()
        visible = true
        show()
    }

    override fun onPause() {
        super.onPause()
        visible = false
    }

    override fun onStop() {
        super.onStop()
        Updater.screen = null
        main.removeCallbacks(giveUp)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(ALLOWING, allowing)
    }

    private fun show() {
        main.removeCallbacks(giveUp)
        val state = Updater.state
        if (state is Updater.State.Found && allowing && visible) {
            allowing = false
            if (allowed()) return Updater.start(this, state.update) // back from the settings: go on
        }
        when (state) {
            Updater.State.Looking -> text(getString(R.string.update_looking), null, -1)
            is Updater.State.UpToDate -> text(getString(R.string.up_to_date), getString(R.string.version, state.name))
            is Updater.State.Found -> found(state.update)
            is Updater.State.Downloading -> text(getString(R.string.new_version, state.update.name), getString(R.string.update_downloading), state.percent)
            is Updater.State.Installing -> {
                text(getString(R.string.new_version, state.update.name), getString(R.string.update_installing), -1)
                main.postDelayed(giveUp, 60_000)
            }
            is Updater.State.Asks -> {
                text(getString(R.string.new_version, state.update.name), getString(R.string.update_installing), -1)
                if (visible) ask(state.question)
            }
            is Updater.State.Failed -> {
                text(getString(R.string.update_failed), getString(state.text))
                go(R.string.try_again) { if (state.update != null) begin(state.update) else Updater.look(this) }
            }
        }
    }

    private fun found(update: Update) {
        val hint = if (allowed()) R.string.update_about else R.string.update_allow
        text(getString(R.string.new_version, update.name), getString(hint))
        go(if (allowed()) R.string.update_now else R.string.open_settings) { begin(update) }
    }

    /** Android lets an app install its updates only after the person switched that on, once. */
    private fun allowed() = packageManager.canRequestPackageInstalls()

    private fun begin(update: Update) {
        if (allowed()) return Updater.start(this, update)
        allowing = true
        val page = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))
        try {
            startActivity(page)
        } catch (_: ActivityNotFoundException) {
            runCatching { startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }
        }
        // After a failure, the way back has to lead to the new version and not to the failure.
        if (Updater.state is Updater.State.Failed) Updater.look(this)
    }

    private fun ask(question: Intent) {
        Updater.asked()
        try {
            startActivity(question)
        } catch (_: Exception) {
            Updater.giveUp()
        }
    }

    /** @param percent null for no bar, -1 for a bar without a number */
    private fun text(title: String, text: String?, percent: Int? = null) {
        change(R.id.update_title, title)
        change(R.id.update_text, text)
        findViewById<ProgressBar>(R.id.update_progress).apply {
            visibility = if (percent == null) View.GONE else View.VISIBLE
            isIndeterminate = percent == -1
            if (percent != null && percent >= 0) progress = percent
        }
        findViewById<View>(R.id.update_go).visibility = View.GONE
        findViewById<Button>(R.id.update_close).apply {
            setText(if (Updater.state is Updater.State.Found) R.string.later else R.string.close)
            setOnClickListener { finish() }
        }
    }

    private fun change(id: Int, value: String?) {
        val view = findViewById<TextView>(id)
        if (view.text.toString() != value.orEmpty()) view.text = value // else TalkBack would read it out again
        view.visibility = if (value == null) View.GONE else View.VISIBLE
    }

    private fun go(name: Int, work: () -> Unit) = findViewById<Button>(R.id.update_go).run {
        setText(name)
        visibility = View.VISIBLE
        setOnClickListener { work() }
    }

    companion object {
        private const val MAX_WIDTH_DP = 520
        private const val ALLOWING = "allowing"
    }
}
