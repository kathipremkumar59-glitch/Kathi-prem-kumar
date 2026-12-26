package com.kathi.jarvisx1.core

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import com.kathi.jarvisx1.model.DeviceTelemetry
import com.kathi.jarvisx1.model.SystemAlert
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Pillar 3: Real-Time Device & AI Latency Monitoring + Instant Alert Notifications
 */
class SystemMonitor(
    private val context: Context,
    private val logger: DiaryLogger
) {
    private val alerts = mutableListOf<SystemAlert>()
    private val latencies = mutableListOf<Long>()
    private var totalRequests = 0
    private var errorCount = 0
    private val formatter = SimpleDateFormat("HH:mm:ss", Locale.US)

    companion object {
        const val ALERT_CHANNEL_ID = "kathi_ai_alerts"
    }

    init {
        ensureAlertChannel()
    }

    private fun ensureAlertChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            val ch = NotificationChannel(
                ALERT_CHANNEL_ID,
                "Kathi AI Critical Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "24/7 Monitoring alerts for CPU, Memory, Errors, and Downtime"
            }
            nm?.createNotificationChannel(ch)
        }
    }

    @Synchronized
    fun recordCall(latencyMs: Long, isError: Boolean) {
        totalRequests++
        if (isError) errorCount++
        latencies.add(latencyMs)
        if (latencies.size > 100) latencies.removeAt(0)

        if (latencyMs > 3000L) {
            triggerAlert("WARNING", "LATENCY", "High AI response time: ${latencyMs}ms")
        }
        if (isError) {
            triggerAlert("CRITICAL", "AI_ERROR", "AI provider error captured (total errors: $errorCount)")
        }
    }

    @Synchronized
    fun triggerAlert(severity: String, metric: String, message: String): SystemAlert {
        val alert = SystemAlert(
            id = UUID.randomUUID().toString(),
            timestamp = formatter.format(Date()),
            severity = severity,
            metric = metric,
            message = message
        )
        alerts.add(0, alert)
        if (alerts.size > 50) alerts.removeAt(alerts.lastIndex)
        logger.error("SystemMonitor", "[$severity] $metric: $message")
        sendPhoneNotification(severity, message)
        return alert
    }

    @Synchronized
    fun acknowledgeAlert(id: String) {
        val idx = alerts.indexOfFirst { it.id == id }
        if (idx >= 0) {
            alerts[idx] = alerts[idx].copy(acknowledged = true)
        }
    }

    @Synchronized
    fun getAlerts(): List<SystemAlert> = alerts.toList()

    @Synchronized
    fun getTelemetry(): DeviceTelemetry {
        val runtime = Runtime.getRuntime()
        val usedMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024)
        val maxMb = (runtime.maxMemory() / (1024 * 1024)).coerceAtLeast(1)
        val memPct = ((usedMb * 100) / maxMb).toInt().coerceIn(0, 100)
        val avgLat = if (latencies.isNotEmpty()) latencies.average().toLong() else 0L
        val activeAlerts = alerts.count { !it.acknowledged }
        val status = when {
            alerts.any { !it.acknowledged && it.severity == "CRITICAL" } -> "CRITICAL"
            activeAlerts > 0 -> "DEGRADED"
            else -> "HEALTHY"
        }
        return DeviceTelemetry(
            status = status,
            memoryUsedMb = usedMb,
            memoryTotalMb = maxMb,
            memoryPercent = memPct,
            totalRequests = totalRequests,
            errorCount = errorCount,
            avgLatencyMs = avgLat,
            activeAlerts = activeAlerts
        )
    }

    private fun sendPhoneNotification(severity: String, message: String) {
        runCatching {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val notif = NotificationCompat.Builder(context, ALERT_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_warning)
                .setContentTitle("Kathi AI Monitor [$severity]")
                .setContentText(message)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .build()
            nm.notify((System.currentTimeMillis() % 10000).toInt(), notif)
        }
    }
}
