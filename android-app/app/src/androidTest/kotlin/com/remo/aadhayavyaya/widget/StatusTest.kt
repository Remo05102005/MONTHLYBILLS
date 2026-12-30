package com.remo.aadhayavyaya.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.SystemClock
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.Status
import com.remo.aadhayavyaya.widget.core.WidgetSize
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/** The moving status in the widget: the tap on the logo asks the server once, and no tap after it does. */
class StatusTest : PhoneTest() {
    @Test
    fun online() {
        val server = startServer().apply { delay = 5_000 }
        val widget = checked("online", HALF, server) { it.shows(R.id.status_online) }
        assertTrue(told, Regex("Online [0-9.]+\u00A0m?s").matches(told))
        movesQuietly("online", widget)
        assertEquals(FakeServer.UID, store.uid)
    }

    /** Save can be used, so it stays, and the words are the small line. */
    @Test
    fun onlineWithAFullForm() {
        val server = startServer().apply { delay = 5_000 }
        val widget = checked("full-form", FULL, server) { it.shows(R.id.status_online) }
        assertTrue(told, told.startsWith("Online"))
        assertTrue(onMain { widget.shows(R.id.save_text) })
        widget.tap(R.id.save)
        waitFor("Save still works") { store.draft.amount.isEmpty() }
    }

    @Test
    fun keyWasRevoked() {
        val server = startServer(connected = false).apply { delay = 5_000 }
        val widget = checked("revoked", HALF, server) { it.shows(R.id.connect_button) }
        widget.checkNoError()
        assertEquals(null, store.uid)
    }

    @Test
    fun serverProblem() {
        val server = startServer().apply { delay = 5_000; accountStatus = 500 }
        val widget = checked("server-problem", HALF, server) { it.shows(R.id.status_server) }
        assertEquals(app.getString(R.string.status_server), told)
        assertEquals("still connected", FakeServer.UID, store.uid)
        movesQuietly("server-problem", widget)
    }

    /** The phone has internet, but nothing answers at the address. */
    @Test
    fun noServer() {
        val expected = if (hasInternet()) R.id.status_server else R.id.status_offline
        checked("no-server", HALF, null) { it.shows(expected) }
        assertEquals(FakeServer.UID, store.uid)
    }

    @Test
    fun noInternet() {
        try {
            shell("svc wifi disable")
            shell("svc data disable")
            SystemClock.sleep(5_000)
            assumeTrue("This emulator keeps its network", onMain { !hasInternet() })
            val widget = checked("no-internet", HALF, null) { it.shows(R.id.status_offline) }
            assertEquals(app.getString(R.string.status_offline), told)
            movesQuietly("no-internet", widget)
        } finally {
            shell("svc wifi enable")
            shell("svc data enable")
            waitFor("the network is back", 60) { hasInternet() }
        }
    }

    /** What waits is sent by the tap. */
    @Test
    fun waitingIsSentByTheTapOnTheLogo() {
        connect()
        fill(Draft("Milk", null, "45"))
        val widget = widget()
        widget.tap(R.id.save)
        waitFor("it waits, and only Saved is told") { store.queue.all().size == 1 && widget.shows(R.id.saved_text) && !widget.shows(R.id.status) }
        fill(Draft())
        waitFor("the status is back") { widget.shows(R.id.status_waiting) }
        movesQuietly("waiting", widget)
        val server = startServer()
        widget.openFromLogo()
        waitFor("it is sent", 60) { server.expenses.size == 1 && store.queue.all().isEmpty() }
        waitFor("nothing waits any more") { widget.shows(R.id.status_online) }
        SystemClock.sleep(12_000)
        assertEquals(1, server.expenses.size)
        assertEquals("the launcher loaded the widget anew", reloads, widget.reloads)
    }

    /** Without internet everything works, and no tap in the form asks the server. */
    @Test
    fun noTapInTheFormChecks() {
        val server = startServer()
        connect()
        val widget = widget()
        val before = store.status.began
        for (id in listOf(R.id.status, R.id.box_amount, R.id.box_note, android.R.id.background)) {
            widget.tap(id)
            val form = waitForScreen(EntryActivity::class.java)
            SystemClock.sleep(500)
            assertEquals("", onMain { form.text(R.id.entry_status) })
            form.back()
        }
        assertEquals(before, store.status.began)
        assertEquals(0, server.accountRequests.get())
    }

