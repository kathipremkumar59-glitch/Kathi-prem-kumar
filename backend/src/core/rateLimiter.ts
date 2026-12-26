import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { diaryLogger } from "./logger.js";

interface Bucket {
  tokens: number;
  lastRefillMs: number;
  totalAllowed: number;
  totalThrottled: number;
}

/**
 * Pillar 2: Rate Limiting Gatekeeper (Token Bucket Algorithm)
 * Protects the server from traffic spikes (e.g., 1000 req/sec -> allows 100/sec, throttles excess).
 */
export class TokenBucketGatekeeper {
  private maxPerSecond: number;
  private burstCapacity: number;
  private globalBucket: Bucket;
  private clientBuckets: Map<string, Bucket> = new Map();

  constructor(maxPerSecond = env.rateLimitMaxPerSecond, burstCapacity = env.rateLimitBurstCapacity) {
    this.maxPerSecond = maxPerSecond;
    this.burstCapacity = burstCapacity;
    this.globalBucket = {
      tokens: burstCapacity,
      lastRefillMs: Date.now(),
      totalAllowed: 0,
      totalThrottled: 0,
    };
  }

  private refill(bucket: Bucket, ratePerSec: number, capacity: number) {
    const now = Date.now();
    const elapsedSec = (now - bucket.lastRefillMs) / 1000;
    if (elapsedSec > 0) {
      bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * ratePerSec);
      bucket.lastRefillMs = now;
    }
  }

  public evaluate(clientKey: string): {
    allowed: boolean;
    remaining: number;
    retryAfterMs: number;
    limit: number;
  } {
    this.refill(this.globalBucket, this.maxPerSecond, this.burstCapacity);

    let client = this.clientBuckets.get(clientKey);
    const perClientRate = Math.max(10, Math.floor(this.maxPerSecond * 0.5));
    const perClientBurst = Math.max(20, Math.floor(this.burstCapacity * 0.5));

    if (!client) {
      client = {
        tokens: perClientBurst,
        lastRefillMs: Date.now(),
        totalAllowed: 0,
        totalThrottled: 0,
      };
      this.clientBuckets.set(clientKey, client);
    } else {
      this.refill(client, perClientRate, perClientBurst);
    }

    if (this.globalBucket.tokens >= 1 && client.tokens >= 1) {
      this.globalBucket.tokens -= 1;
      client.tokens -= 1;
      this.globalBucket.totalAllowed += 1;
      client.totalAllowed += 1;
      return {
        allowed: true,
        remaining: Math.floor(Math.min(this.globalBucket.tokens, client.tokens)),
        retryAfterMs: 0,
        limit: this.maxPerSecond,
      };
    }

    this.globalBucket.totalThrottled += 1;
    client.totalThrottled += 1;
    const retryAfterMs = Math.ceil((1 / this.maxPerSecond) * 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs,
      limit: this.maxPerSecond,
    };
  }

  public simulateTrafficSpike(totalRequests: number, clientKey = "spike-simulator") {
    let allowed = 0;
    let throttled = 0;
    const simBucket: Bucket = {
      tokens: this.maxPerSecond,
      lastRefillMs: Date.now(),
      totalAllowed: 0,
      totalThrottled: 0,
    };
    for (let i = 0; i < totalRequests; i++) {
      if (simBucket.tokens >= 1) {
        simBucket.tokens -= 1;
        allowed++;
      } else {
        throttled++;
      }
    }
    this.globalBucket.totalAllowed += allowed;
    this.globalBucket.totalThrottled += throttled;
    diaryLogger.warn("RateLimiter", `Simulated traffic spike of ${totalRequests} req/s`, {
      clientKey,
      allowed,
      throttled,
      serverStatus: "STABLE",
    });
    return {
      totalRequests,
      allowed,
      throttled,
      maxPerSecond: this.maxPerSecond,
      serverStatus: "STABLE",
    };
  }

  public updateLimits(maxPerSecond: number, burstCapacity?: number) {
    this.maxPerSecond = Math.max(1, Math.min(10000, maxPerSecond));
    this.burstCapacity = Math.max(this.maxPerSecond, burstCapacity || Math.ceil(this.maxPerSecond * 1.2));
    this.globalBucket.tokens = Math.min(this.globalBucket.tokens, this.burstCapacity);
    diaryLogger.info("RateLimiter", "Updated rate limit thresholds", {
      maxPerSecond: this.maxPerSecond,
      burstCapacity: this.burstCapacity,
    });
  }

  public getStatus() {
    this.refill(this.globalBucket, this.maxPerSecond, this.burstCapacity);
    return {
      maxPerSecond: this.maxPerSecond,
      burstCapacity: this.burstCapacity,
      availableTokens: Math.floor(this.globalBucket.tokens),
      totalAllowed: this.globalBucket.totalAllowed,
      totalThrottled: this.globalBucket.totalThrottled,
      activeClients: this.clientBuckets.size,
      status: "PROTECTED",
    };
  }
}

export const rateLimiter = new TokenBucketGatekeeper();

export function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  const result = rateLimiter.evaluate(clientIp);

  res.setHeader("X-RateLimit-Limit", String(result.limit));
  res.setHeader("X-RateLimit-Remaining", String(result.remaining));

  if (!result.allowed) {
    res.setHeader("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
    diaryLogger.warn("RateLimiter", "Request throttled by gatekeeper", {
      ip: clientIp,
      path: req.path,
      retryAfterMs: result.retryAfterMs,
    });
    res.status(429).json({
      error: "Too Many Requests",
      message: "Kathi AI Gatekeeper throttled this burst to keep the server stable. Please retry shortly.",
      retryAfterMs: result.retryAfterMs,
    });
    return;
  }

  next();
}
