package com.remo.aadhayavyaya.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Called by the system: the widget was added or resized, or 6 hours have passed. */
class ExpenseWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        WidgetViews.updateAll(context)
        Notices.ensure(context)
        SendWorker.ensure(context)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        WidgetViews.updateAll(context)
    }
}

/**
 * Work that never comes: it is due in ten years and does nothing. When WorkManager gets its first job or ends its
 * last one, it switches a part of itself on or off. Android then takes the app for changed, and the launcher loads
 * the widget anew: it would flicker after each saved expense, in the middle of the check mark. With one job always
 * there, nothing is switched. It costs one line in the system's list.
 */
class QuietWork(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result = Result.success()

    companion object {
        fun ensure(context: Context) {
            val request = OneTimeWorkRequest.Builder(QuietWork::class.java).setInitialDelay(3650, TimeUnit.DAYS).build()
            WorkManager.getInstance(context).enqueueUniqueWork("quiet", ExistingWorkPolicy.KEEP, request)
        }
    }
}

/** A tap in the widget. What was tapped is in the address: tap:/pick/Milk */
class TapReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val (what, name) = intent.data?.pathSegments?.let { it.firstOrNull() to it.getOrNull(1) } ?: return
        val store = Store.get(context)
        if (what == LOGO) return WidgetViews.updateAll(context)
        store.touch()
        val draft = store.draft
        when (what) {
            OPEN -> return open(context)
            PICK -> store.draft = draft.pick(name ?: return, store.categories)
            PICK_SUB -> store.draft = draft.pickSub(name ?: return)
            CATEGORY -> store.draft = draft.openCategory()
            MORE -> store.draft = draft.nextPage()
            SAVE -> if (save(context)) return WidgetViews.wave(context)
        }
        WidgetViews.updateAll(context)
    }

    /** From the logo to the form, with everything that was in it. Then one check, and with it the wave through the form. */
    private fun open(context: Context) {
        val app = context.applicationContext
        val store = Store.get(app)
        store.draft = store.draft.withoutSaved()
        WidgetViews.updateAll(app)
        // The wave needs the form to be there first.
        Handler(Looper.getMainLooper()).postDelayed({
            if (store.uid == null) return@postDelayed
            StatusJob.start(app)
            WidgetViews.updateAll(app)
        }, 250)
    }

    companion object {
        const val OPEN = "open"
        const val LOGO = "logo"
        const val PICK = "pick"
        const val PICK_SUB = "sub"
        const val CATEGORY = "category"
        const val MORE = "more"
        const val SAVE = "save"

        /** Saves the form, from the widget or from the small form. False if it is not complete or the phone is full. */
        fun save(context: Context): Boolean {
            val store = Store.get(context)
            try {
                if (!store.save()) {
                    store.draft = store.draft.withoutSaved()
                    return false
                }
            } catch (_: IOException) {
                Toast.makeText(context.applicationContext, R.string.not_saved, Toast.LENGTH_LONG).show()
                return false
            }
            store.changeStatus { it.copy(queued = true) }
            SendWorker.sendNow(context)
            Notices.added(context)
            return true
        }
    }
}
