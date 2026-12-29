package com.remo.aadhayavyaya.widget.core

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import kotlin.concurrent.thread

class HttpApiTest {
    private lateinit var server: ServerSocket
    private lateinit var api: HttpApi
    @Volatile private var answer = 200 to "null"
    private val requests = java.util.Collections.synchronizedList(mutableListOf<String>())
    private val expense = Expense("w1", "12_2026", "u1", "Milk", null, "₹", "45", "2026-12-29T10:00:00.000Z")

    @Before
    fun setUp() {
        server = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
        thread(isDaemon = true) {
            // Ends when the socket is closed.
            runCatching { while (true) server.accept().use { serve(it) } }
        }
        api = HttpApi("http://127.0.0.1:${server.localPort}")
    }

    @After
    fun tearDown() = server.close()

    private fun serve(socket: Socket) {
        val input = socket.getInputStream()
        val head = StringBuilder()
        while (!head.endsWith("\r\n\r\n")) head.append(input.read().toChar())
        val length = Regex("(?i)content-length: (\\d+)").find(head)?.groupValues?.get(1)?.toInt() ?: 0
        val body = ByteArray(length)
        var at = 0
        while (at < length) at += input.read(body, at, length - at)
        requests += (head.toString().substringBefore(" HTTP/") + " " + body.toString(Charsets.UTF_8)).trim()
        val (status, text) = answer
        val bytes = text.toByteArray()
        socket.getOutputStream().run {
            write("HTTP/1.1 $status X\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
            write(bytes)
            flush()
        }
    }

    @Test
    fun `asks for the account`() {
        assertEquals(AccountReply.NotConnected, api.account("k"))
        answer = 200 to """{"uid":"u1","categories":[{"name":"Milk"}]}"""
        assertEquals(AccountReply.Connected(Account("u1", listOf(Category("Milk")))), api.account("k"))
        for (bad in listOf(200 to "<html>", 200 to "", 500 to "null", 302 to "")) {
            answer = bad
            assertEquals(AccountReply.Unknown, api.account("k"))
        }
        assertEquals("GET /widget-api/account/k", requests.first())
    }

    @Test
    fun `sends an expense`() {
        answer = 200 to expense.body("k")
        assertEquals(200, api.send("u1", expense, "k"))
        assertEquals("PUT /widget-api/expense/u1/12_2026/w1 " + expense.body("k"), requests.single())
        answer = 401 to """{"error":"Permission denied"}"""
        assertEquals(401, api.send("u1", expense, "k"))
        answer = 200 to "<html>the web app</html>"
        assertEquals("a web page confirms nothing", Api.NO_ANSWER, api.send("u1", expense, "k"))
        server.close()
        assertEquals(Api.NO_ANSWER, api.send("u1", expense, "k"))
    }
}