    private var told = ""
    private var reloads = 0

    private fun widget() = HostedWidget(this, open<WidgetHostActivity>(), WidgetSize.WIDE)
        .also { widget ->
            waitFor("the layout") { widget.hasLayoutOf(WidgetSize.WIDE) }
            // The very first background work switches a part of WorkManager on: one reload after about ten seconds.
            if (!settled) SystemClock.sleep(15_000)
            settled = true
            reloads = widget.reloads
        }

    /** One tap on the logo, and everything that is true for each result. */
    private fun checked(name: String, draft: Draft, server: FakeServer?, result: (HostedWidget) -> Boolean): HostedWidget {
        connect()
        fill(draft)
        val widget = widget()
        val before = store.draft
        val asked = server?.accountRequests?.get() ?: 0
        widget.openFromLogo()
        if (server != null) waitFor("$name: the sign of the check, which the launcher draws a moment later", 4) { widget.shows(R.id.status_checking) }
        widget.tap(R.id.status)
        var form = waitForScreen(EntryActivity::class.java)
        if (server != null) {
            assertTrue("$name: the form waited for the server", onMain { widget.shows(R.id.status_checking) })
            assertEquals(app.getString(R.string.status_checking), onMain { form.text(R.id.entry_status) })
            widget.tap(R.id.status)
            widget.tap(R.id.status)
            form = waitForScreen(EntryActivity::class.java)
        }
        waitFor("the result", 13) { !widget.shows(R.id.status_checking) && result(widget) }
        told = onMain { listOf(R.id.status_text, R.id.waiting_text).firstOrNull { widget.shows(it) }?.let { widget.text(it) }.orEmpty() }
        val (new, inForm) = onMain { store.status.fresh(System.currentTimeMillis()) to form.text(R.id.entry_status) }
        picture("status-$name-1-form", screen(settle = 300))
        if (store.uid != null) assertTrue("$name: no words for the result", told.isNotEmpty())
        assertTrue("$name: the form says \"$inForm\", the widget \"$told\"", if (store.uid == null) inForm.isEmpty() else !new || inForm.startsWith(told))
        form.back()
        picture("status-$name-2-result", widget.picture(settle = 100))

        val end = SystemClock.uptimeMillis() + Status.SHOW + 1_500
        while (SystemClock.uptimeMillis() < end) {
            assertTrue("$name: it is checking again", onMain { !widget.shows(R.id.status_checking) })
            assertTrue("$name: another screen opened", onMain { widget.home.hasWindowFocus() })
            SystemClock.sleep(200)
        }
        waitFor("the words are gone") { !widget.shows(R.id.status_text) }
        assertEquals("$name: the form changed", before, store.draft)
        if (server != null) assertEquals("$name: requests", asked + 1, server.accountRequests.get())
        assertEquals("$name: the launcher loaded the widget anew", reloads, widget.reloads)
        widget.checkNoError()
        return widget
    }

    /** Four pictures of the status, each about a second after the last one. */
    private fun movesQuietly(name: String, widget: HostedWidget) {
        val frames = List(4) { widget.picture(R.id.status, settle = 900) }
        val strip = Bitmap.createBitmap(frames.sumOf { it.width + 12 }, frames[0].height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(strip)
        frames.forEachIndexed { i, frame -> canvas.drawBitmap(frame, i * (frame.width + 12f), 0f, null) }
        picture("status-$name-3-idle", strip, 1.5f)
        val different = frames.zipWithNext { a, b -> !a.sameAs(b) }
        assertTrue("$name: it does not move: $different", different.any { it })
    }

    private fun hasInternet(): Boolean {
        val manager = app.getSystemService(ConnectivityManager::class.java)
        return manager.getNetworkCapabilities(manager.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    }

    private companion object {
        var settled = false
        val HALF = Draft("Petrol", "Bike", "", "Full tank")
        val FULL = Draft("Petrol", "Bike", "1250.5", "Full tank")
    }
}
