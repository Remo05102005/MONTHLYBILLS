package com.remo.aadhayavyaya.widget

import android.content.Context
import android.content.SharedPreferences
import com.remo.aadhayavyaya.widget.core.Account
import com.remo.aadhayavyaya.widget.core.Categories
import com.remo.aadhayavyaya.widget.core.Category
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.ExpenseQueue
import com.remo.aadhayavyaya.widget.core.Form
import com.remo.aadhayavyaya.widget.core.HttpApi
import com.remo.aadhayavyaya.widget.core.Login
import com.remo.aadhayavyaya.widget.core.isDue
import com.remo.aadhayavyaya.widget.core.Look
import com.remo.aadhayavyaya.widget.core.Problem
import com.remo.aadhayavyaya.widget.core.Saving
import com.remo.aadhayavyaya.widget.core.Sender
import com.remo.aadhayavyaya.widget.core.Status
import com.remo.aadhayavyaya.widget.core.Update
import java.io.File
import java.io.IOException
import java.security.SecureRandom
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.TimeUnit

/** Set in build.gradle.kts, so that the tests on an emulator can have a server of their own. */
const val APP_URL = BuildConfig.APP_URL

/** Everything that the phone keeps. There is one, shared by the widget, the screens and the background work. */
class Store private constructor(context: Context) : Login, Form {
    private val prefs = context.getSharedPreferences("widget", Context.MODE_PRIVATE)
    private val random = SecureRandom()

    val queue = ExpenseQueue(File(context.filesDir, "queue"))
    private val api = HttpApi(APP_URL)
    val sender = Sender(queue, api, this)

