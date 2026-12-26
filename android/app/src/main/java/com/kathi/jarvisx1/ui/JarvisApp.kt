package com.kathi.jarvisx1.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Backup
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.ListAlt
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.VpnKey
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kathi.jarvisx1.core.SecureEnvVault
import com.kathi.jarvisx1.model.AiProviderMode
import com.kathi.jarvisx1.model.HudTab
import com.kathi.jarvisx1.ui.theme.AlertAmber
import com.kathi.jarvisx1.ui.theme.AlertRose
import com.kathi.jarvisx1.ui.theme.CyberCyan
import com.kathi.jarvisx1.ui.theme.DeepObsidian
import com.kathi.jarvisx1.ui.theme.NeonEmerald
import com.kathi.jarvisx1.ui.theme.PanelDark
import com.kathi.jarvisx1.ui.theme.TextLight
import com.kathi.jarvisx1.viewmodel.JarvisUiState
import com.kathi.jarvisx1.viewmodel.JarvisViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JarvisApp(
    viewModel: JarvisViewModel,
    onVoiceClick: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()

    Scaffold(
        containerColor = DeepObsidian,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = PanelDark),
                title = {
                    Column {
                        Text(
                            text = "KATHI AI // JARVIS X2",
                            color = CyberCyan,
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp
                        )
                        Text(
                            text = "Health: ${state.telemetry.status} | RAM: ${state.telemetry.memoryPercent}% | Backups: ${state.backups.size}",
                            color = TextLight.copy(alpha = 0.78f),
                            fontSize = 11.sp
                        )
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = PanelDark) {
                val items = listOf(
                    HudTab.CHAT to Icons.Default.Chat,
                    HudTab.SHIELD to Icons.Default.Shield,
                    HudTab.LOGS to Icons.Default.ListAlt,
                    HudTab.BACKUPS to Icons.Default.Backup,
                    HudTab.VAULT to Icons.Default.VpnKey
                )
                items.forEach { (tab, icon) ->
                    NavigationBarItem(
                        selected = state.activeTab == tab,
                        onClick = { viewModel.selectTab(tab) },
                        icon = { Icon(icon, contentDescription = tab.label) },
                        label = { Text(tab.label, fontSize = 10.sp) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(12.dp)
        ) {
            when (state.activeTab) {
                HudTab.CHAT -> ChatTab(state, viewModel, onVoiceClick)
                HudTab.SHIELD -> ShieldTab(state, viewModel)
                HudTab.LOGS -> LogsTab(state, viewModel)
                HudTab.BACKUPS -> BackupNotesTab(state, viewModel)
                HudTab.VAULT -> VaultTab(state, viewModel)
            }
        }
    }
}

@Composable
private fun ChatTab(
    state: JarvisUiState,
    viewModel: JarvisViewModel,
    onVoiceClick: () -> Unit
) {
    var prompt by remember { mutableStateOf("") }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            AiProviderMode.entries.forEach { mode ->
                FilterChip(
                    selected = state.settings.providerMode == mode,
                    onClick = { viewModel.updateSettings(state.settings.copy(providerMode = mode)) },
                    label = { Text(mode.label, fontSize = 10.sp) }
                )
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(state.messages, key = { it.id }) { msg ->
                val bubbleColor = if (msg.isUser) Color(0xFF0369A1) else PanelDark
                val align = if (msg.isUser) Alignment.End else Alignment.Start
                Column(modifier = Modifier.fillMaxWidth(), horizontalAlignment = align) {
                    Surface(
                        color = bubbleColor,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.widthIn(max = 310.dp)
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(msg.text, color = Color.White, fontSize = 14.sp)
                            Spacer(Modifier.height(4.dp))
                            val latencyTag = if (msg.latencyMs > 0) " (${msg.latencyMs}ms)" else ""
                            Text(
                                text = "${msg.provider} | ${msg.model} | ${msg.timestamp}$latencyTag",
                                color = Color.White.copy(alpha = 0.65f),
                                fontSize = 10.sp
                            )
                        }
                    }
                }
            }
        }

        if (state.isThinking) {
            LinearProgressIndicator(
                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                color = CyberCyan
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                placeholder = { Text("Ask Kathi AI (Gemini / OpenAI / Cloud)...", fontSize = 13.sp) },
                modifier = Modifier.weight(1f),
                singleLine = true
            )
            IconButton(onClick = onVoiceClick) {
                Icon(Icons.Default.Mic, contentDescription = "Voice Input", tint = NeonEmerald)
            }
            IconButton(
                onClick = {
                    if (prompt.isNotBlank()) {
                        viewModel.sendPrompt(prompt)
                        prompt = ""
                    }
                }
            ) {
                Icon(Icons.Default.Send, contentDescription = "Send Message", tint = CyberCyan)
            }
        }
    }
}

@Composable
private fun ShieldTab(state: JarvisUiState, viewModel: JarvisViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("5-Pillar Production System Shield", color = CyberCyan, fontWeight = FontWeight.Bold, fontSize = 18.sp)

        Card(colors = CardDefaults.cardColors(containerColor = PanelDark)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Pillar 2: Rate Limiting Gatekeeper", color = AlertAmber, fontWeight = FontWeight.Bold)
                Text(
                    "Limit: ${state.settings.rateLimitPerSecond} req/s | Allowed: ${state.rateLimitAllowed} | Throttled: ${state.rateLimitThrottled}",
                    fontSize = 13.sp
                )
                Button(onClick = { viewModel.simulateTrafficSpike() }) {
                    Text("Simulate 1,000 Req/s Traffic Spike")
                }
                if (state.lastSpikeReport.isNotBlank()) {
                    Text(state.lastSpikeReport, color = NeonEmerald, fontSize = 12.sp)
                }
            }
        }

        Card(colors = CardDefaults.cardColors(containerColor = PanelDark)) {
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Pillar 3: 24/7 Monitoring & Phone Alerts", color = NeonEmerald, fontWeight = FontWeight.Bold)
                Text(
                    "Health: ${state.telemetry.status} | RAM: ${state.telemetry.memoryUsedMb}/${state.telemetry.memoryTotalMb} MB (${state.telemetry.memoryPercent}%)",
                    fontSize = 13.sp
                )
                Text(
                    "AI Calls: ${state.telemetry.totalRequests} | Errors: ${state.telemetry.errorCount} | Avg Latency: ${state.telemetry.avgLatencyMs}ms",
                    fontSize = 13.sp
                )
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = AlertRose),
                    onClick = { viewModel.triggerTestAlert() }
                ) {
                    Text("Trigger 2:00 AM Critical Phone Alert")
                }
            }
        }

        Text("Recent Alerts (${state.alerts.size})", color = CyberCyan, fontWeight = FontWeight.Bold)
        if (state.alerts.isEmpty()) {
            Text("All systems nominal. Zero active alerts.", color = NeonEmerald, fontSize = 13.sp)
        } else {
            state.alerts.take(8).forEach { alert ->
                Card(colors = CardDefaults.cardColors(containerColor = PanelDark)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                "[${alert.severity}] ${alert.metric} (${alert.timestamp})",
                                color = AlertRose,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                            Text(alert.message, fontSize = 12.sp)
                        }
                        if (!alert.acknowledged) {
                            TextButton(onClick = { viewModel.acknowledgeAlert(alert.id) }) {
                                Text("ACK")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LogsTab(state: JarvisUiState, viewModel: JarvisViewModel) {
    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Pillar 1: Diary Logs (${state.logs.size})", color = CyberCyan, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Button(
                colors = ButtonDefaults.buttonColors(containerColor = AlertRose),
                onClick = { viewModel.simulateBugTrace() }
            ) {
                Text("Test Bug Trace", fontSize = 12.sp)
            }
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(state.logs, key = { it.id }) { log ->
                val color = when (log.level) {
                    "ERROR", "CRITICAL" -> AlertRose
                    "WARN" -> AlertAmber
                    else -> CyberCyan
                }
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(PanelDark, RoundedCornerShape(10.dp))
                        .padding(10.dp)
                ) {
                    Text(
                        text = "[${log.timestamp}] [${log.level}] ${log.component} (${log.source})",
                        color = color,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp
                    )
                    Text(log.message, color = TextLight, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun BackupNotesTab(state: JarvisUiState, viewModel: JarvisViewModel) {
    var title by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text("Pillar 4: Backup & Disaster Recovery", color = CyberCyan, fontWeight = FontWeight.Bold, fontSize = 17.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { viewModel.createBackup() }) { Text("Create Backup") }
            Button(
                colors = ButtonDefaults.buttonColors(containerColor = AlertRose),
                onClick = { viewModel.simulateDatabaseWipe() }
            ) { Text("Simulate DB Wipe") }
        }

        state.backups.forEach { b ->
            Card(colors = CardDefaults.cardColors(containerColor = PanelDark)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("${b.id} (${b.reason})", fontWeight = FontWeight.Bold, color = NeonEmerald, fontSize = 13.sp)
                        Text("${b.createdAt} | Chats: ${b.chatCount} | Notes: ${b.noteCount}", fontSize = 11.sp)
                        Text("SHA-256: ${b.sha256Short}", fontSize = 10.sp, color = CyberCyan)
                    }
                    Button(onClick = { viewModel.restoreBackup(b.id) }) { Text("Restore") }
                }
            }
        }

        HorizontalDivider(color = Color.White.copy(alpha = 0.1f))
        Text("Protected Notes (${state.notes.size})", color = CyberCyan, fontWeight = FontWeight.Bold)
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Note Title") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = content,
            onValueChange = { content = it },
            label = { Text("Note Content") },
            modifier = Modifier.fillMaxWidth()
        )
        Button(onClick = {
            viewModel.addNote(title, content)
            title = ""
            content = ""
        }) { Text("Save Note") }

        if (state.notes.isEmpty()) {
            Text("No notes found! Tap Restore on any backup above to recover your data.", color = AlertRose, fontSize = 12.sp)
        } else {
            state.notes.forEach { n ->
                Card(colors = CardDefaults.cardColors(containerColor = PanelDark)) {
                    Column(Modifier.padding(12.dp).fillMaxWidth()) {
                        Text(n.title, fontWeight = FontWeight.Bold, color = Color.White)
                        Text(n.content, fontSize = 13.sp, color = TextLight)
                    }
                }
            }
        }
    }
}

@Composable
private fun VaultTab(state: JarvisUiState, viewModel: JarvisViewModel) {
    var geminiKey by remember(state.settings) { mutableStateOf(state.settings.geminiApiKey) }
    var openaiKey by remember(state.settings) { mutableStateOf(state.settings.openaiApiKey) }
    var cloudUrl by remember(state.settings) { mutableStateOf(state.settings.cloudGatewayUrl) }
    var cloudKey by remember(state.settings) { mutableStateOf(state.settings.cloudApiKey) }
    var geminiModel by remember(state.settings) { mutableStateOf(state.settings.geminiModel) }
    var openaiModel by remember(state.settings) { mutableStateOf(state.settings.openaiModel) }
    var voiceEnabled by remember(state.settings) { mutableStateOf(state.settings.voiceOutputEnabled) }
    var searchGrounding by remember(state.settings) { mutableStateOf(state.settings.googleSearchGrounding) }
    var savedBanner by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text("Pillar 5: .env Secret Vault", color = CyberCyan, fontWeight = FontWeight.Bold, fontSize = 17.sp)
        Text(
            text = "API keys stay in private device storage (zero secrets in GitHub).\n" +
                "Gemini: ${SecureEnvVault.mask(state.settings.geminiApiKey)}\n" +
                "OpenAI: ${SecureEnvVault.mask(state.settings.openaiApiKey)}\n" +
                "Cloud AI: ${SecureEnvVault.mask(state.settings.cloudApiKey)}",
            fontSize = 12.sp,
            color = NeonEmerald
        )

        OutlinedTextField(
            value = geminiKey,
            onValueChange = { geminiKey = it },
            label = { Text("Gemini API Key (GEMINI_API_KEY)") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = geminiModel,
            onValueChange = { geminiModel = it },
            label = { Text("Gemini Model (gemini-helium / gemini-4-neon / gemini-4-carbon)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = openaiKey,
            onValueChange = { openaiKey = it },
            label = { Text("OpenAI API Key (OPENAI_API_KEY)") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = openaiModel,
            onValueChange = { openaiModel = it },
            label = { Text("OpenAI Model (gpt-4o-mini / gpt-4o / gpt-4.1 / o3-mini)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = cloudUrl,
            onValueChange = { cloudUrl = it },
            label = { Text("Kathi Cloud AI Backend URL (e.g. http://10.0.2.2:8787)") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )
        OutlinedTextField(
            value = cloudKey,
            onValueChange = { cloudKey = it },
            label = { Text("Optional Cloud AI / OpenRouter API Key") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Voice Output (TTS)", color = TextLight)
            Switch(checked = voiceEnabled, onCheckedChange = { voiceEnabled = it })
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Gemini Google Search Grounding", color = TextLight)
            Switch(checked = searchGrounding, onCheckedChange = { searchGrounding = it })
        }

        Button(
            modifier = Modifier.fillMaxWidth(),
            onClick = {
                viewModel.updateSettings(
                    state.settings.copy(
                        geminiApiKey = geminiKey,
                        openaiApiKey = openaiKey,
                        cloudGatewayUrl = cloudUrl,
                        cloudApiKey = cloudKey,
                        geminiModel = geminiModel,
                        openaiModel = openaiModel,
                        voiceOutputEnabled = voiceEnabled,
                        googleSearchGrounding = searchGrounding
                    )
                )
                savedBanner = true
            }
        ) {
            Text("Save to Secure Device Vault")
        }
        if (savedBanner) {
            Text("Saved securely! Keys remain masked and excluded from logs.", color = NeonEmerald, fontSize = 12.sp)
        }
    }
}
