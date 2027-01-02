package com.remo.aadhayavyaya.widget

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.remo.aadhayavyaya.widget.core.Ping
import com.remo.aadhayavyaya.widget.core.Problem
import com.remo.aadhayavyaya.widget.core.Reminder
import com.remo.aadhayavyaya.widget.core.StatusCheck
import java.time.LocalDateTime
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

/**
 * The notifications of the phone: the evening reminder, a problem with the servers, and a new version. The phone makes
 * them itself, no server sends them. Each kind has its own switch in the settings of Android. Nothing here may ever
 * stop what it was called from, so a phone that refuses a notification just shows none.
 */
object Notices {
    private const val REMINDER = "reminder"
    private const val PROBLEM = "problem"
    private const val UPDATE = "update"
    private val IDS = mapOf(REMINDER to 1, PROBLEM to 2, UPDATE to 3)

    private fun manager(context: Context): NotificationManager = context.getSystemService(NotificationManager::class.java)

    /** From Android 13 on the person is asked first. */
    fun allowed(context: Context) = manager(context).areNotificationsEnabled()

    /** Also gives the settings of Android something to show. Doing it again changes nothing. */
    fun makeChannels(context: Context) {
        fun channel(id: String, name: Int, importance: Int) = NotificationChannel(id, context.getString(name), importance)
        manager(context).createNotificationChannels(
            listOf(
                channel(REMINDER, R.string.notice_reminder, NotificationManager.IMPORTANCE_DEFAULT),
                channel(PROBLEM, R.string.notice_problem, NotificationManager.IMPORTANCE_DEFAULT),
                channel(UPDATE, R.string.notice_update, NotificationManager.IMPORTANCE_LOW),
            ),
        )
    }

    private fun show(context: Context, kind: String, title: String, text: String, opens: Class<*>) {
        runCatching {
            makeChannels(context)
            val open = Intent(context, opens).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val id = IDS.getValue(kind)
            val notice = Notification.Builder(context, kind)
                .setSmallIcon(R.drawable.ic_notice)
                .setColor(context.getColor(R.color.cloth))
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(Notification.BigTextStyle().bigText(text))
                .setContentIntent(PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .build()
            manager(context).notify(id, notice)
        }
    }

    private fun hide(context: Context, kind: String) {
        runCatching { manager(context).cancel(IDS.getValue(kind)) }
    }

    // ---- The evening reminder ----

    /** Something was added on this phone, in the app or in the widget: no reminder today. */
    fun added(context: Context) {
        Store.get(context).addedOn(LocalDateTime.now().toLocalDate().toString())
        hide(context, REMINDER)
    }

    fun remind(context: Context, now: LocalDateTime = LocalDateTime.now()) {
        val store = Store.get(context)
        if (!allowed(context) || !Reminder.isDue(now, store.addedDay, store.remindedDay)) return
        store.remindedOn(now.toLocalDate().toString())
        show(context, REMINDER, context.getString(R.string.reminder_title), context.getString(R.string.reminder_text), AppActivity::class.java)
    }

    // ---- The servers ----

    /** What the web app found out about the backup, each time that it asked. */
    fun backup(context: Context, works: Boolean, on: Boolean, reason: String, lost: Int, now: Long = System.currentTimeMillis()) {
        val store = Store.get(context)
        store.backupAnswered(works, now)
        val found = Problem.of(on, reason, store.backupFailedSince, now)
        // Without an answer nothing is known, so what was told before stays.
        if (found != null || works) tell(context, found, lost)
    }

    /** What the phone itself found, while the app is closed. The web app knows more, so that stays. */
    fun server(context: Context, answers: Boolean) {
        val told = Store.get(context).problem
        if (answers && told == Problem.DOWN) tell(context, null)
        if (!answers && told == null) tell(context, Problem.DOWN)
    }

    /** Each problem is told once, until it is over. */
    private fun tell(context: Context, problem: Problem?, lost: Int = 0) {
        val store = Store.get(context)
        if (store.problem == problem) return
        if (problem == null) {
            store.problem = null
            return hide(context, PROBLEM)
        }
        if (!allowed(context)) return
        store.problem = problem
        val (title, text) = when (problem) {
            Problem.DOWN -> context.getString(R.string.problem_down) to context.getString(R.string.problem_down_text)
            Problem.NO_BACKUP -> context.getString(R.string.problem_no_backup) to context.getString(R.string.problem_no_backup_text)
            Problem.DAMAGED -> context.getString(R.string.problem_damaged) to
                if (lost > 0) context.resources.getQuantityString(R.plurals.problem_damaged_text, lost, lost) else context.getString(R.string.problem_damaged_some)
        }
        show(context, PROBLEM, title, text, AppActivity::class.java)
    }

    // ---- A new version ----

    /** Each version is told once. */
    fun update(context: Context) {
        val store = Store.get(context)
        val update = store.newVersion ?: return
        if (store.updateTold == update.code || store.updateIsPutOff || !allowed(context)) return
        store.updateTold = update.code
        show(context, UPDATE, context.getString(R.string.new_version, update.name), context.getString(R.string.update_tap), UpdateActivity::class.java)
    }

    fun updated(context: Context) = hide(context, UPDATE)

    // ---- The work behind them ----

    /** Makes sure that the phone looks by itself. Does nothing if it already does. */
    fun ensure(context: Context) {
        QuietWork.ensure(context) // first, see there
        val work = WorkManager.getInstance(context)
        work.enqueueUniquePeriodicWork(ReminderWork.NAME, ExistingPeriodicWorkPolicy.KEEP, ReminderWork.request())
        work.enqueueUniquePeriodicWork(WatchWork.NAME, ExistingPeriodicWorkPolicy.KEEP, WatchWork.request())
    }
}

/** Every evening. Android may bring it a little later, when the phone is taken in the hand. */
class ReminderWork(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        runCatching { Notices.remind(applicationContext) }
        // A day after this run would come later and later, so each run names the next evening itself.
        WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, request())
        return Result.success()
    }

    companion object {
        const val NAME = "reminder"

        fun request(): PeriodicWorkRequest = PeriodicWorkRequest.Builder(ReminderWork::class.java, 1, TimeUnit.DAYS)
            .setNextScheduleTimeOverride(Reminder.next(ZonedDateTime.now()).toInstant().toEpochMilli())
            .build()
    }
}

/** Four times a day, while there is internet: is there a new version, and does the server answer? It never touches the widget's status. */
class WatchWork(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val app = applicationContext
        val store = Store.get(app)
        if (store.updateIsDue) {
            val before = store.newVersion
            store.askForUpdate()
            if (store.newVersion != before) WidgetViews.updateAll(app)
        }
        Notices.update(app)
        when (StatusCheck(APP_URL) { StatusJob.hasInternet(app) }.run(store.key, ANSWER_LIMIT)) {
            is Ping.Online, Ping.NotConnected -> Notices.server(app, answers = true)
            // A short break is no news: only if it still is so after two more looks.
            Ping.ServerProblem -> if (runAttemptCount < 2) return Result.retry() else Notices.server(app, answers = false)
            Ping.NoInternet -> Unit
        }
        return Result.success()
    }

    companion object {
        const val NAME = "watch"
        private const val ANSWER_LIMIT = 15_000L

        fun request(): PeriodicWorkRequest = PeriodicWorkRequest.Builder(WatchWork::class.java, 6, TimeUnit.HOURS)
            .setInitialDelay(1, TimeUnit.HOURS) // the app itself has just looked
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.LINEAR, 15, TimeUnit.MINUTES)
            .build()
    }
}
