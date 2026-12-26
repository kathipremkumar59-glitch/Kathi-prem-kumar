package com.kathi.jarvisx1.core

import kotlin.math.min

/**
 * Pillar 2: Token-Bucket Rate Limiting Gatekeeper
 * Protects AI APIs and device resources from request bursts.
 */
class RateLimiter(initialMaxPerSec: Int = 100) {
    @Volatile
    var maxPerSecond: Int = initialMaxPerSec
        private set

    private var tokens: Double = initialMaxPerSec.toDouble()
    private var lastRefillMs: Long = System.currentTimeMillis()

    @Volatile
    var totalAllowed: Int = 0
        private set

    @Volatile
    var totalThrottled: Int = 0
        private set

    @Synchronized
    private fun refill() {
        val now = System.currentTimeMillis()
        val elapsedSec = (now - lastRefillMs) / 1000.0
        if (elapsedSec > 0) {
            tokens = min(maxPerSecond.toDouble(), tokens + elapsedSec * maxPerSecond)
            lastRefillMs = now
        }
    }

    @Synchronized
    fun tryAcquire(): Boolean {
        refill()
        return if (tokens >= 1.0) {
            tokens -= 1.0
            totalAllowed++
            true
        } else {
            totalThrottled++
            false
        }
    }

    @Synchronized
    fun updateLimit(newLimit: Int) {
        maxPerSecond = newLimit.coerceIn(1, 5000)
        tokens = min(tokens, maxPerSecond.toDouble())
    }

    @Synchronized
    fun simulateSpike(requests: Int = 1000): Pair<Int, Int> {
        val allowed = min(requests, maxPerSecond)
        val throttled = (requests - allowed).coerceAtLeast(0)
        totalAllowed += allowed
        totalThrottled += throttled
        return allowed to throttled
    }
}
