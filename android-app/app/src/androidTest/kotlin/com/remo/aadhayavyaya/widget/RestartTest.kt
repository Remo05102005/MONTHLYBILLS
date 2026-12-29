package com.remo.aadhayavyaya.widget

import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.WidgetSize
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * An expense that is saved offline survives the end of the app. A test ends together with the app, so there are
 * two: run.sh runs the first one, kills the app, and runs the second one.
 */
class RestartTest : PhoneTest() {
    /** The second one needs what the first one left. */
    override fun clean() = Unit

    @Test
    fun first() {
        empty()
        connect()
        fill(Draft("Eggs", null, "66", "Dozen"))
        val widget = HostedWidget(this, open<WidgetHostActivity>(), WidgetSize.LARGE)
        widget.tap(R.id.save)
        waitFor("it is in the queue") { store.queue.all().size == 1 }
    }

    @Test
    fun second() {
        val waiting = store.queue.all().single()
        assertEquals("66", waiting.amount)
        assertEquals("Eggs", waiting.category)
        val server = startServer()
        // The app's own background work may be faster than this order. Once is right in both cases.
        SendWorker.sendNow(app)
        waitFor("it is sent", 60) { server.expenses.isNotEmpty() && store.queue.all().isEmpty() }
        assertEquals("Dozen", server.expenses.single().body.getString("description"))
        assertEquals(waiting.id, server.expenses.single().path.substringAfterLast('/'))
    }
}
