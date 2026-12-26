package com.kathi.jarvisx1.system

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

class JarvisForegroundService : Service() {
    companion object {
        const val CHANNEL_ID = "jarvis_x2_standby"
        const val NOTIF_ID = 1002
    }

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Kathi AI Jarvis X2 Standby",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps Kathi AI Jarvis X2 monitoring and voice standby active"
            }
            nm?.createNotificationChannel(ch)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("Kathi AI // Jarvis X2 Active")
            .setContentText("5-Pillar System Shield & Cloud AI Standby Running")
            .setOngoing(true)
            .build()
        startForeground(NOTIF_ID, notification)
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
