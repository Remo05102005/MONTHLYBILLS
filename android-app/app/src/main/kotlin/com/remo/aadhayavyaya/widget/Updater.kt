package com.remo.aadhayavyaya.widget

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import com.remo.aadhayavyaya.widget.core.Link
import com.remo.aadhayavyaya.widget.core.NoAnswer
import com.remo.aadhayavyaya.widget.core.Update
import com.remo.aadhayavyaya.widget.core.download
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

/**
 * Updates the app from the website, without a browser. Android itself makes sure that a new version has the same
 * signature as the one on the phone, and keeps everything that the app has stored.
 *
 * From Android 12 on it goes without another question. Before that, or if the phone wants it so, Android asks.
 */
object Updater {
    sealed interface State {
        data object Looking : State
        data class UpToDate(val name: String) : State
        data class Found(val update: Update) : State
        data class Downloading(val update: Update, val percent: Int) : State
        data class Installing(val update: Update) : State

        /** Android wants to ask the person: a screen of ours has to open [question]. */
        data class Asks(val update: Update, val question: Intent) : State

        /** @param update null if it is not even known whether there is one */
        data class Failed(val update: Update?, val text: Int) : State
    }

    private val main = Handler(Looper.getMainLooper())

    /** Only on the main thread, like everything here that is not private. */
    var state: State = State.Looking
        private set

    /** The screen that shows it, if there is one. */
    var screen: (() -> Unit)? = null

    private fun set(next: State) {
        state = next
        screen?.invoke()
    }

    private val busy get() = state is State.Downloading || state is State.Installing || state is State.Asks

    /** Asks the website for the newest version. */
    fun look(context: Context) {
        if (busy) return
        val app = context.applicationContext
        set(State.Looking)
        thread {
            val store = Store.get(app)
            val answered = store.askForUpdate()
            WidgetViews.updateAll(app)
            main.post {
                if (state != State.Looking) return@post
                val found = store.newVersion
                set(if (found != null) State.Found(found) else if (answered) State.UpToDate(BuildConfig.VERSION_NAME) else State.Failed(null, R.string.update_no_answer))
            }
        }
    }

    /** Gets the new version and gives it to Android. The person has allowed it before. */
    fun start(context: Context, update: Update) {
        if (busy) return
        val app = context.applicationContext
        set(State.Downloading(update, -1))
        thread {
            val problem = try {
                val file = File(folder(app), "${update.code}.apk")
                if (!isNewer(app, file)) {
                    folder(app).listFiles()?.forEach { it.delete() }
                    download(APP_URL + Link.APK, file) { percent -> main.post { set(State.Downloading(update, percent)) } }
                }
                if (isNewer(app, file)) {
                    main.post { set(State.Installing(update)) }
                    install(app, file)
                    null
                } else {
                    file.delete()
                    R.string.update_bad_file
                }
            } catch (_: NoAnswer) {
                R.string.update_no_answer
            } catch (_: IOException) {
                R.string.update_no_room
            } catch (_: Exception) { // some phones forbid it altogether
                R.string.update_refused
            }
            if (problem != null) main.post { set(State.Failed(update, problem)) }
        }
    }

    /** The question of Android was opened, and will be answered or not. */
    fun asked() {
        val now = state as? State.Asks ?: return
        set(State.Installing(now.update))
    }

    /** Nobody heard of the installation for a while: let the person try again. */
    fun giveUp() {
        val now = state as? State.Installing ?: return
        set(State.Found(now.update))
    }

    private fun folder(context: Context) = File(context.cacheDir, "update").apply { mkdirs() }

    /** Whether the file is this app in a newer version, and complete. */
    private fun isNewer(context: Context, file: File): Boolean {
        if (!file.isFile) return false
        val info = context.packageManager.getPackageArchiveInfo(file.path, 0) ?: return false
        return info.packageName == context.packageName && code(info) > BuildConfig.VERSION_CODE
    }

    private fun code(info: PackageInfo): Long =
        @Suppress("DEPRECATION")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()

    @Throws(IOException::class)
    private fun install(context: Context, file: File) {
        val installer = context.packageManager.packageInstaller
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            setSize(file.length())
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        try {
            installer.openSession(id).use { session ->
                session.openWrite("app", 0, file.length()).use { out ->
                    file.inputStream().use { it.copyTo(out) }
                    session.fsync(out)
                }
                val answer = Intent(context, UpdateReceiver::class.java).setAction(UpdateReceiver.ANSWER)
                // Android writes its answer into it, so it must be changeable. It can only come to our own receiver.
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
                session.commit(PendingIntent.getBroadcast(context, id, answer, flags).intentSender)
            }
        } catch (e: Exception) {
            runCatching { installer.abandonSession(id) }
            throw e
        }
    }

    /** What Android says about the installation. */
    fun answer(intent: Intent) {
        val update = when (val now = state) {
            is State.Installing -> now.update
            is State.Asks -> now.update
            else -> return
        }
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val question = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                set(if (question != null) State.Asks(update, question) else State.Failed(update, R.string.update_refused))
            }
            PackageInstaller.STATUS_SUCCESS -> set(State.UpToDate(update.name))
            PackageInstaller.STATUS_FAILURE_ABORTED -> set(State.Found(update)) // the person said no
            PackageInstaller.STATUS_FAILURE_STORAGE -> set(State.Failed(update, R.string.update_no_room))
            PackageInstaller.STATUS_FAILURE_CONFLICT -> set(State.Failed(update, R.string.update_other_key))
            PackageInstaller.STATUS_FAILURE_INVALID, PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> set(State.Failed(update, R.string.update_bad_file))
            else -> set(State.Failed(update, R.string.update_refused))
        }
    }

    /** The new version runs for the first time. */
    fun updated(context: Context) {
        folder(context).deleteRecursively()
        Notices.updated(context)
        Notices.ensure(context)
        WidgetViews.updateAll(context)
        SendWorker.ensure(context)
        Toast.makeText(context.applicationContext, context.getString(R.string.updated, BuildConfig.VERSION_NAME), Toast.LENGTH_LONG).show()
    }
}

/** Closed to other apps; Android itself gets through. */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ANSWER -> Updater.answer(intent)
            Intent.ACTION_MY_PACKAGE_REPLACED -> Updater.updated(context)
        }
    }

    companion object {
        const val ANSWER = "com.remo.aadhayavyaya.widget.INSTALL_ANSWER"
    }
}
