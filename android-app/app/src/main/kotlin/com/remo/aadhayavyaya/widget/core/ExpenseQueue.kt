package com.remo.aadhayavyaya.widget.core

import org.json.JSONException
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.file.StandardOpenOption

/**
 * The expenses that the database has not confirmed yet, kept in [file].
 *
 * Every change is written to a second file, forced to the storage, and then put in place of the first one, so
 * a crash or an empty battery leaves the old list or the new one, never half of one. A change that cannot be
 * written throws an IOException and does not count.
 */
class ExpenseQueue(private val file: File) {
    private var items: List<Expense>? = null

    @Synchronized
    fun all(): List<Expense> = items ?: load().also { items = it }

    @Synchronized
    fun add(expense: Expense) {
        if (all().none { it.id == expense.id }) replace(all() + expense)
    }

    @Synchronized
    fun remove(id: String) = change { list -> list.filter { it.id != id } }

    /** Expenses from before the first login belong to the first account that logs in, and to no later one. */
    @Synchronized
    fun claim(uid: String) = change { list -> list.map { if (it.uid == null) it.copy(uid = uid) else it } }

    @Synchronized
    fun countRefusal(id: String) = change { list -> list.map { if (it.id == id) it.copy(refusals = it.refusals + 1) else it } }

    /** The person asked to send the refused ones once more. */
    @Synchronized
    fun retryRefused() = change { list -> list.map { if (it.refused) it.copy(refusals = 0) else it } }

    /** What is still to be sent to the account [uid]. Null: nobody is logged in, so all of it. */
    fun waiting(uid: String?): List<Expense> = all().filter { !it.refused && mine(it, uid) }

    fun refused(uid: String?): List<Expense> = all().filter { it.refused && mine(it, uid) }

    /** Saved while another account was connected. They are sent when that account logs in again. */
    fun ofOthers(uid: String?): List<Expense> = all().filter { !mine(it, uid) }

    private fun mine(e: Expense, uid: String?) = uid == null || e.uid == null || e.uid == uid

    private fun change(work: (List<Expense>) -> List<Expense>) {
        val next = work(all())
        if (next != all()) replace(next)
    }

    private fun replace(next: List<Expense>) {
        val temporary = File(file.path + ".new")
        FileOutputStream(temporary).use { out ->
            out.write(next.joinToString("") { it.toLine() + "\n" }.toByteArray())
            out.fd.sync()
        }
        if (!temporary.renameTo(file)) throw IOException("Could not write ${file.name}")
        items = next
        syncFolder()
    }

    /** Without this, an empty battery in the next seconds could bring the old list back. Not every storage can do it. */
    private fun syncFolder() {
        try {
            FileChannel.open(file.absoluteFile.parentFile!!.toPath(), StandardOpenOption.READ).use { it.force(true) }
        } catch (_: IOException) {
        }
    }

    private fun load(): List<Expense> {
        if (!file.exists()) return emptyList()
        var damaged = false
        val found = file.readLines().filter { it.isNotBlank() }.mapNotNull { line ->
            try {
                Expense.fromLine(line)
            } catch (_: JSONException) {
                damaged = true
                null
            }
        }
        // Should not happen. If it does, the next change must not wipe what could not be read.
        if (damaged) file.copyTo(File(file.path + ".damaged"), overwrite = true)
        return found
    }
}
