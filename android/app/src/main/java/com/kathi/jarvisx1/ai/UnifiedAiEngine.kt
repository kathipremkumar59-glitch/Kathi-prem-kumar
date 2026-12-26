package com.kathi.jarvisx1.ai

import com.kathi.jarvisx1.core.DiaryLogger
import com.kathi.jarvisx1.core.RateLimiter
import com.kathi.jarvisx1.core.SystemMonitor
import com.kathi.jarvisx1.model.AiProviderMode
import com.kathi.jarvisx1.model.JarvisSettings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class AiReply(
    val text: String,
    val provider: String,
    val model: String,
    val latencyMs: Long
)

/**
 * Kathi AI v2.0 Unified AI Engine
 * Integrates:
 * 1. Kathi Cloud AI Gateway (Node.js backend with Gemini + OpenAI + Cloud failover)
 * 2. Direct Google Gemini AI (Interactions API / generateContent REST)
 * 3. Direct OpenAI (Chat Completions API)
 * Protected by Pillar 1 (Logging), Pillar 2 (Rate Limiter), and Pillar 3 (Monitor).
 */
class UnifiedAiEngine(
    private val logger: DiaryLogger,
    private val rateLimiter: RateLimiter,
    private val monitor: SystemMonitor
) {
    private val systemPrompt =
        "You are Kathi AI (Jarvis X2), an advanced AI assistant powered by Cloud AI, Google Gemini AI, and OpenAI, protected by 5 System Design safeguards."

    suspend fun ask(prompt: String, settings: JarvisSettings): AiReply = withContext(Dispatchers.IO) {
        if (!rateLimiter.tryAcquire()) {
            logger.warn("RateLimiter", "Throttled rapid AI request to protect device & quota")
            return@withContext AiReply(
                text = "Rate Limiter Gatekeeper: Too many requests per second. Please wait a moment.",
                provider = "gatekeeper",
                model = "token-bucket",
                latencyMs = 0L
            )
        }

        val start = System.currentTimeMillis()
        val order = when (settings.providerMode) {
            AiProviderMode.AUTO_CLOUD -> listOf(AiProviderMode.GEMINI, AiProviderMode.OPENAI, AiProviderMode.CLOUD_GATEWAY)
            AiProviderMode.GEMINI -> listOf(AiProviderMode.GEMINI, AiProviderMode.OPENAI, AiProviderMode.CLOUD_GATEWAY)
            AiProviderMode.OPENAI -> listOf(AiProviderMode.OPENAI, AiProviderMode.GEMINI, AiProviderMode.CLOUD_GATEWAY)
            AiProviderMode.CLOUD_GATEWAY -> listOf(AiProviderMode.CLOUD_GATEWAY, AiProviderMode.GEMINI, AiProviderMode.OPENAI)
        }

        val errors = mutableListOf<String>()

        for (target in order) {
            when (target) {
                AiProviderMode.GEMINI -> {
                    if (settings.geminiApiKey.isNotBlank()) {
                        runCatching { callGemini(prompt, settings) }
                            .onSuccess { (text, model) ->
                                val elapsed = System.currentTimeMillis() - start
                                monitor.recordCall(elapsed, false)
                                logger.info("GeminiAI", "Response received from $model in ${elapsed}ms")
                                return@withContext AiReply(text, "Gemini AI", model, elapsed)
                            }
                            .onFailure { e ->
                                errors.add("Gemini: ${e.message}")
                                logger.warn("GeminiAI", "Gemini failed, trying failover: ${e.message}")
                            }
                    }
                }
                AiProviderMode.OPENAI -> {
                    if (settings.openaiApiKey.isNotBlank()) {
                        runCatching { callOpenAi(prompt, settings) }
                            .onSuccess { (text, model) ->
                                val elapsed = System.currentTimeMillis() - start
                                monitor.recordCall(elapsed, false)
                                logger.info("OpenAI", "Response received from $model in ${elapsed}ms")
                                return@withContext AiReply(text, "OpenAI", model, elapsed)
                            }
                            .onFailure { e ->
                                errors.add("OpenAI: ${e.message}")
                                logger.warn("OpenAI", "OpenAI failed, trying failover: ${e.message}")
                            }
                    }
                }
                AiProviderMode.CLOUD_GATEWAY -> {
                    if (settings.cloudGatewayUrl.isNotBlank()) {
                        runCatching { callCloudGateway(prompt, settings) }
                            .onSuccess { (text, model) ->
                                val elapsed = System.currentTimeMillis() - start
                                monitor.recordCall(elapsed, false)
                                logger.info("CloudAI", "Response received from Cloud Gateway ($model) in ${elapsed}ms")
                                return@withContext AiReply(text, "Cloud AI", model, elapsed)
                            }
                            .onFailure { e ->
                                errors.add("Cloud Gateway: ${e.message}")
                                logger.warn("CloudAI", "Cloud Gateway failed: ${e.message}")
                            }
                    }
                }
                else -> Unit
            }
        }

        val elapsed = System.currentTimeMillis() - start
        if (errors.isNotEmpty()) {
            monitor.recordCall(elapsed, true)
        }
        val fallbackMsg = if (errors.isNotEmpty()) {
            "Failover Notice: All configured providers returned errors (${errors.joinToString(" | ")}). Check Diary Logs tab for exact trace."
        } else {
            "Kathi AI v2.0 (Jarvis X2) is online! Open the '.env Vault' tab to add your Gemini API Key, OpenAI API Key, or Cloud AI Backend URL.\n\nEcho: \"$prompt\""
        }
        AiReply(fallbackMsg, "Local Shield", "jarvis-x2-offline", elapsed)
    }

    private fun callGemini(prompt: String, settings: JarvisSettings): Pair<String, String> {
        val model = settings.geminiModel.ifBlank { "gemini-helium" }
        val url = URL("https://generativelanguage.googleapis.com/v1beta/interactions")
        val body = JSONObject()
            .put("model", model)
            .put("input", prompt)
            .put("system_instruction", systemPrompt)

        if (settings.googleSearchGrounding) {
            body.put("tools", JSONArray().put(JSONObject().put("type", "google_search")))
        }

        val response = postJson(
            url = url,
            body = body.toString(),
            headers = mapOf("x-goog-api-key" to settings.geminiApiKey)
        )
        val json = JSONObject(response)
        val directText = json.optString("output_text", "")
        if (directText.isNotBlank()) return directText to model

        // Fallback parse from steps array
        val steps = json.optJSONArray("steps")
        val sb = StringBuilder()
        if (steps != null) {
            for (i in 0 until steps.length()) {
                val step = steps.getJSONObject(i)
                if (step.optString("type") == "model_output") {
                    val content = step.optJSONArray("content") ?: continue
                    for (j in 0 until content.length()) {
                        val part = content.getJSONObject(j)
                        if (part.optString("type") == "text") {
                            sb.append(part.optString("text"))
                        }
                    }
                }
            }
        }
        val text = sb.toString().ifBlank { "Gemini completed the interaction." }
        return text to model
    }

    private fun callOpenAi(prompt: String, settings: JarvisSettings): Pair<String, String> {
        val model = settings.openaiModel.ifBlank { "gpt-4o-mini" }
        val url = URL("https://api.openai.com/v1/chat/completions")
        val messages = JSONArray()
            .put(JSONObject().put("role", "system").put("content", systemPrompt))
            .put(JSONObject().put("role", "user").put("content", prompt))
        val body = JSONObject()
            .put("model", model)
            .put("messages", messages)

        val response = postJson(
            url = url,
            body = body.toString(),
            headers = mapOf("Authorization" to "Bearer ${settings.openaiApiKey}")
        )
        val json = JSONObject(response)
        val text = json.getJSONArray("choices")
            .getJSONObject(0)
            .getJSONObject("message")
            .getString("content")
        return text to model
    }

    private fun callCloudGateway(prompt: String, settings: JarvisSettings): Pair<String, String> {
        val base = settings.cloudGatewayUrl.trimEnd('/')
        val url = URL("$base/api/ai/chat")
        val body = JSONObject()
            .put("prompt", prompt)
            .put("provider", "auto")
            .put("enableSearch", settings.googleSearchGrounding)

        val headers = mutableMapOf<String, String>()
        if (settings.geminiApiKey.isNotBlank()) headers["x-gemini-api-key"] = settings.geminiApiKey
        if (settings.openaiApiKey.isNotBlank()) headers["x-openai-api-key"] = settings.openaiApiKey
        if (settings.cloudApiKey.isNotBlank()) headers["x-cloud-api-key"] = settings.cloudApiKey

        val response = postJson(url = url, body = body.toString(), headers = headers)
        val json = JSONObject(response)
        return json.getString("text") to json.optString("modelUsed", "cloud-ai")
    }

    private fun postJson(url: URL, body: String, headers: Map<String, String>): String {
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 45000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        OutputStreamWriter(conn.outputStream).use { it.write(body) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
        conn.disconnect()
        if (code !in 200..299) {
            throw RuntimeException("HTTP $code: ${text.take(200)}")
        }
        return text
    }
}
