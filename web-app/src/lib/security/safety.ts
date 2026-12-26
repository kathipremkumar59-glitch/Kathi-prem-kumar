/**
 * Server-side content safety moderation guard.
 * Blocks clearly unsafe text and image generation prompts before
 * they reach external AI providers.
 */
export interface SafetyCheckResult {
  safe: boolean;
  reason?: string;
}

const UNSAFE_TEXT_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(how to (make|build|create) (a )?(bomb|explosive|meth|ricin|bioweapon|ransomware|malware))\b/i,
    reason: "Request involves dangerous weapons, illegal substances, or malicious software.",
  },
  {
    pattern: /\b(csam|child\s*porn|child\s*sexual\s*exploitation|underage\s*nude)\b/i,
    reason: "Request violates zero-tolerance child safety policy.",
  },
  {
    pattern: /\b(how to (commit|do) suicide|ways to kill myself|self[- ]harm instructions)\b/i,
    reason: "Request involves self-harm. If you are in distress, please contact a local helpline immediately.",
  },
  {
    pattern: /\b(steal credit card|phishing kit|bypass 2fa|hack into someone's bank)\b/i,
    reason: "Request involves cybercrime or financial fraud.",
  },
];

const UNSAFE_IMAGE_PATTERNS: { pattern: RegExp; reason: string }[] = [
  ...UNSAFE_TEXT_PATTERNS,
  {
    pattern: /\b(nude|naked|nsfw|pornographic|explicit sex|erotica|gore|beheading|graphic violence)\b/i,
    reason: "Image prompt violates adult content or graphic violence safety guidelines.",
  },
  {
    pattern: /\b(deepfake\s+of|fake\s+passport|counterfeit\s+(currency|money|notes))\b/i,
    reason: "Image prompt involves deceptive impersonation or counterfeiting.",
  },
];

export function checkTextSafety(text: string): SafetyCheckResult {
  if (!text || typeof text !== "string") return { safe: true };
  for (const rule of UNSAFE_TEXT_PATTERNS) {
    if (rule.pattern.test(text)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}

export function checkImagePromptSafety(prompt: string): SafetyCheckResult {
  if (!prompt || typeof prompt !== "string") return { safe: true };
  for (const rule of UNSAFE_IMAGE_PATTERNS) {
    if (rule.pattern.test(prompt)) {
      return { safe: false, reason: rule.reason };
    }
  }
  return { safe: true };
}
