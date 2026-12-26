package com.kathi.jarvisx1.core

import android.content.Context
import com.kathi.jarvisx1.model.DiaryLogEntry
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Pillar 1: Structured On-Device Diary Logger
 * Captures exact timestamp, component, Kotlin file:line trace, and persists to internal JSONL storage.
 */
class DiaryLogger(private val context: Context) {
    private val logs = mutableListOf<DiaryLogEntry>()
    private val formatter = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US)
    private val logFile: File
        get() = File(context.filesDir, "kathi_diary_logs.jsonl")

    init {
        loadRecent()
    }

    private fun captureSource(): String {
        val trace = Thread.currentThread().stackTrace
        for (el in trace) {
            val cls = el.className
            if (cls.startsWith("com.kathi.jarvisx1") && !cls.contains("DiaryLogger")) {
                return "${el.fileName ?: "Unknown.kt"}:${el.lineNumber}"
            }
        }
        return "JarvisX2.kt:0"
    }

    @Synchronized
    fun log(level: String, component: String, message: String): DiaryLogEntry {
        val safeMsg = message
            .replace(Regex("(AIza[0-9A-Za-z\\-_]{10,})"), "AIza***REDACTED***")
            .replace(Regex("(sk-[0-9A-Za-z\\-_]{10,})"), "sk-***REDACTED***")

        val entry = DiaryLogEntry(
            id = UUID.randomUUID().toString(),
            timestamp = formatter.format(Date()),
            level = level,
            component = component,
            source = captureSource(),
            message = safeMsg
        )
        logs.add(0, entry)
        if (logs.size > 300) logs.removeAt(logs.lastIndex)

        runCatching {
            val obj = JSONObject()
                .put("id", entry.id)
                .put("timestamp", entry.timestamp)
                .put("level", entry.level)
                .put("component", entry.component)
                .put("source", entry.source)
                .put("message", entry.message)
            logFile.appendText(obj.toString() + "\n")
        }
        return entry
    }

    fun info(component: String, msg: String) = log("INFO", component, msg)
    fun warn(component: String, msg: String) = log("WARN", component, msg)
    fun error(component: String, msg: String) = log("ERROR", component, msg)
    fun critical(component: String, msg: String) = log("CRITICAL", component, msg)

    @Synchronized
    fun getAll(): List<DiaryLogEntry> = logs.toList()

    private fun loadRecent() {
        runCatching {
            if (!logFile.exists()) return
            logFile.readLines().takeLast(120).reversed().forEach { line ->
                runCatching {
                    val obj = JSONObject(line)
                    logs.add(
                        DiaryLogEntry(
                            id = obj.optString("id"),
                            timestamp = obj.optString("timestamp"),
                            level = obj.optString("level", "INFO"),
                            component = obj.optString("component", "App"),
                            source = obj.optString("source", "App.kt:0"),
                            message = obj.optString("message")
                        )
                    )
                }
            }
        }
    }
}