    init {
        try {
            Saving.recover(queue, this)
        } catch (_: IOException) {
            // The queue cannot be read right now: the note stays for the next start.
        }
    }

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
        val last = uid ?: return
        prefs.edit().remove("uid").putString("lastUid", last).commit()
    }

    /** Whose expenses are typed here. After a logout still the last one's: a form can be open while the key is revoked. */
    private val owner get() = uid ?: prefs.getString("lastUid", null)

    /** The form. Only the main thread changes it. */
    var draft: Draft
        get() = Draft(
            category = prefs.getString("d.category", null),
            sub = prefs.getString("d.sub", null),
            amount = prefs.getString("d.amount", null).orEmpty(),
            note = prefs.getString("d.note", null).orEmpty(),
            saved = prefs.getString("d.saved", null),
            page = prefs.getInt("d.page", 0),
        ).fit(categories)
        set(d) {
            prefs.edit()
                .putString("d.category", d.category)
                .putString("d.sub", d.sub)
                .putString("d.amount", d.amount)
                .putString("d.note", d.note)
                .putString("d.saved", d.saved)
                .putInt("d.page", d.page)
                .remove("saving")
                .commit()
        }

    /**
     * The widget shows its form, and not only the logo, for [OPEN] after the last use. It is a time and not a yes or no,
     * so it also ends if the order to end it is lost, such as in a restart.
     */
    val openFor: Long
        get() = if (typing) open else (prefs.getLong("openedAt", 0) + open - System.currentTimeMillis()).let { if (it in 1..open) it else 0 }

    /** The small form is open over the widget: then the widget is in use, also while nothing is typed. */
    @Volatile var typing = false

    /** The widget is in use. */
    fun touch() = prefs.edit().putLong("openedAt", System.currentTimeMillis()).apply()

    /** What the widget knows about the server. */
    val status: Status
        get() = Status(
            last = Look.entries.firstOrNull { it.name == prefs.getString("s.last", null) } ?: Look.ONLINE,
            millis = prefs.getInt("s.millis", 0),
            began = prefs.getLong("s.began", 0),
            ended = prefs.getLong("s.ended", 0),
            queued = prefs.getBoolean("s.queued", false),
        )

    /** [heard] is called on the main thread. The phone does not hold on to it, so the caller has to. */
    fun hear(heard: SharedPreferences.OnSharedPreferenceChangeListener) = prefs.registerOnSharedPreferenceChangeListener(heard)

    fun ignore(heard: SharedPreferences.OnSharedPreferenceChangeListener) = prefs.unregisterOnSharedPreferenceChangeListener(heard)

    /** One change at a time: the check runs beside the main thread. */
    @Synchronized
    fun changeStatus(change: (Status) -> Status) {
        val s = change(status)
        prefs.edit()
            .putString("s.last", s.last.name)
            .putInt("s.millis", s.millis)
            .putLong("s.began", s.began)
            .putLong("s.ended", s.ended)
            .putBoolean("s.queued", s.queued)
            .commit()
    }

    override val begun: String? get() = prefs.getString("saving", null)

    override fun begin(id: String) = prefs.edit().putString("saving", id).commit()

    override fun finish(next: Draft) {
        draft = next
    }

    /**
     * Puts the form in the queue and empties it, so a second tap finds nothing to save.
     * False if the form is not complete. Throws an IOException if the phone cannot write it; the form stays.
     */
    @Throws(IOException::class)
    fun save(): Boolean {
        val d = draft
        if (!d.ready(categories)) return false
        Saving.save(d.toExpense(owner, Instant.now(), ZoneId.systemDefault(), random.nextInt(1_000_000)), queue, this)
        return true
    }

    /** The newest version that the website offered when it was asked last. */
    val update: Update?
        get() = prefs.getString("update.name", null)?.let { Update(prefs.getInt("update.code", 0), it) }

    val updateIsDue get() = isDue(prefs.getLong("update.at", 0), System.currentTimeMillis(), TimeUnit.HOURS.toMillis(6))

    /** What the website offered, if it is newer than this app. */
    val newVersion: Update? get() = update?.takeIf { it.code > BuildConfig.VERSION_CODE }

    /** Later was tapped for this version, less than two days ago. */
    val updateIsPutOff
        get() = prefs.getInt("later.code", 0) == update?.code &&
            !isDue(prefs.getLong("later.at", 0), System.currentTimeMillis(), TimeUnit.DAYS.toMillis(2))

    fun updateLater() {
        prefs.edit().putInt("later.code", update?.code ?: 0).putLong("later.at", System.currentTimeMillis()).apply()
    }

    /** Not on the main thread. Without an answer everything stays, the next start asks again, and it says false. */
    fun askForUpdate(): Boolean {
        val found = api.update() ?: return false
        prefs.edit()
            .putString("update.name", found.name)
            .putInt("update.code", found.code)
            .putLong("update.at", System.currentTimeMillis())
            .apply()
        return true
    }

    // ---- For the notifications (Notices.kt). Days are written like 2027-01-02 ----

    val addedDay: String? get() = prefs.getString("n.added", null)
    fun addedOn(day: String) = prefs.edit().putString("n.added", day).apply()

    val remindedDay: String? get() = prefs.getString("n.reminded", null)
    fun remindedOn(day: String) = prefs.edit().putString("n.reminded", day).apply()

    /** The problem that the person was told of, until it is over. */
    var problem: Problem?
        get() = Problem.entries.firstOrNull { it.name == prefs.getString("n.problem", null) }
        set(value) = prefs.edit().putString("n.problem", value?.name).apply()

    /** When the backup server first gave no answer. 0 if it answered the last time. */
    val backupFailedSince get() = prefs.getLong("n.backupFailed", 0)

    fun backupAnswered(works: Boolean, now: Long) {
        if (works) prefs.edit().remove("n.backupFailed").apply()
        else if (backupFailedSince !in 1..now) prefs.edit().putLong("n.backupFailed", now).apply()
    }

    /** The version that the person was told of. */
    var updateTold: Int
        get() = prefs.getInt("n.update", 0)
        set(value) = prefs.edit().putInt("n.update", value).apply()

    /** The app asks for the permission only once. Later it can be given in the settings. */
    var askedForNotices: Boolean
        get() = prefs.getBoolean("n.asked", false)
        set(value) = prefs.edit().putBoolean("n.asked", value).apply()

    companion object {
        const val OPEN = 10_000L

        /** The tests of the form make it longer. */
        @Volatile var open = OPEN

        @Volatile private var instance: Store? = null

        fun get(context: Context): Store = instance ?: synchronized(this) {
            instance ?: Store(context.applicationContext).also { instance = it }
        }
    }
}
