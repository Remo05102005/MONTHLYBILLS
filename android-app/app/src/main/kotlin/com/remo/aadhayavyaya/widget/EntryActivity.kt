package com.remo.aadhayavyaya.widget

import android.app.Activity
import android.os.Bundle
import android.text.Editable
import android.text.InputFilter
import android.text.TextWatcher
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.TextView
import com.remo.aadhayavyaya.widget.core.Draft

/** The small form over the Home screen: a widget cannot take text itself. */
class EntryActivity : Activity() {
    private lateinit var other: EditText
    private lateinit var amount: EditText
    private lateinit var note: EditText
    private lateinit var save: View
    private var saved = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_entry)
        window.setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT)
        setFinishOnTouchOutside(true)
        other = findViewById(R.id.entry_other)
        amount = findViewById(R.id.entry_amount)
        note = findViewById(R.id.entry_note)
        save = findViewById(R.id.entry_save)

        val draft = Store.get(this).draft
        findViewById<TextView>(R.id.entry_heading).text = draft.categoryText ?: getString(R.string.entry_title)
        amount.filters = arrayOf(InputFilter { source, start, end, dest, from, to ->
            val next = dest.substring(0, from) + source.substring(start, end) + dest.substring(to)
            // Null takes the change. Otherwise the old text stays.
            if (Draft.isAmount(next)) null else dest.subSequence(from, to)
        })
        note.filters = arrayOf(InputFilter.LengthFilter(Draft.TEXT_LENGTH))
        other.filters = arrayOf(InputFilter.LengthFilter(Draft.TEXT_LENGTH))
        if (intent.action == OTHER) other.visibility = View.VISIBLE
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

        val done = TextView.OnEditorActionListener { _, action, _ ->
            (action == EditorInfo.IME_ACTION_DONE).also { if (it) finish() }
        }
        amount.setOnEditorActionListener(done)
        note.setOnEditorActionListener(done)
        findViewById<View>(R.id.entry_done).setOnClickListener { finish() }
        save.setOnClickListener {
            keep()
            if (!saved && TapReceiver.save(this)) {
                saved = true
                WidgetViews.updateAll(this)
                finish()
            }
        }
    }

    /** The form in the widget with what is typed here. */
    private fun filled(): Draft {
        val draft = Store.get(this).draft.write(amount.text.toString(), note.text.toString())
        return if (intent.action == OTHER) draft.nameOther(other.text.toString(), Store.get(this).categories) else draft
    }

    /** Save is there only if nothing is missing; else Done leads back to the widget. */
    private fun showSave() {
        save.visibility = if (filled().ready(Store.get(this).categories)) View.VISIBLE else View.GONE
    }

    private fun keep() {
        if (saved) return
        val store = Store.get(this)
        val next = filled()
        if (next != store.draft) store.draft = next
    }

    /** Also when it is closed with Back or by a tap beside it: what was typed is never lost. */
    override fun onPause() {
        super.onPause()
        keep()
        WidgetViews.updateAll(this)
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) finish()
    }

    companion object {
        const val AMOUNT = "com.remo.aadhayavyaya.widget.AMOUNT"
        const val OTHER = "com.remo.aadhayavyaya.widget.OTHER"
        const val NOTE = "com.remo.aadhayavyaya.widget.NOTE"
    }
}
