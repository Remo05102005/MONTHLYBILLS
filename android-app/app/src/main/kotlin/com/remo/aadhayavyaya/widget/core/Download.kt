package com.remo.aadhayavyaya.widget.core

import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** The server or the internet gave no usable answer. Any other IOException comes from the storage of the phone. */
class NoAnswer(cause: Throwable? = null) : IOException(cause)

/**
 * Gets a file from [address] into [to], completely or not at all.
 * @param progress is told how much there is, from 0 to 100, or -1 while the size is not known
 */
@Throws(IOException::class)
fun download(address: String, to: File, limit: Long = 100L * 1024 * 1024, progress: (Int) -> Unit) {
    val part = File(to.path + ".part")
    var connection: HttpURLConnection? = null
    try {
        val size: Long
        val input = try {
            connection = URL(address).openConnection() as HttpURLConnection
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            connection.useCaches = false
            connection.instanceFollowRedirects = false
            connection.setRequestProperty("Accept-Encoding", "identity") // else the size is not told
            if (connection.responseCode != 200) throw NoAnswer()
            size = connection.contentLengthLong
            connection.inputStream
        } catch (e: IOException) {
            throw if (e is NoAnswer) e else NoAnswer(e)
        }
        if (size > limit) throw NoAnswer()
        var done = 0L
        var told = -2
        input.use {
            part.outputStream().use { out ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val percent = if (size > 0) (done * 100 / size).toInt().coerceAtMost(100) else -1
                    if (percent != told) progress(percent)
                    told = percent
                    val read = try {
                        input.read(buffer)
                    } catch (e: IOException) {
                        throw NoAnswer(e)
                    }
                    if (read < 0) break
                    done += read
                    if (done > limit) throw NoAnswer()
                    out.write(buffer, 0, read)
                }
            }
        }
        if (size >= 0 && done != size) throw NoAnswer()
        if (!part.renameTo(to)) throw IOException("Not renamed")
    } finally {
        part.delete()
        connection?.disconnect()
    }
}
