package com.remo.aadhayavyaya.widget

import android.accessibilityservice.AccessibilityService
import android.app.NotificationManager
import android.os.Build
import android.os.SystemClock
import android.webkit.WebView
import androidx.webkit.WebViewFeature
import androidx.work.WorkInfo
import androidx.work.WorkManager
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import java.time.LocalDateTime

/** The notifications. Android's question for the permission comes last: once it is given, it cannot be taken away in a test. */
class NoticeTest : PhoneTest() {
    private val manager = app.getSystemService(NotificationManager::class.java)
    private val evening = LocalDateTime.parse("2027-01-02T21:05:00")
    private val day = 24 * 3600 * 1000L

    private fun allow() {
        if (Build.VERSION.SDK_INT >= 33) shell("pm grant ${app.packageName} android.permission.POST_NOTIFICATIONS")
        waitFor("it is allowed") { Notices.allowed(app) }
    }

    private fun titles() = manager.activeNotifications.map { it.notification.extras.getString("android.title") }

    private fun waitForNotices(vararg ids: Int) {
        val titles = ids.map { app.getString(it) }.toSet()
        waitFor("the notifications are $titles") { titles().toSet() == titles }
    }

    /** Android shows and removes them a moment after it was told to. */
    private fun clear() {
        manager.cancelAll()
        waitForNotices()
    }

    private fun staysEmpty() {
        SystemClock.sleep(1000)
        assertTrue("nothing new: ${titles()}", titles().isEmpty())
    }

    @Before
    @After
    fun none() = clear()

    @Test
    fun remindsInTheEveningUnlessSomethingWasAdded() {
        allow()
        Notices.remind(app, evening)
        waitForNotices(R.string.reminder_title)
        instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
        picture("notice-1-reminder", screen(2000))
        instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        Notices.added(app)
        waitForNotices()
        Notices.remind(app, LocalDateTime.now().withHour(22))
        staysEmpty()
    }

    @Test
    fun tellsOfProblemsOnceAndTakesThemBack() {
        allow()
        Notices.server(app, answers = false)
        waitForNotices(R.string.problem_down)
        clear()
        Notices.server(app, answers = false)
        staysEmpty()
        Notices.server(app, answers = true)
        Notices.backup(app, works = true, on = true, reason = "damaged", lost = 3)
        waitForNotices(R.string.problem_damaged)
        instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
        picture("notice-2-problem", screen(2000))
        instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        Notices.server(app, answers = true) // knows nothing of lost entries
        waitForNotices(R.string.problem_damaged)
        Notices.backup(app, works = true, on = false, reason = "", lost = 0)
        waitForNotices()
        Notices.backup(app, works = false, on = false, reason = "", lost = 0, now = day)
        staysEmpty()
        Notices.backup(app, works = false, on = false, reason = "", lost = 0, now = 4 * day)
        waitForNotices(R.string.problem_no_backup)
    }

    @Test
    fun tellsOfANewVersionOnce() {
        allow()
        startServer().newest = 9_999
        assertTrue(store.askForUpdate())
        Notices.update(app)
        waitFor("it is there") { titles() == listOf(app.getString(R.string.new_version, "9.9")) }
        clear()
        Notices.update(app)
        staysEmpty()
    }

    @Test
    fun theWorkIsPlanned() {
        Notices.ensure(app)
        Notices.ensure(app)
        for (name in listOf(ReminderWork.NAME, WatchWork.NAME)) {
            val work = WorkManager.getInstance(app).getWorkInfosForUniqueWork(name).get()
            assertEquals(name, listOf(WorkInfo.State.ENQUEUED), work.map { it.state })
            assertTrue("$name is later", work[0].nextScheduleTimeMillis > System.currentTimeMillis())
        }
    }

    @Test
    fun whatThePageTellsArrives() {
        assumeTrue(runCatching { android.webkit.WebSettings.getDefaultUserAgent(app) }.isSuccess && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
        startServer()
        val screen = open<AppActivity>()
        fun web() = screen.findViewById<android.view.ViewGroup>(R.id.page).getChildAt(0) as WebView
        waitFor("the page is open") { !screen.shows(R.id.cover) }
        val asks = Build.VERSION.SDK_INT >= 33 && !Notices.allowed(app)
        onMain { web().evaluateJavascript("aadhayavyayaPhone.postMessage(JSON.stringify({ kind: 'added' })); aadhayavyayaPhone.postMessage(JSON.stringify({ kind: 'backup', works: true, on: false, reason: '', lost: 0 }))", null) }
        waitFor("it was added today") { store.addedDay == LocalDateTime.now().toLocalDate().toString() }
        if (!asks) return
        waitFor("Android asks") { !screen.hasWindowFocus() }
        picture("notice-3-question", screen(1500))
        instrumentation.uiAutomation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK)
        waitFor("back in the app") { screen.hasWindowFocus() }
    }
}
