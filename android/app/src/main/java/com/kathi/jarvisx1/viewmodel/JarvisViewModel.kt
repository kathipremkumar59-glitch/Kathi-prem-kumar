package com.kathi.jarvisx1.viewmodel

import android.app.Application
import android.speech.tts.TextToSpeech
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.kathi.jarvisx1.ai.UnifiedAiEngine
import com.kathi.jarvisx1.core.BackupManager
import com.kathi.jarvisx1.core.DiaryLogger
import com.kathi.jarvisx1.core.RateLimiter
import com.kathi.jarvisx1.core.SecureEnvVault
import com.kathi.jarvisx1.core.SystemMonitor
import com.kathi.jarvisx1.model.BackupSnapshot
import com.kathi.jarvisx1.model.ChatMessage
import com.kathi.jarvisx1.model.DeviceTelemetry
import com.kathi.jarvisx1.model.DiaryLogEntry
import com.kathi.jarvisx1.model.HudTab
import com.kathi.jarvisx1.model.JarvisSettings
import com.kathi.jarvisx1.model.NoteItem
import com.kathi.jarvisx1.model.SystemAlert
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

data class JarvisUiState(
    val activeTab: HudTab = HudTab.CHAT,
    val settings: JarvisSettings = JarvisSettings(),
    val messages: List<ChatMessage> = emptyList(),
    val notes: List<NoteItem> = emptyList(),
    val logs: List<DiaryLogEntry> = emptyList(),
    val alerts: List<SystemAlert> = emptyList(),
    val backups: List<BackupSnapshot> = emptyList(),
    val telemetry: DeviceTelemetry = DeviceTelemetry(),
    val rateLimitAllowed: Int = 0,
    val rateLimitThrottled: Int = 0,
    val lastSpikeReport: String = "",
    val isThinking: Boolean = false
)

class JarvisViewModel(application: Application) : AndroidViewModel(application) {
    private val logger = DiaryLogger(application)
    private val vault = SecureEnvVault(application)
    private val initialSettings = vault.load()
    private val rateLimiter = RateLimiter(initialSettings.rateLimitPerSecond)
    private val monitor = SystemMonitor(application, logger)
    private val backupManager = BackupManager(application, logger)
    private val aiEngine = UnifiedAiEngine(logger, rateLimiter, monitor)

