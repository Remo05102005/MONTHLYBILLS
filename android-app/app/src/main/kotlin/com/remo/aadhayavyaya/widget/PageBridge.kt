package com.remo.aadhayavyaya.widget

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import com.remo.aadhayavyaya.widget.core.safeFileName
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** A file that the web app made. It lies in the cache, and other apps get it only one by one. */
class PageFile(val file: File, val type: String)

/** What the page wants done with its files. */
class PageRequest(val action: String, val title: String, val text: String, val files: List<PageFile>)

/**
 * Takes what assets/page.js sends. Messages come on the main thread and in order; files are written on another one,
 * in the same order. Whatever is not understood is dropped: the page can change without the app.
 */
class PageBridge(context: Context, private val screen: Screen) {
    interface Screen {
        /** The colors at the upper and lower edge of the page. */
        fun look(top: Int, bottom: Int)

        /** On the main thread. An exception tells the page that it did not work. */
        fun handle(request: PageRequest)

        /** The person is signed in and sees the app: a good moment to ask whether it may send notifications. */
        fun askForNotices()
    }

    private class Open(val action: String, val title: String, val text: String, val files: List<PageFile>)

    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newSingleThreadExecutor()
    private val open = HashMap<Int, Open>() // only on the work thread
    private val folder = File(app.cacheDir, FOLDER)

    init {
        // What was shared or opened yesterday is no longer needed. The other app may still read what is from today.
        work.execute {
            val old = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1)
            folder.listFiles()?.filter { it.lastModified() < old }?.forEach { it.deleteRecursively() }
        }
    }

    /** @param reply gives the page an answer; only on the main thread */
    fun receive(message: String, reply: (String) -> Unit) {
        val json = try {
            JSONObject(message)
        } catch (_: JSONException) {
            return
        }
        if (json.optString("kind") == "look") {
            val top = color(json.optJSONArray("top"))
            val bottom = color(json.optJSONArray("bottom"))
            if (top != null && bottom != null) screen.look(top, bottom)
            return
        }
        if (json.optString("kind") == "added") return Notices.added(app)
        if (json.optString("kind") == "backup") {
            Notices.backup(app, json.optBoolean("works"), json.optBoolean("on"), json.optString("reason"), json.optInt("lost"))
            return screen.askForNotices()
        }
        if (work.isShutdown) return
        val id = json.optInt("id")
        fun answer(error: String?) {
            reply(JSONObject().put("id", id).put("error", error ?: JSONObject.NULL).toString())
        }
        work.execute {
            try {
                when (json.optString("kind")) {
                    "begin" -> begin(id, json)
                    "part" -> open[id]?.files?.getOrNull(json.optInt("file", -1))?.file
                        ?.appendBytes(Base64.decode(json.getString("data"), Base64.DEFAULT))
                    "cancel" -> open.remove(id)?.files?.forEach { it.file.delete() }
                    "end" -> open.remove(id)?.let { done ->
                        main.post {
                            answer(runCatching { screen.handle(PageRequest(done.action, done.title, done.text, done.files)) }.exceptionOrNull()?.let { "It did not work." })
                        }
                    }
                }
            } catch (_: Exception) {
                // The storage is full, or the message is not as expected: the page hears of it at once.
                open.remove(id)?.files?.forEach { it.file.delete() }
                main.post { answer("The file could not be written.") }
            }
        }
    }

    private fun begin(id: Int, json: JSONObject) {
        val files = json.getJSONArray("files")
        val place = File(folder, "${System.currentTimeMillis()}-$id")
        open[id] = Open(
            json.getString("action"), json.optString("title"), json.optString("text"),
            (0 until files.length()).map { i ->
                val about = files.getJSONObject(i)
                val file = File(File(place, "$i"), safeFileName(about.optString("name")))
                if (!file.parentFile!!.mkdirs() && !file.parentFile!!.isDirectory) throw IOException("No folder")
                file.writeBytes(ByteArray(0))
                PageFile(file, about.optString("type").substringBefore(';').trim().ifEmpty { "application/octet-stream" })
            },
        )
    }

    private fun color(rgb: JSONArray?): Int? {
        if (rgb == null || rgb.length() != 3) return null
        return (0 until 3).fold(0xff) { all, i -> (all shl 8) or rgb.optInt(i).coerceIn(0, 255) }
    }

    fun close() = work.shutdown()

    companion object {
        private const val FOLDER = "files" // as in res/xml/shared_files.xml

        fun address(context: Context, file: PageFile): Uri =
            FileProvider.getUriForFile(context, "${context.packageName}.files", file.file)

        /** A new, empty file for the camera. It goes with the others in the folder, a day later. */
        @Throws(IOException::class)
        fun photoPlace(context: Context): PageFile {
            val place = File(File(context.cacheDir, FOLDER), "${System.currentTimeMillis()}-photo")
            if (!place.mkdirs() && !place.isDirectory) throw IOException("No folder")
            return PageFile(File(place, "Photo.jpg").apply { writeBytes(ByteArray(0)) }, "image/jpeg")
        }

        fun cameraIntent(context: Context, photo: PageFile): Intent {
            val place = address(context, photo)
            // The clip carries the permission to write the file.
            return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, place)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .apply { clipData = ClipData.newRawUri(null, place) }
        }

        fun shareIntent(context: Context, request: PageRequest): Intent {
            val addresses = request.files.map { address(context, it) }
            val send = Intent(if (addresses.size > 1) Intent.ACTION_SEND_MULTIPLE else Intent.ACTION_SEND)
            val types = request.files.map { it.type }.distinct()
            send.type = if (types.isEmpty()) "text/plain" else types.singleOrNull() ?: "*/*"
            if (request.text.isNotEmpty()) send.putExtra(Intent.EXTRA_TEXT, request.text)
            if (request.title.isNotEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, request.title)
            if (addresses.size > 1) send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(addresses))
            else addresses.firstOrNull()?.let { send.putExtra(Intent.EXTRA_STREAM, it) }
            // The clip carries the permission to read the files, also through the list of apps.
            if (addresses.isNotEmpty()) {
                send.clipData = ClipData.newRawUri(null, addresses.first()).apply { addresses.drop(1).forEach { addItem(ClipData.Item(it)) } }
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            return Intent.createChooser(send, request.title.ifEmpty { null })
        }

        fun viewIntent(context: Context, file: PageFile): Intent =
            Intent(Intent.ACTION_VIEW).setDataAndType(address(context, file), file.type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

        fun copy(context: Context, file: PageFile) {
            context.getSystemService(ClipboardManager::class.java)
                .setPrimaryClip(ClipData.newUri(context.contentResolver, file.file.name, address(context, file)))
        }

        /** Puts the file into Downloads. Not on the main thread. */
        @RequiresApi(Build.VERSION_CODES.Q)
        @Throws(IOException::class)
        fun saveToDownloads(context: Context, file: PageFile) {
            val resolver = context.contentResolver
            val about = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file.file.name)
                put(MediaStore.MediaColumns.MIME_TYPE, file.type)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val place = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, about) ?: throw IOException("No place in Downloads")
            try {
                write(context, file, place)
                resolver.update(place, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            } catch (e: Exception) {
                runCatching { resolver.delete(place, null, null) }
                throw if (e is IOException) e else IOException(e)
            }
        }

        @Throws(IOException::class)
        fun write(context: Context, file: PageFile, place: Uri) {
            val out = context.contentResolver.openOutputStream(place) ?: throw IOException("No file")
            out.use { to -> file.file.inputStream().use { it.copyTo(to) } }
        }
    }
}
