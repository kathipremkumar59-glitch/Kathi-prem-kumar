package com.kathi.jarvisx1

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognizerIntent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import com.kathi.jarvisx1.system.JarvisForegroundService
import com.kathi.jarvisx1.ui.JarvisApp
import com.kathi.jarvisx1.ui.theme.KathiJarvisTheme
import com.kathi.jarvisx1.viewmodel.JarvisViewModel

class MainActivity : ComponentActivity() {
    private val kathiVm: JarvisViewModel by viewModels()

    private val speechLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { res ->
        val spoken = res.data
            ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            ?.firstOrNull()
        if (!spoken.isNullOrBlank()) {
            kathiVm.sendPrompt(spoken)
        }
    }

    private val notifPermLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        runCatching {
            val svc = Intent(this, JarvisForegroundService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc)
            } else {
                startService(svc)
            }
        }

        setContent {
            KathiJarvisTheme {
                JarvisApp(
                    viewModel = kathiVm,
                    onVoiceClick = { openVoicePrompt() }
                )
            }
        }
    }

    private fun openVoicePrompt() {
        runCatching {
            val voiceIntent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                )
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak to Kathi AI X2")
            }
            speechLauncher.launch(voiceIntent)
        }
    }
}