    private val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.US)
    private var tts: TextToSpeech? = null

    private val _uiState = MutableStateFlow(
        JarvisUiState(
            settings = initialSettings,
            messages = listOf(
                ChatMessage(
                    id = UUID.randomUUID().toString(),
                    isUser = false,
                    text = "Kathi AI v2.0 (Jarvis X2) Online.\nAll 5 System Design Safeguards (Logging, Rate Limiting, 24/7 Monitoring, Backup & Restore, .env Vault) + Cloud AI, Gemini AI & OpenAI are ready.",
                    provider = "System Shield",
                    model = "Jarvis-X2",
                    timestamp = timeFmt.format(Date())
                )
            ),
            notes = listOf(
                NoteItem(
                    id = UUID.randomUUID().toString(),
                    title = "5-Pillar Night-Safe Checklist",
                    content = "1. Diary Logging  2. Rate Limiter  3. 24/7 Monitoring  4. Backup & Restore  5. .env Secret Vault",
                    updatedAt = timeFmt.format(Date())
                )
            )
        )
    )
    val uiState: StateFlow<JarvisUiState> = _uiState.asStateFlow()

    init {
        logger.info("JarvisX2", "Kathi AI v2.0 booted with 5-Pillar Production Shield")
        backupManager.createBackup(_uiState.value.messages, _uiState.value.notes, "startup-auto")
        refreshSystemData()

        tts = TextToSpeech(application) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
            }
        }
    }

    fun selectTab(tab: HudTab) {
        _uiState.value = _uiState.value.copy(activeTab = tab)
        refreshSystemData()
    }

    fun sendPrompt(prompt: String) {
        val clean = prompt.trim()
        if (clean.isBlank() || _uiState.value.isThinking) return

        val userMsg = ChatMessage(
            id = UUID.randomUUID().toString(),
            isUser = true,
            text = clean,
            provider = "User",
            model = "Voice/Text",
            timestamp = timeFmt.format(Date())
        )
        _uiState.value = _uiState.value.copy(
            messages = _uiState.value.messages + userMsg,
            isThinking = true
        )

        viewModelScope.launch {
            val reply = aiEngine.ask(clean, _uiState.value.settings)
            val botMsg = ChatMessage(
                id = UUID.randomUUID().toString(),
                isUser = false,
                text = reply.text,
                provider = reply.provider,
                model = reply.model,
                timestamp = timeFmt.format(Date()),
                latencyMs = reply.latencyMs
            )
            _uiState.value = _uiState.value.copy(
                messages = _uiState.value.messages + botMsg,
                isThinking = false
            )
            if (_uiState.value.settings.voiceOutputEnabled) {
                tts?.speak(reply.text.take(260), TextToSpeech.QUEUE_FLUSH, null, botMsg.id)
            }
            refreshSystemData()
        }
    }

    fun updateSettings(newSettings: JarvisSettings) {
        vault.save(newSettings)
        rateLimiter.updateLimit(newSettings.rateLimitPerSecond)
        logger.info("EnvVault", "Updated provider settings & rate limit (${newSettings.rateLimitPerSecond}/s)")
        _uiState.value = _uiState.value.copy(settings = newSettings)
        refreshSystemData()
    }

    fun simulateTrafficSpike() {
        val (allowed, throttled) = rateLimiter.simulateSpike(1000)
        logger.warn("RateLimiter", "1,000 req/s spike simulated -> Allowed: $allowed, Throttled: $throttled (STABLE)")
        _uiState.value = _uiState.value.copy(
            lastSpikeReport = "1,000 req/s spike -> Allowed $allowed, Throttled $throttled -> Server STABLE!"
        )
        refreshSystemData()
    }

    fun triggerTestAlert() {
        monitor.triggerAlert("CRITICAL", "NIGHT_WATCH", "2:00 AM Health Check Alert: Immediate phone alert verified!")
        refreshSystemData()
    }

    fun acknowledgeAlert(id: String) {
        monitor.acknowledgeAlert(id)
        refreshSystemData()
    }

    fun simulateBugTrace() {
        logger.error("UserClick", "Simulated UI exception captured with timestamp and Kotlin line number")
        refreshSystemData()
    }

    fun addNote(title: String, content: String) {
        if (title.isBlank() || content.isBlank()) return
        val note = NoteItem(
            id = UUID.randomUUID().toString(),
            title = title.trim(),
            content = content.trim(),
            updatedAt = timeFmt.format(Date())
        )
        _uiState.value = _uiState.value.copy(notes = listOf(note) + _uiState.value.notes)
        logger.info("Notes", "Saved note: ${note.title}")
        refreshSystemData()
    }

    fun createBackup() {
        backupManager.createBackup(_uiState.value.messages, _uiState.value.notes, "manual-app")
        refreshSystemData()
    }

    fun simulateDatabaseWipe() {
        logger.critical("Database", "Simulated accidental DB wipe! Tap Restore on any backup to recover.")
        _uiState.value = _uiState.value.copy(messages = emptyList(), notes = emptyList())
        refreshSystemData()
    }

    fun restoreBackup(id: String) {
        val restored = backupManager.restoreBackup(id) ?: return
        _uiState.value = _uiState.value.copy(
            messages = restored.first,
            notes = restored.second
        )
        refreshSystemData()
    }

    fun refreshSystemData() {
        _uiState.value = _uiState.value.copy(
            logs = logger.getAll(),
            alerts = monitor.getAlerts(),
            backups = backupManager.listBackups(),
            telemetry = monitor.getTelemetry(),
            rateLimitAllowed = rateLimiter.totalAllowed,
            rateLimitThrottled = rateLimiter.totalThrottled
        )
    }

    override fun onCleared() {
        tts?.shutdown()
        super.onCleared()
    }
}
