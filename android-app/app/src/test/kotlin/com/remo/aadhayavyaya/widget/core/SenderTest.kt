package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import com.remo.aadhayavyaya.widget.core.Sender.Outcome

class SenderTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val account = Account("u1", Categories.BUILT_IN)
    private lateinit var file: File
    private lateinit var queue: ExpenseQueue

    private class FakeLogin(override var account: Account?) : Login {
        override val key = "k"
        override fun connected(account: Account) { this.account = account }
        override fun disconnected() { account = null }
    }

    /** A database: keeps the records by address and answers with [status]. */
    private class FakeApi(var reply: AccountReply, var status: (Expense) -> Int = { 200 }) : Api {
        val records = mutableMapOf<String, String>()
        val sent = mutableListOf<String>()
        var checks = 0
        override fun account(key: String) = reply.also { checks++ }
        override fun send(uid: String, expense: Expense, key: String): Int {
            sent += expense.id
            return status(expense).also { if (it == 200) records["$uid/${expense.month}/${expense.id}"] = expense.body(key) }
        }
    }

    @Before
    fun setUp() {
        file = File(folder.root, "queue")
        queue = ExpenseQueue(file)
    }

    private fun expense(id: String, uid: String? = "u1") =
        Expense(id, "12_2026", uid, "Milk", null, "line\nbreak \"₹\"", "45", "2026-12-29T10:00:00.000Z")

    private fun ids() = queue.all().map { it.id }

    @Test
    fun `the queue is still there after a restart`() {
        queue.add(expense("a", null))
        queue.add(expense("b").copy(sub = "Bike", refusals = 2))
        queue.add(expense("b"))
        assertEquals(queue.all(), ExpenseQueue(file).all())
        assertEquals(listOf("a", "b"), ids())
        queue.remove("a")
        assertEquals(listOf("b"), ExpenseQueue(file).all().map { it.id })
    }

    @Test
    fun `a damaged line loses no other and is kept aside`() {
        queue.add(expense("a"))
        file.appendText("{\"id\":\"b\",\"mon\n")
        val again = ExpenseQueue(file)
        assertEquals(listOf("a"), again.all().map { it.id })
        assertTrue(File(file.path + ".damaged").readText().contains("\"b\""))
    }

    @Test
    fun `a write that fails changes nothing`() {
        val nowhere = ExpenseQueue(File(folder.root, "missing/queue"))
        assertTrue(runCatching { nowhere.add(expense("a")) }.isFailure)
        assertTrue(nowhere.all().isEmpty())
    }

    @Test
    fun `sends everything once`() {
        val api = FakeApi(AccountReply.Connected(account))
        queue.add(expense("a"))
        queue.add(expense("b"))
        val sender = Sender(queue, api, FakeLogin(account))
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertEquals(listOf("a", "b"), api.sent)
        assertEquals(0, api.checks)
        assertTrue(ids().isEmpty())
    }

    @Test
    fun `without internet all of it waits`() {
        val api = FakeApi(AccountReply.Unknown) { Api.NO_ANSWER }
        queue.add(expense("a"))
        queue.add(expense("b"))
        val login = FakeLogin(account)
        assertEquals(Outcome.TRY_LATER, Sender(queue, api, login).run(check = false))
        assertEquals("no use in trying the second one", listOf("a"), api.sent)
        assertEquals(Outcome.TRY_LATER, Sender(queue, api, login).run(check = true))
        assertEquals("not logged out by a lost connection", account, login.account)
        assertEquals(listOf("a", "b"), ids())
    }

    @Test
    fun `an answer that got lost makes no second record`() {
        var lost = true
        val api = FakeApi(AccountReply.Connected(account))
        val lossy = object : Api by api {
            override fun send(uid: String, expense: Expense, key: String): Int {
                val status = api.send(uid, expense, key)
                return if (lost) Api.NO_ANSWER.also { lost = false } else status
            }
        }
        queue.add(expense("a"))
        val before = queue.all().first().body("k")
        assertEquals(Outcome.TRY_LATER, Sender(queue, lossy, FakeLogin(account)).run(check = false))
        // The phone starts again in between.
        assertEquals(Outcome.DONE, Sender(ExpenseQueue(file), lossy, FakeLogin(account)).run(check = false))
        assertEquals(mapOf("u1/12_2026/a" to before), api.records)
    }

    @Test
    fun `a revoked key asks for a login and keeps the queue`() {
        val api = FakeApi(AccountReply.NotConnected) { 401 }
        val login = FakeLogin(account)
        queue.add(expense("a"))
        val sender = Sender(queue, api, login)
        assertEquals(Outcome.LOG_IN, sender.run(check = false))
        assertNull(login.account)
        assertEquals(1, queue.waiting(null).size)
        api.reply = AccountReply.Connected(account)
        api.status = { 200 }
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertTrue(ids().isEmpty())
    }

    @Test
    fun `one refused expense is set aside after 3 times and never holds up the others`() {
        val api = FakeApi(AccountReply.Connected(account)) { if (it.id == "bad") 403 else 200 }
        queue.add(expense("bad"))
        queue.add(expense("good"))
        val sender = Sender(queue, api, FakeLogin(account))
        assertEquals(Outcome.TRY_LATER, sender.run(check = false))
        assertEquals(listOf("bad"), ids())
        assertEquals(Outcome.TRY_LATER, sender.run(check = false))
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertEquals(3, api.sent.count { it == "bad" })
        assertEquals("kept, not thrown away", listOf("bad"), queue.refused("u1").map { it.id })

        queue.retryRefused()
        api.status = { 200 }
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertTrue(ids().isEmpty())
    }

    @Test
    fun `a server fault on one leaves the others alone`() {
        val api = FakeApi(AccountReply.Connected(account)) { if (it.id == "a") 500 else 200 }
        queue.add(expense("a"))
        queue.add(expense("b"))
        assertEquals(Outcome.TRY_LATER, Sender(queue, api, FakeLogin(account)).run(check = false))
        assertEquals(listOf("a"), ids())
        assertFalse(queue.all().first().refused)
    }

    @Test
    fun `an expense never moves to another account`() {
        val api = FakeApi(AccountReply.Connected(Account("u2", Categories.BUILT_IN)))
        queue.add(expense("early", null))
        queue.add(expense("first", "u1"))
        assertEquals(Outcome.DONE, Sender(queue, api, FakeLogin(null)).run(check = false))
        assertEquals(setOf("u2/12_2026/early"), api.records.keys)
        assertEquals(listOf("first"), queue.ofOthers("u2").map { it.id })
    }

    @Test
    fun `stops when it is told to`() {
        val api = FakeApi(AccountReply.Connected(account))
        queue.add(expense("a"))
        assertEquals(Outcome.TRY_LATER, Sender(queue, api, FakeLogin(account)).run(check = false) { true })
        assertEquals(listOf("a"), ids())
    }

    @Test
    fun `a request that the database cannot take is set aside and not stuck for ever`() {
        val api = FakeApi(AccountReply.Connected(account)) { if (it.id == "bad") 400 else 200 }
        queue.add(expense("bad"))
        queue.add(expense("good"))
        val sender = Sender(queue, api, FakeLogin(account))
        repeat(3) { sender.run(check = false) }
        assertEquals(listOf("bad"), queue.refused("u1").map { it.id })
        assertEquals(Outcome.DONE, sender.run(check = false))
    }

    @Test
    fun `a server that asks for a pause gets one`() {
        for (busy in listOf(429, 503)) {
            val api = FakeApi(AccountReply.Connected(account)) { busy }
            repeat(50) { queue.add(expense("e$it")) }
            assertEquals(Outcome.TRY_LATER, Sender(queue, api, FakeLogin(account)).run(check = false))
            assertEquals("not the whole queue against it", 1, api.sent.size)
            assertEquals(50, queue.waiting("u1").size)
        }
    }

    @Test
    fun `with a full storage every expense still goes out, once`() {
        val api = FakeApi(AccountReply.Connected(account)) { if (it.id == "bad") 401 else 200 }
        for (id in listOf("bad", "a", "b")) queue.add(expense(id))
        File(file.path + ".new").mkdir() // from here on the queue cannot be written
        val sender = Sender(queue, api, FakeLogin(account))
        assertEquals(Outcome.TRY_LATER, sender.run(check = false))
        assertEquals(listOf("bad", "a", "b"), api.sent)
        File(file.path + ".new").delete()
        assertEquals(Outcome.TRY_LATER, sender.run(check = false))
        assertEquals("the same records again, no new ones", 2, api.records.size)
        assertEquals(listOf("bad"), ids())
    }

    @Test
    fun `a check is due by the clock, also after the clock was set back`() {
        val hour = 3_600_000L
        assertTrue(isDue(last = 0, now = 100 * hour, every = 6 * hour))
        assertFalse(isDue(last = 100 * hour, now = 103 * hour, every = 6 * hour))
        assertTrue(isDue(last = 100 * hour, now = 107 * hour, every = 6 * hour))
        assertTrue("last seen in the future", isDue(last = 100 * hour, now = 50 * hour, every = 6 * hour))
    }

    @Test
    fun `an expense saved while the queue is sent goes along`() {
        lateinit var sender: Sender
        val api = FakeApi(AccountReply.Connected(account)) { if (it.id == "a") queue.add(expense("late")); 200 }
        queue.add(expense("a"))
        sender = Sender(queue, api, FakeLogin(account))
        assertEquals(Outcome.DONE, sender.run(check = false))
        assertEquals(listOf("a", "late"), api.sent)
    }

    @Test
    fun `keeps emoji and Indian languages over a restart`() {
        val e = expense("a").copy(sub = "\u0C2A\u0C3E\u0C32\u0C41", description = "\uD83E\uDD5B \u0926\u0942\u0927 \u2028 x")
        queue.add(e)
        assertEquals(e.body("k"), ExpenseQueue(file).all().single().body("k"))
    }
}
