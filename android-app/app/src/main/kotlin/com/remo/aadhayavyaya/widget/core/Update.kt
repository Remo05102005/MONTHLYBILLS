package com.remo.aadhayavyaya.widget.core

import org.json.JSONException
import org.json.JSONObject

/** The newest version that the website offers. */
data class Update(val code: Int, val name: String) {
    fun nameIfNewerThan(installed: Long): String? = name.takeIf { code > installed }

    companion object {
        /** Reads download/version.json. Null for anything else, such as a web page. */
        fun read(text: String): Update? {
            val json = try {
                JSONObject(text)
            } catch (_: JSONException) {
                return null
            }
            val code = json.optInt("versionCode")
            val name = (json.opt("versionName") as? String)?.trim().orEmpty()
            return if (code > 0 && name.length in 1..20) Update(code, name) else null
        }
    }
}

/** Whether something last done at [last] has to be done again. A time in the future means that the clock was set back. */
fun isDue(last: Long, now: Long, every: Long) = now - last !in 0..every
