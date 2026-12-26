package com.kathi.jarvisx1.core

import android.content.Context
import com.kathi.jarvisx1.BuildConfig
import com.kathi.jarvisx1.model.AiProviderMode
import com.kathi.jarvisx1.model.JarvisSettings

/**
 * Pillar 5: Environment Variables & Secrets Vault
 * Stores API keys securely in private app preferences (or BuildConfig from local.properties).
 * Never hardcodes secrets in source code and masks them for UI display.
 */
class SecureEnvVault(context: Context) {
    private val prefs = context.getSharedPreferences("kathi_env_vault", Context.MODE_PRIVATE)

    fun load(): JarvisSettings {
        val modeName = prefs.getString("provider_mode", AiProviderMode.AUTO_CLOUD.name)
        val mode = runCatching { AiProviderMode.valueOf(modeName ?: "") }
            .getOrDefault(AiProviderMode.AUTO_CLOUD)

        return JarvisSettings(
            providerMode = mode,
            geminiModel = prefs.getString("gemini_model", "gemini-helium") ?: "gemini-helium",
            openaiModel = prefs.getString("openai_model", "gpt-4o-mini") ?: "gpt-4o-mini",
            cloudGatewayUrl = prefs.getString("cloud_url", BuildConfig.DEFAULT_CLOUD_URL)
                ?: BuildConfig.DEFAULT_CLOUD_URL,
            geminiApiKey = prefs.getString("gemini_key", BuildConfig.DEFAULT_GEMINI_KEY)
                ?: BuildConfig.DEFAULT_GEMINI_KEY,
            openaiApiKey = prefs.getString("openai_key", BuildConfig.DEFAULT_OPENAI_KEY)
                ?: BuildConfig.DEFAULT_OPENAI_KEY,
            cloudApiKey = prefs.getString("cloud_key", "") ?: "",
            voiceOutputEnabled = prefs.getBoolean("voice_out", true),
            googleSearchGrounding = prefs.getBoolean("search_grounding", true),
            rateLimitPerSecond = prefs.getInt("rate_limit", 100)
        )
    }

    fun save(settings: JarvisSettings) {
        prefs.edit()
            .putString("provider_mode", settings.providerMode.name)
            .putString("gemini_model", settings.geminiModel)
            .putString("openai_model", settings.openaiModel)
            .putString("cloud_url", settings.cloudGatewayUrl.trim())
            .putString("gemini_key", settings.geminiApiKey.trim())
            .putString("openai_key", settings.openaiApiKey.trim())
            .putString("cloud_key", settings.cloudApiKey.trim())
            .putBoolean("voice_out", settings.voiceOutputEnabled)
            .putBoolean("search_grounding", settings.googleSearchGrounding)
            .putInt("rate_limit", settings.rateLimitPerSecond)
            .apply()
    }

    companion object {
        fun mask(key: String): String {
            if (key.isBlank()) return "NOT_CONFIGURED"
            if (key.length <= 8) return "••••••••"
            return "${key.take(4)}••••••••${key.takeLast(4)}"
        }
    }
}
