package com.remo.aadhayavyaya.widget

import com.remo.aadhayavyaya.widget.core.Categories
import org.json.JSONArray
import org.json.JSONObject
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

/** The addresses of the web app that the app asks, on the phone itself. As long as there is none, the app is offline. */
class FakeServer(@Volatile var connected: Boolean = true) : Closeable {
    class Received(val path: String, val body: JSONObject)

    /** The version code that the website offers. */
    @Volatile var newest = 1

    /** The answer to the question for the account, if not 200, and how long it takes. */
    @Volatile var accountStatus = 200
    @Volatile var delay = 0L

    /** How often the app asked for the account. */
    val accountRequests = AtomicInteger()

    /** Every expense that came in, also twice if it was sent twice. */
    val expenses = CopyOnWriteArrayList<Received>()

    private val socket = ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), URL(APP_URL).port))
    }

    init {
        thread(isDaemon = true) {
            while (!socket.isClosed) {
                try {
                    val client = socket.accept()
                    // Each on its own: a browser opens connections that it only uses later.
                    thread(isDaemon = true) {
                        try {
                            client.use { answer(it) }
                        } catch (_: Exception) {
                            // The app hung up, or the test is over.
                        }
                    }
                } catch (_: IOException) {
                    // Closed.
                }
            }
        }
    }

    private fun answer(client: Socket) {
        client.soTimeout = 5_000
        val input = client.getInputStream()
        val (method, path) = line(input).split(" ").also { if (it.size < 2) return }
        var length = 0
        while (true) {
            val header = line(input)
            if (header.isEmpty()) break
            if (header.startsWith("content-length:", ignoreCase = true)) length = header.substringAfter(':').trim().toInt()
        }
        val body = ByteArray(length)
        var read = 0
        while (read < length) read += input.read(body, read, length - read).also { if (it < 0) return }

        val (status, text) = when {
            method == "GET" && path.startsWith("/widget-api/account/") -> {
                accountRequests.incrementAndGet()
                Thread.sleep(delay)
                "$accountStatus Answer" to if (connected) account() else "null"
            }
            method == "PUT" && path.startsWith("/widget-api/expense/") -> {
                if (connected) {
                    val sent = String(body)
                    expenses += Received(path, JSONObject(sent))
                    "200 OK" to sent
                } else "401 Unauthorized" to "{}"
            }
            path == "/download/version.json" -> "200 OK" to """{"versionCode":$newest,"versionName":"9.9"}"""
            method == "GET" && PAGES.any { path.substringBefore('?') == it } -> "200 OK" to PAGE
            else -> "404 Not Found" to "{}"
        }
        val bytes = text.toByteArray()
        client.getOutputStream().apply {
            write("HTTP/1.1 $status\r\nContent-Type: ${if (text == PAGE) "text/html; charset=utf-8" else "application/json"}\r\nContent-Length: ${bytes.size}\r\nConnection: close\r\n\r\n".toByteArray())
            write(bytes)
            flush()
        }
    }

    private fun account() =
        JSONObject().put("uid", UID).put("categories", JSONArray(Categories.write(Categories.BUILT_IN))).toString()

    private fun line(input: InputStream): String {
        val text = StringBuilder()
        while (true) {
            val c = input.read()
            if (c < 0 || c == '\n'.code) return text.toString().trimEnd('\r')
            text.append(c.toChar())
        }
    }

    override fun close() = socket.close()

    companion object {
        const val UID = "test-user"
        private val PAGES = setOf("/", "/second", "/connect-widget")

        /** Stands in for the web app: it does with files what the web app does. */
        private val PAGE = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width"><title>page</title></head>
            <body style="margin:0;font:18px sans-serif;background:#f5f5f5"><div style="background:#1976d2;color:#fff;padding:16px">Page</div>
            <p style="padding:16px">A page in place of the web app.</p><script>
            const file = (name, type) => new File(['a,b'], name, { type });
            function save() {
              const url = URL.createObjectURL(file('Report.csv', 'text/csv'));
              const link = document.createElement('a');
              link.href = url; link.download = 'Report.csv'; link.click(); URL.revokeObjectURL(url);
            }
            function share() {
              navigator.share({ title: 'Report', files: [file('Report.csv', 'text/csv')] }).then(() => { document.title = 'shared'; }, (e) => { document.title = e.message; });
            }
            function copy() {
              navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob(['x'], { type: 'image/png' }) })])
                .then(() => { document.title = 'copied'; }, (e) => { document.title = e.message; });
            }
            function openDialog() {
              const dialog = document.createElement('div');
              dialog.className = 'MuiModal-root';
              dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') { dialog.remove(); document.title = 'closed'; } });
              document.body.append(dialog);
            }
            </script></body></html>
        """.trimIndent()
    }
}
