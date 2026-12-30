package com.remo.aadhayavyaya.widget.core

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread

class DownloadTest {
    @get:Rule val folder = TemporaryFolder()
    private val server = ServerSocket(0, 5, InetAddress.getByName("127.0.0.1"))
    private val address = "http://127.0.0.1:${server.localPort}/app.apk"
    private val content = ByteArray(300_000) { (it % 251).toByte() }
    private val to by lazy { File(folder.root, "app.apk") }

    private fun answer(head: String, body: ByteArray) = thread(isDaemon = true) {
        server.accept().use {
            val input = it.getInputStream().bufferedReader()
            while (!input.readLine().isNullOrEmpty()) Unit
            it.getOutputStream().apply { write("$head\r\nConnection: close\r\n\r\n".toByteArray()); write(body); flush() }
        }
    }

    private fun refused(limit: Long = 1_000_000) {
        assertThrows(NoAnswer::class.java) { download(address, to, limit) {} }
        assertEquals("nothing is left", 0, folder.root.list()!!.size)
    }

    @After
    fun close() = server.close()

    @Test
    fun complete() {
        answer("HTTP/1.1 200 OK\r\nContent-Length: ${content.size}", content)
        val told = mutableListOf<Int>()
        download(address, to) { told += it }
        assertArrayEquals(content, to.readBytes())
        assertEquals(0, told.first())
        assertEquals(100, told.last())
        assertEquals(told.sorted().distinct(), told)
        assertFalse(File(to.path + ".part").exists())
    }

    @Test
    fun withoutASize() {
        answer("HTTP/1.1 200 OK", content)
        download(address, to) { assertEquals(-1, it) }
        assertArrayEquals(content, to.readBytes())
    }

    @Test
    fun cutOff() {
        answer("HTTP/1.1 200 OK\r\nContent-Length: ${content.size + 5}", content)
        refused()
    }

    @Test
    fun missing() {
        answer("HTTP/1.1 404 Not Found\r\nContent-Length: 0", ByteArray(0))
        refused()
    }

    @Test
    fun movedAway() {
        answer("HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:1/\r\nContent-Length: 0", ByteArray(0))
        refused()
    }

    @Test
    fun tooLarge() {
        answer("HTTP/1.1 200 OK\r\nContent-Length: ${content.size}", content)
        refused(limit = 1000)
    }

    @Test
    fun noServer() {
        server.close()
        refused()
    }

    @Test
    fun noRoom() {
        answer("HTTP/1.1 200 OK\r\nContent-Length: ${content.size}", content)
        val error = assertThrows(IOException::class.java) { download(address, File(folder.root, "no/folder/app.apk")) {} }
        assertFalse(error is NoAnswer)
    }
}
