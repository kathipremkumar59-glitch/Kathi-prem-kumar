package com.kathi.jarvisx1.model

enum class AiProviderMode(val label: String) {
    AUTO_CLOUD("Auto Failover"),
    GEMINI("Gemini AI"),
    OPENAI("OpenAI"),
    CLOUD_GATEWAY("Cloud AI Gateway")
}

enum class HudTab(val label: String) {
    CHAT("AI Chat"),
    SHIELD("System Shield"),
    LOGS("Diary Logs"),
    BACKUPS("Backup & Notes"),
    VAULT(".env Vault")
}

data class ChatMessage(
    val id: String,
    val isUser: Boolean,
    val text: String,
    val provider: String,
    val model: String,
    val timestamp: String,
    val latencyMs: Long = 0L
)

data class NoteItem(
    val id: String,
    val title: String,
    val content: String,
    val updatedAt: String
)

data class DiaryLogEntry(
    val id: String,
    val timestamp: String,
    val level: String,
    val component: String,
    val source: String,
    val message: String
)

data class SystemAlert(
    val id: String,
    val timestamp: String,
    val severity: String,
    val metric: String,
    val message: String,
    val acknowledged: Boolean = false
)

data class DeviceTelemetry(
    val status: String = "HEALTHY",
    val memoryUsedMb: Long = 0,
    val memoryTotalMb: Long = 0,
    val memoryPercent: Int = 0,
    val totalRequests: Int = 0,
    val errorCount: Int = 0,
    val avgLatencyMs: Long = 0,
    val activeAlerts: Int = 0
)

data class BackupSnapshot(
    val id: String,
    val createdAt: String,
    val reason: String,
    val chatCount: Int,
    val noteCount: Int,
    val sizeBytes: Long,
    val sha256Short: String
)

data class JarvisSettings(
    val providerMode: AiProviderMode = AiProviderMode.AUTO_CLOUD,
    val geminiModel: String = "gemini-helium",
    val openaiModel: String = "gpt-4o-mini",
    val cloudGatewayUrl: String = "",
    val geminiApiKey: String = "",
    val openaiApiKey: String = "",
    val cloudApiKey: String = "",
    val voiceOutputEnabled: Boolean = true,
    val googleSearchGrounding: Boolean = true,
    val rateLimitPerSecond: Int = 100
)
