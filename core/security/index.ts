/**
 * Best-effort secret detection. This is a safety net, NOT a guarantee:
 * always review the output before sharing it.
 */

const SENSITIVE_NAME_PATTERNS: RegExp[] = [
  /^\.env(\..+)?$/i,
  /\.(pem|key|p12|pfx|keystore|jks)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
  /^credentials(\.json)?$/i,
  /^secrets?\.(json|ya?ml|toml)$/i,
];

const SAFE_ENV_TEMPLATES = /^\.env\.(example|sample|template|dist)$/i;

export function isSensitiveFileName(name: string): boolean {
  if (SAFE_ENV_TEMPLATES.test(name)) return false;
  return SENSITIVE_NAME_PATTERNS.some((re) => re.test(name));
}

const CONTENT_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "Private key block", re: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/ },
  { label: "AWS access key ID", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "GitHub token", re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: "Slack token", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { label: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: "API secret key (sk-...)", re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  {
    label: "Hard-coded credential assignment",
    re: /\b(?:api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*["'][^"'\s]{12,}["']/i,
  },
];

/** Returns the labels of every pattern that matched (empty array = nothing found). */
export function scanContentForSecrets(text: string): string[] {
  return CONTENT_PATTERNS.filter(({ re }) => re.test(text)).map(({ label }) => label);
}
