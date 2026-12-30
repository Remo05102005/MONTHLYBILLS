package com.remo.aadhayavyaya.widget.core

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread

class StatusCheckTest {
    private val server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    private val base = "http://127.0.0.1:${server.localPort}"
    private val online = Ping.Online(Account("u1", emptyList()), 120)
    private val now = 1_800_000_000_000L

    @After
    fun tearDown() = server.close()

    private fun answer(status: Int, text: String) = thread(isDaemon = true) {
        server.accept().use { socket ->
            val lines = socket.getInputStream().bufferedReader()
            while (!lines.readLine().isNullOrEmpty()) Unit
            val body = text.toByteArray()
            socket.getOutputStream().apply {
                write("HTTP/1.1 $status X\r\nContent-Length: ${body.size}\r\nLocation: http://127.0.0.1:1/\r\nConnection: close\r\n\r\n".toByteArray())
                write(body)
                flush()
            }
        }
    }

    private fun ping(internet: Boolean = true, limit: Long = 3000) = StatusCheck(base) { internet }.run("k", limit)

    @Test
    fun `an account means online, with the time`() {
        answer(200, """{"uid":"u1","categories":[{"name":"Tea"}]}""")
        val ping = ping() as Ping.Online
        assertEquals(Account("u1", listOf(Category("Tea"))), ping.account)
        assertTrue(ping.millis in 0..3000)
    }

    @Test
    fun `null means that the key is not connected`() {
        answer(200, "null\n")
        assertEquals(Ping.NotConnected, ping())
    }

    @Test
    fun `any other answer is a problem of the server`() {
        for ((status, text) in listOf(500 to "", 404 to "null", 302 to "null", 200 to "<html>", 200 to "{}")) {
            answer(status, text)
            assertEquals("$status $text", Ping.ServerProblem, ping())
        }
    }

    @Test
    fun `without an answer it depends on the internet`() {
        server.close()
        assertEquals(Ping.NoInternet, ping(internet = false))
        assertEquals(Ping.ServerProblem, ping(internet = true))
    }

    @Test
    fun `a silent server does not hold the check longer than the limit`() {
        val start = System.nanoTime()
        assertEquals(Ping.ServerProblem, ping(limit = 300))
        assertTrue((System.nanoTime() - start) / 1_000_000 < 2000)
    }

    @Test
    fun `a check shows, then its result in words, then the quiet look`() {
        val begun = Status().begin(now)
        assertEquals(Look.CHECKING, begun.look(now + 100, 0, 0))
        val done = begun.end(now, online, now + 200, 0)
        assertEquals(Look.ONLINE, done.look(now + 300, 0, 0))
        assertEquals(120, done.millis)
        assertTrue(done.fresh(now + 300))
        assertFalse(done.fresh(now + 200 + Status.SHOW))
    }

    @Test
    fun `a check that never ended counts as ended, and the old result is back`() {
        val offline = Status().begin(now).end(now, Ping.NoInternet, now + 10, 0)
        val lost = offline.begin(now + 20_000)
        assertTrue(lost.checking(now + 20_001))
        assertFalse(lost.checking(now + 20_000 + Status.LIMIT))
        assertEquals(Look.NO_INTERNET, lost.look(now + 20_000 + Status.LIMIT, 0, 0))
        assertFalse(lost.checking(now - 1)) // the clock was set back
        assertEquals(Look.NO_INTERNET, lost.cancel(now + 20_000).look(now + 20_001, 0, 0))
    }

    @Test
    fun `a late result does not replace a newer check`() {
        val second = Status().begin(now).begin(now + 15_000)
        assertEquals(second, second.end(now, Ping.ServerProblem, now + 15_001, 0))
        assertEquals(second, second.cancel(now))
        val done = second.end(now + 15_000, online, now + 15_100, 0)
        assertEquals(done, done.end(now + 15_000, Ping.NoInternet, now + 15_200, 0))
    }

    @Test
    fun `a check can begin after the clock was set back`() {
        val done = Status().begin(now).end(now, online, now + 100, 0)
        assertTrue(done.begin(now - 60_000).checking(now - 59_000))
    }

    @Test
    fun `waiting expenses show, and a problem shows until something went through`() {
        assertEquals(Look.WAITING, Status().look(now, 2, 0))
        val offline = Status().begin(now).end(now, Ping.NoInternet, now + 10, 2)
        assertEquals(Look.NO_INTERNET, offline.look(now + 9000, 2, now - 5))
        assertEquals("all sent", Look.ONLINE, offline.look(now + 9000, 0, now - 5))
        assertEquals("the account was read later", Look.ONLINE, offline.copy(queued = false).look(now + 9000, 0, now + 8000))
    }
}
