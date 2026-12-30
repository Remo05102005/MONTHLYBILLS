package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.content.SharedPreferences
import android.content.res.Configuration
import android.os.Bundle
import android.text.Editable
import android.text.InputFilter
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.Money
import com.remo.aadhayavyaya.widget.core.Status

/** The small form over the Home screen: a widget cannot take text itself. */
class EntryActivity : Activity() {
    private lateinit var other: EditText
    private lateinit var amount: EditText
    private lateinit var note: EditText
    private lateinit var save: View
    private lateinit var done: Button
    private lateinit var status: TextView
    private var saved = false

    /** Kept here, because the phone does not hold on to it. */
    private val statusChanged = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> showStatus() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_entry)
        // A floating window: the system keeps it above the keyboard and the navigation bar, and makes it lower if it has to.
        val widest = (MAX_WIDTH_DP * resources.displayMetrics.density).toInt()
        val width = if (resources.configuration.screenWidthDp > MAX_WIDTH_DP) widest else WindowManager.LayoutParams.MATCH_PARENT
        window.setLayout(width, WindowManager.LayoutParams.WRAP_CONTENT)
        window.setGravity(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL)
        setFinishOnTouchOutside(true)
        other = findViewById(R.id.entry_other)
        amount = findViewById(R.id.entry_amount)
        note = findViewById(R.id.entry_note)
        save = findViewById(R.id.entry_save)
        done = findViewById(R.id.entry_done)
        status = findViewById(R.id.entry_status)
        if (resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE) buttonsBeside()

        val draft = Store.get(this).draft
        findViewById<TextView>(R.id.entry_heading).text = draft.categoryText ?: getString(R.string.entry_title)
        amount.filters = arrayOf(InputFilter { source, start, end, dest, from, to ->
            val new = source.substring(start, end)
            val typed = Money.typed(new)
            when {
                !Draft.isAmount(dest.substring(0, from) + typed + dest.substring(to)) -> dest.subSequence(from, to) // the old text stays
                typed == new -> null // takes the change as it is
                else -> typed
            }
        })
        note.filters = arrayOf(InputFilter.LengthFilter(Draft.TEXT_LENGTH))
        other.filters = arrayOf(InputFilter.LengthFilter(Draft.TEXT_LENGTH))
        if (intent.action == OTHER) other.visibility = View.VISIBLE
        keepFocus()
        if (savedInstanceState == null) {
            amount.setText(draft.amount)
            note.setText(draft.note)
            other.setText(draft.typedName(Store.get(this).categories))
            val first = when (intent.action) {
                OTHER -> other
                NOTE -> note
                else -> amount
            }
            first.setSelection(first.text.length)
            first.requestFocus()
        }

        val watcher = object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable) = showSave()
        }
        amount.addTextChangedListener(watcher)
        other.addTextChangedListener(watcher)
        showSave()

        // After the first drawing, so the form never waits for the check, and not again when the phone is turned.
        if (savedInstanceState == null && intent.getBooleanExtra(CHECK, false)) {
            status.post {
                StatusJob.start(this)
                WidgetViews.updateAll(this)
                showStatus()
            }
            status.postDelayed(::showStatus, Status.LIMIT) // if the system holds the check back
        }

        val keyboardDone = TextView.OnEditorActionListener { _, action, _ ->
            (action == EditorInfo.IME_ACTION_DONE).also { if (it) finish() }
        }
        amount.setOnEditorActionListener(keyboardDone)
        note.setOnEditorActionListener(keyboardDone)
        done.setOnClickListener { finish() }
        save.setOnClickListener {
            keep()
            if (!saved && TapReceiver.save(this)) {
                saved = true
                WidgetViews.updateAll(this)
                finish()
            }
        }
    }

    /**
     * There is always a field to type into. Android 12 sometimes takes the focus away while the keyboard comes up, and
     * then the keyboard is there but what is typed goes nowhere.
     */
    private fun keepFocus() {
        var last: View = amount
        amount.viewTreeObserver.addOnGlobalFocusChangeListener { _, now ->
            if (now != null) last = now
            else last.post { if (!isFinishing && currentFocus == null) last.requestFocus() }
        }
    }

    /** On a phone held sideways, the keyboard leaves too little height for a field above the buttons. */
    private fun buttonsBeside() {
        val content = LinearLayout.LayoutParams.WRAP_CONTENT
        findViewById<LinearLayout>(R.id.entry_form).orientation = LinearLayout.HORIZONTAL
        findViewById<View>(R.id.entry_fields).layoutParams = LinearLayout.LayoutParams(0, content, 1f)
        findViewById<View>(R.id.entry_buttons).layoutParams =
            LinearLayout.LayoutParams(content, content).apply { gravity = Gravity.CENTER_VERTICAL }
        for (button in listOf(done, save)) {
            val old = button.layoutParams as LinearLayout.LayoutParams
            button.layoutParams = LinearLayout.LayoutParams(content, old.height).apply {
                marginStart = resources.getDimensionPixelSize(R.dimen.entry_gap)
                gravity = Gravity.CENTER_VERTICAL
            }
        }
    }

    /** The form in the widget with what is typed here. */
    private fun filled(): Draft {
        val draft = Store.get(this).draft.write(amount.text.toString(), note.text.toString())
        return if (intent.action == OTHER) draft.nameOther(other.text.toString(), Store.get(this).categories) else draft
    }

    /** Save is there only if nothing is missing. Until then Done, back to the widget, is the main button. */
    private fun showSave() {
        val ready = filled().ready(Store.get(this).categories)
        save.visibility = if (ready) View.VISIBLE else View.GONE
        done.setBackgroundResource(if (ready) R.drawable.box else R.drawable.button)
        done.setTextColor(getColor(if (ready) R.color.ink else R.color.on_accent))
    }

    override fun onStart() {
        super.onStart()
        Store.get(this).hear(statusChanged)
        showStatus()
    }

    private fun showStatus() {
        val told = WidgetViews.told(this)
        status.text = told?.first.orEmpty()
        if (told != null) status.setTextColor(getColor(told.second))
    }

    /** The manifest asks for the keyboard too, but over the Home screen some phones only bring it once the window has the focus. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) return
        askForKeyboard()
        // Android can drop the first request while the window is still coming up. If the keyboard is there, this changes nothing.
        amount.postDelayed({ if (hasWindowFocus() && !isFinishing) askForKeyboard() }, 400)
    }

    private fun askForKeyboard() {
        val field = currentFocus ?: return
        getSystemService(InputMethodManager::class.java)?.showSoftInput(field, 0)
    }

    private fun keep() {
        if (saved) return
        val store = Store.get(this)
        val next = filled()
        if (next != store.draft) store.draft = next
    }

    override fun onResume() {
        super.onResume()
        Store.get(this).typing = true
    }

    /** Also when it is closed with Back or by a tap beside it: what was typed is never lost. */
    override fun onPause() {
        super.onPause()
        keep()
        Store.get(this).typing = false
        Store.get(this).touch() // the widget shows what was typed
        if (isFinishing) WidgetViews.wave(this) else WidgetViews.updateAll(this)
    }

    override fun onStop() {
        super.onStop()
        Store.get(this).ignore(statusChanged)
        if (!isChangingConfigurations) finish()
    }

    companion object {
        private const val MAX_WIDTH_DP = 520
        const val CHECK = "check"
        const val AMOUNT = "com.remo.aadhayavyaya.widget.AMOUNT"
        const val OTHER = "com.remo.aadhayavyaya.widget.OTHER"
        const val NOTE = "com.remo.aadhayavyaya.widget.NOTE"
    }
}
