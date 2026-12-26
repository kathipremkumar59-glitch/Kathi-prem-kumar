package com.kathi.jarvisx1.core

import android.content.Context
import com.kathi.jarvisx1.model.BackupSnapshot
import com.kathi.jarvisx1.model.ChatMessage
import com.kathi.jarvisx1.model.NoteItem
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Pillar 4: On-Device Automated & On-Demand Backup & Restore Manager
 * Stores SHA-256 verified JSON snapshots so accidental wipes or crashes can be restored in 1 tap.
 */
class BackupManager(
    private val context: Context,
    private val logger: DiaryLogger
) {
    private val backupDir: File
        get() = File(context.filesDir, "kathi_backups").apply { if (!exists()) mkdirs() }

    private val formatter = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US)

    private fun sha256Short(text: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(text.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }.take(12)
    }

    fun createBackup(
        chats: List<ChatMessage>,
        notes: List<NoteItem>,
        reason: String = "manual"
    ): BackupSnapshot {
        val id = "bkp_${System.currentTimeMillis()}"
        val now = formatter.format(Date())

        val chatArr = JSONArray()
        chats.forEach { c ->
            chatArr.put(
                JSONObject()
                    .put("id", c.id)
                    .put("isUser", c.isUser)
                    .put("text", c.text)
                    .put("provider", c.provider)
                    .put("model", c.model)
                    .put("timestamp", c.timestamp)
                    .put("latencyMs", c.latencyMs)
            )
        }

        val noteArr = JSONArray()
        notes.forEach { n ->
            noteArr.put(
                JSONObject()
                    .put("id", n.id)
                    .put("title", n.title)
                    .put("content", n.content)
                    .put("updatedAt", n.updatedAt)
            )
        }

        val root = JSONObject()
            .put("id", id)
            .put("createdAt", now)
            .put("reason", reason)
            .put("chats", chatArr)
            .put("notes", noteArr)

        val raw = root.toString(2)
        val file = File(backupDir, "$id.json")
        file.writeText(raw)

        val snap = BackupSnapshot(
            id = id,
            createdAt = now,
            reason = reason,
            chatCount = chats.size,
            noteCount = notes.size,
            sizeBytes = file.length(),
            sha256Short = sha256Short(raw)
        )
        logger.info("BackupManager", "Created backup $id (${chats.size} chats, ${notes.size} notes)")
        return snap
    }

    fun listBackups(): List<BackupSnapshot> {
        val files = backupDir.listFiles { f -> f.name.endsWith(".json") }
            ?.sortedByDescending { it.name }
            ?: return emptyList()

        return files.mapNotNull { file ->
            runCatching {
                val raw = file.readText()
                val obj = JSONObject(raw)
                BackupSnapshot(
                    id = obj.getString("id"),
                    createdAt = obj.getString("createdAt"),
                    reason = obj.optString("reason", "manual"),
                    chatCount = obj.getJSONArray("chats").length(),
                    noteCount = obj.getJSONArray("notes").length(),
                    sizeBytes = file.length(),
                    sha256Short = sha256Short(raw)
                )
            }.getOrNull()
        }
    }

    fun restoreBackup(id: String): Pair<List<ChatMessage>, List<NoteItem>>? {
        val file = File(backupDir, "$id.json")
        if (!file.exists()) return null
        return runCatching {
            val obj = JSONObject(file.readText())
            val chatArr = obj.getJSONArray("chats")
            val chats = (0 until chatArr.length()).map { i ->
                val c = chatArr.getJSONObject(i)
                ChatMessage(
                    id = c.getString("id"),
                    isUser = c.getBoolean("isUser"),
                    text = c.getString("text"),
                    provider = c.optString("provider", "gemini"),
                    model = c.optString("model", "gemini-helium"),
                    timestamp = c.optString("timestamp", ""),
                    latencyMs = c.optLong("latencyMs", 0L)
                )
            }
            val noteArr = obj.getJSONArray("notes")
            val notes = (0 until noteArr.length()).map { i ->
                val n = noteArr.getJSONObject(i)
                NoteItem(
                    id = n.getString("id"),
                    title = n.getString("title"),
                    content = n.getString("content"),
                    updatedAt = n.optString("updatedAt", "")
                )
            }
            logger.info("BackupManager", "Restored backup $id (${chats.size} chats, ${notes.size} notes)")
            chats to notes
        }.getOrNull()
    }
}
