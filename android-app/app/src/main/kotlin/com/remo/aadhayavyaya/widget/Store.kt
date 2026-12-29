package com.remo.aadhayavyaya.widget

import android.content.Context
import com.remo.aadhayavyaya.widget.core.Account
import com.remo.aadhayavyaya.widget.core.Categories
import com.remo.aadhayavyaya.widget.core.Category
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.ExpenseQueue
import com.remo.aadhayavyaya.widget.core.HttpApi
import com.remo.aadhayavyaya.widget.core.Login
import com.remo.aadhayavyaya.widget.core.Money
import com.remo.aadhayavyaya.widget.core.Sender
import java.io.File
import java.io.IOException
import java.security.SecureRandom
import java.time.Instant
import java.time.ZoneId
import java.util.Locale

/** Set in build.gradle.kts, so that the tests on an emulator can have a server of their own. */
const val APP_URL = BuildConfig.APP_URL

/** Everything that the phone keeps. There is one, shared by the widget, the screens and the background work. */
class Store private constructor(context: Context) : Login {
    private val prefs = context.getSharedPreferences("widget", Context.MODE_PRIVATE)
    private val random = SecureRandom()

    val queue = ExpenseQueue(File(context.filesDir, "queue"))
    val sender = Sender(queue, HttpApi(APP_URL), this)

    /** Made on this phone and kept. It works once the person logs in to the web app with it. */
    override val key: String
        @Synchronized get() = prefs.getString("key", null) ?: ByteArray(20).also { random.nextBytes(it) }
            .joinToString("") { "%02x".format(Locale.ROOT, it.toInt() and 0xff) }
            .also { prefs.edit().putString("key", it).commit() }

    /** The part after "#" stays in the browser; it is never sent to a web server. */
    val loginUrl get() = "$APP_URL/connect-widget?from=app#$key"

    val uid: String? get() = prefs.getString("uid", null)

    override val account: Account? get() = uid?.let { Account(it, categories) }

    /** Kept after a logout, so the form does not change. */
    val categories: List<Category>
        get() = prefs.getString("categories", null)?.let { runCatching { Categories.read(it) }.getOrNull() } ?: Categories.BUILT_IN

    /** When the account was last seen, in milliseconds. */
    val checkedAt get() = prefs.getLong("checkedAt", 0)

    override fun connected(account: Account) {
        prefs.edit()
            .putString("uid", account.uid)
            .putString("categories", Categories.write(account.categories))
            .putLong("checkedAt", System.currentTimeMillis())
            .commit()
    }

    override fun disconnected() {
        prefs.edit().remove("uid").commit()
    }

    /** The form. Only the main thread changes it. */
    var draft: Draft
        get() = Draft(
            category = prefs.getString("d.category", null),
            sub = prefs.getString("d.sub", null),
            amount = prefs.getString("d.amount", null).orEmpty(),
            note = prefs.getString("d.note", null).orEmpty(),
            saved = prefs.getString("d.saved", null),
            page = prefs.getInt("d.page", 0),
        )
        set(d) {
            prefs.edit()
                .putString("d.category", d.category)
                .putString("d.sub", d.sub)
                .putString("d.amount", d.amount)
                .putString("d.note", d.note)
                .putString("d.saved", d.saved)
                .putInt("d.page", d.page)
                .commit()
        }

    /**
     * Puts the form in the queue and empties it, so a second tap finds nothing to save.
     * False if the form is not complete. Throws an IOException if the phone cannot write it; the form stays.
     */
    @Throws(IOException::class)
    fun save(): Boolean {
        val d = draft
        if (!d.ready(categories)) return false
        val expense = d.toExpense(uid, Instant.now(), ZoneId.systemDefault(), random.nextInt(1_000_000))
        queue.add(expense)
        draft = Draft(saved = Money.rupees(expense.amount))
        return true
    }

    companion object {
        @Volatile private var instance: Store? = null

        fun get(context: Context): Store = instance ?: synchronized(this) {
            instance ?: Store(context.applicationContext).also { instance = it }
        }
    }
}
