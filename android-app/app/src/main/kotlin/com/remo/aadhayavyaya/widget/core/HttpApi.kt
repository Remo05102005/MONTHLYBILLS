package com.remo.aadhayavyaya.widget.core

import org.json.JSONException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** The two addresses that the web app has for widgets (public/_redirects), and the one that names the newest version. */
class HttpApi(private val base: String) : Api {
    override fun account(key: String): AccountReply {
        val (status, text) = request("GET", "$base/widget-api/account/$key", null)
        if (status != 200) return AccountReply.Unknown
        if (text.trim() == "null") return AccountReply.NotConnected
        return try {
            AccountReply.Connected(Categories.readAccount(text))
        } catch (_: JSONException) {
            AccountReply.Unknown
        }
    }

    override fun send(uid: String, expense: Expense, key: String): Int {
        val (status, text) = request("PUT", "$base/widget-api/expense/$uid/${expense.month}/${expense.id}", expense.body(key))
        // The database answers with the record. Any other page with status 200 confirms nothing.
        return if (status in 200..299 && !text.trimStart().startsWith("{")) Api.NO_ANSWER else status
    }

    /** The newest version that the website offers. Null if it does not say. */
    fun update(): Update? {
        val (status, text) = request("GET", "$base/download/version.json", null)
        return if (status == 200) Update.read(text) else null
    }

    private fun request(method: String, address: String, body: String?): Pair<Int, String> {
        var connection: HttpURLConnection? = null
        return try {
            connection = URL(address).openConnection() as HttpURLConnection
            connection.requestMethod = method
            connection.connectTimeout = 10_000
            connection.readTimeout = 15_000
            connection.useCaches = false
            connection.instanceFollowRedirects = false // the key goes to this address only
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.outputStream.use { it.write(body.toByteArray()) }
            }
            val status = connection.responseCode
            val text = if (status < 400) connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8) } else ""
            status to text
        } catch (_: IOException) {
            Api.NO_ANSWER to ""
        } catch (_: SecurityException) {
            Api.NO_ANSWER to "" // some phones let the owner take the internet away from an app
        } finally {
            connection?.disconnect()
        }
    }
}
