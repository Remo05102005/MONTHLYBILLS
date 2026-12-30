package com.remo.aadhayavyaya.widget

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.remo.aadhayavyaya.widget.core.Ping
import com.remo.aadhayavyaya.widget.core.Status
import com.remo.aadhayavyaya.widget.core.StatusCheck
import kotlin.concurrent.thread

/**
 * The check after a tap in the widget that opens the small form: it asks the server, shows the result for a few
 * seconds in the widget and in the form, and goes back to the quiet animation. The form never waits for it.
 *
 * It is a job of the system and not work in the receiver of the tap: while a receiver is at work, the taps after it
 * have to wait, and the form would stand still. It is also not a WorkManager job: when WorkManager gets its first
 * job or ends its last one, the launcher loads the widget anew (see [QuietWork]), and that would cut the animation.
 * The job keeps the process alive until the last drawing. If the process dies anyway, the system starts the job
 * again, and it cleans up.
 */
class StatusJob : JobService() {
    private var worker: Thread? = null
    private var token = 0L

    override fun onStartJob(params: JobParameters): Boolean {
        val status = Store.get(this).status
        token = status.began
        val check = status.checking(System.currentTimeMillis())
        worker = thread(name = "status-job") {
            try {
                if (check) {
                    look(this, status.began)
                    Thread.sleep(Status.SHOW)
                }
                WidgetViews.updateAll(this)
                jobFinished(params, false)
            } catch (_: InterruptedException) {
                // Stopped by the system, or by a new check.
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        worker?.interrupt()
        // A newer check has a token of its own, so it is not touched.
        Store.get(this).changeStatus { it.cancel(token) }
        WidgetViews.updateAll(this)
        return false
    }

    companion object {
        /** WorkManager counts its jobs from 0, so this number is far away from them. */
        private const val ID = 1_900_000_000
        private const val ANSWER_LIMIT = 6_000L

        /** As long as the wave in res/animator takes. */
        private const val WAVE = 900L

        /** On the main thread, so two taps come one after the other and the second finds the check of the first. */
        fun start(context: Context) {
            val store = Store.get(context)
            val now = System.currentTimeMillis()
            if (store.status.checking(now)) return
            store.changeStatus { it.begin(now) }
            store.draft = store.draft.withoutSaved()

            val scheduler = context.getSystemService(JobScheduler::class.java)
            fun job() = JobInfo.Builder(ID, ComponentName(context, StatusJob::class.java))
            // Without a condition for the network: "No internet" is a result too.
            val started = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                scheduler.schedule(job().setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS ||
                    scheduler.schedule(job().build()) == JobScheduler.RESULT_SUCCESS
            } else {
                scheduler.schedule(job().setOverrideDeadline(0).build()) == JobScheduler.RESULT_SUCCESS
            }
            if (!started) store.changeStatus { it.cancel(now) }
            // If the system holds the job back, the widget still must not turn for ever.
            val app = context.applicationContext
            val unfinished = { store.status.let { it.began == now && it.ended < now } }
            Handler(Looper.getMainLooper()).postDelayed({ if (unfinished()) WidgetViews.updateAll(app) }, Status.LIMIT)
        }

        private fun look(context: Context, token: Long) {
            val store = Store.get(context)
            val ping = StatusCheck(APP_URL) { hasInternet(context) }.run(store.key, ANSWER_LIMIT)
            // A fast answer lets the wave through the widget end first.
            Thread.sleep((token + WAVE - System.currentTimeMillis()).coerceIn(0, WAVE))
            if (store.status.began != token) return
            when (ping) {
                is Ping.Online -> store.connected(ping.account)
                Ping.NotConnected -> store.disconnected()
                Ping.NoInternet, Ping.ServerProblem -> Unit
            }
            val waiting = store.queue.waiting(store.uid).size
            store.changeStatus { it.end(token, ping, System.currentTimeMillis(), waiting) }
            WidgetViews.updateAll(context)
            if (ping is Ping.Online && waiting > 0) SendWorker.sendNow(context)
        }

        /** Android tests each network itself; without that, a Wi-Fi network that leads nowhere would look like a fault of the server. */
        private fun hasInternet(context: Context): Boolean = try {
            val manager = context.getSystemService(ConnectivityManager::class.java)
            manager.getNetworkCapabilities(manager.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
        } catch (_: SecurityException) {
            false // a known fault of some Android 11 phones
        }
    }
}
