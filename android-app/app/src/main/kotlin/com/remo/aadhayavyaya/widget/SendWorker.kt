package com.remo.aadhayavyaya.widget

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.remo.aadhayavyaya.widget.core.Sender
import com.remo.aadhayavyaya.widget.core.isDue
import java.util.concurrent.TimeUnit

/**
 * Sends the queue as soon as there is internet. WorkManager keeps the order to do so over a restart of the
 * phone, and tries again with longer and longer pauses.
 */
class SendWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val store = Store.get(applicationContext)
        val login = inputData.getBoolean(LOGIN, false)
        val outcome = store.sender.run(check = login || checkIsDue(store), stopped = { isStopped })
        if (store.updateIsDue && !isStopped) store.askForUpdate() // the widget tells of a new version, too
        WidgetViews.updateAll(applicationContext)
        return when (outcome) {
            Sender.Outcome.DONE -> Result.success()
            Sender.Outcome.TRY_LATER -> Result.retry()
            // The queue is kept. While someone is logging in, look again for a quarter of an hour.
            Sender.Outcome.LOG_IN -> if (login && runAttemptCount < 12) Result.retry() else Result.success()
        }
    }

    companion object {
        private const val LOGIN = "login"
        private val CHECK_EVERY = TimeUnit.HOURS.toMillis(6)

        private fun checkIsDue(store: Store) = isDue(store.checkedAt, System.currentTimeMillis(), CHECK_EVERY)

        /** Right after a new expense: try now, also if an older attempt is in a pause. */
        fun sendNow(context: Context) = enqueue(context, "send", ExistingWorkPolicy.REPLACE, false)

        /** The browser does not say when the login is done, so ask for it a few times. */
        fun waitForLogin(context: Context) = enqueue(context, "login", ExistingWorkPolicy.REPLACE, true)

        /**
         * Makes sure that waiting expenses have a sender, and that new categories arrive.
         * Does nothing if there is nothing to do: work that ends can lead to another widget update,
         * and that must not start new work for ever.
         */
        fun ensure(context: Context) {
            val store = Store.get(context)
            val uid = store.uid ?: return
            if (checkIsDue(store) || store.updateIsDue || store.queue.waiting(uid).isNotEmpty()) enqueue(context, "send", ExistingWorkPolicy.KEEP, false)
        }

        private fun enqueue(context: Context, name: String, policy: ExistingWorkPolicy, login: Boolean) {
            val request = OneTimeWorkRequest.Builder(SendWorker::class.java)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.LINEAR, if (login) 12 else 30, TimeUnit.SECONDS)
                .setInputData(Data.Builder().putBoolean(LOGIN, login).build())
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(name, policy, request)
        }
    }
}
