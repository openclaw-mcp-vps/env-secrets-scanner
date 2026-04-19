import crypto from "crypto";

export type ScannerFinding = {
  secretType: string;
  confidence: "high" | "medium";
  filePath: string;
  commitSha?: string;
  snippet: string;
  remediation: string;
  entropy?: number;
  fingerprint: string;
};

type PatternRule = {
  type: string;
  regex: RegExp;
  remediation: string;
};

const PATTERN_RULES: PatternRule[] = [
  {
    type: "AWS Access Key ID",
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    remediation:
      "Rotate the IAM key immediately, remove hardcoded key usage, and load credentials from short-lived IAM roles or environment vault injection."
  },
  {
    type: "AWS Secret Access Key",
    regex: /(?:(?:aws|AWS).{0,20})?([A-Za-z0-9/+]{40})(?![A-Za-z0-9/+])/g,
    remediation:
      "Disable the exposed key pair, issue a new secret, and move AWS auth to role-based credentials (STS) with least privilege."
  },
  {
    type: "OpenAI API Key",
    regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g,
    remediation:
      "Revoke the API key in OpenAI settings, create a scoped replacement, and store it in server-side secret management."
  },
  {
    type: "Stripe Secret Key",
    regex: /\bsk_live_[A-Za-z0-9]{16,}\b/g,
    remediation:
      "Roll the Stripe secret key, audit logs for abuse, and ensure only backend services receive secret keys."
  },
  {
    type: "GitHub Personal Access Token",
    regex: /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    remediation:
      "Revoke the PAT in GitHub immediately, replace with fine-grained tokens or GitHub App credentials, and reduce token scope."
  },
  {
    type: "Slack Token",
    regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
    remediation:
      "Revoke the Slack token, issue a new bot/app token, and move all app tokens to encrypted runtime config."
  },
  {
    type: "Google API Key",
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    remediation:
      "Restrict or rotate the Google API key and enforce IP/domain/service restrictions to prevent unauthorized usage."
  },
  {
    type: "Twilio API Key",
    regex: /\bSK[0-9a-fA-F]{32}\b/g,
    remediation:
      "Revoke the Twilio API key, create a replacement with minimum permissions, and keep keys only in secret stores."
  },
  {
    type: "Generic Private Key Block",
    regex: /-----BEGIN (?:RSA|EC|OPENSSH|DSA|PGP) PRIVATE KEY-----/g,
    remediation:
      "Assume compromise of the private key, rotate all dependent certificates/keys, and remove raw key material from source control."
  }
];

const HIGH_RISK_PATH_HINTS = [
  ".env",
  "secrets",
  "credentials",
  "config",
  "terraform",
  "docker-compose",
  "k8s",
  "values.yaml"
];

function shannonEntropy(input: string) {
  const frequency = new Map<string, number>();
  for (const character of input) {
    frequency.set(character, (frequency.get(character) ?? 0) + 1);
  }

  let entropy = 0;
  for (const count of frequency.values()) {
    const probability = count / input.length;
    entropy -= probability * Math.log2(probability);
  }

  return entropy;
}

function likelyFalsePositive(value: string) {
  const lower = value.toLowerCase();
  return (
    lower.includes("example") ||
    lower.includes("test") ||
    lower.includes("dummy") ||
    lower.includes("sample") ||
    lower.includes("changeme")
  );
}

function redactSecret(secret: string) {
  if (secret.length <= 8) {
    return "[redacted]";
  }

  const start = secret.slice(0, 4);
  const end = secret.slice(-4);
  return `${start}…${end}`;
}

function createSnippet(content: string, matchIndex: number, matchValue: string) {
  const start = Math.max(0, matchIndex - 48);
  const end = Math.min(content.length, matchIndex + matchValue.length + 48);
  const window = content.slice(start, end);

  return window.replace(matchValue, redactSecret(matchValue)).replace(/\s+/g, " ").slice(0, 180);
}

function findingFingerprint(params: {
  secretType: string;
  filePath: string;
  commitSha?: string;
  normalizedValue: string;
}) {
  return crypto
    .createHash("sha256")
    .update(`${params.secretType}:${params.filePath}:${params.commitSha ?? "head"}:${params.normalizedValue}`)
    .digest("hex")
    .slice(0, 32);
}

function addPatternFindings(params: {
  content: string;
  filePath: string;
  commitSha?: string;
  findings: ScannerFinding[];
  maxFindings: number;
}) {
  for (const rule of PATTERN_RULES) {
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    let match: RegExpExecArray | null;

    while ((match = regex.exec(params.content)) !== null) {
      const rawMatch = match[1] ?? match[0];
      if (!rawMatch || likelyFalsePositive(rawMatch)) {
        continue;
      }

      params.findings.push({
        secretType: rule.type,
        confidence: "high",
        filePath: params.filePath,
        commitSha: params.commitSha,
        snippet: createSnippet(params.content, match.index, rawMatch),
        remediation: rule.remediation,
        entropy: Number(shannonEntropy(rawMatch).toFixed(2)),
        fingerprint: findingFingerprint({
          secretType: rule.type,
          filePath: params.filePath,
          commitSha: params.commitSha,
          normalizedValue: rawMatch.toLowerCase()
        })
      });

      if (params.findings.length >= params.maxFindings) {
        return;
      }
    }
  }
}

function addEntropyFindings(params: {
  content: string;
  filePath: string;
  commitSha?: string;
  findings: ScannerFinding[];
  maxFindings: number;
}) {
  const tokenRegex = /\b[A-Za-z0-9_\-/+=]{24,120}\b/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(params.content)) !== null) {
    const token = match[0];
    if (!token) {
      continue;
    }

    if (!/[A-Za-z]/.test(token) || !/[0-9]/.test(token) || likelyFalsePositive(token)) {
      continue;
    }

    if (/^[a-f0-9]{24,120}$/i.test(token)) {
      continue;
    }

    const entropy = shannonEntropy(token);
    const isSensitivePath = HIGH_RISK_PATH_HINTS.some((hint) =>
      params.filePath.toLowerCase().includes(hint)
    );

    if (entropy < (isSensitivePath ? 3.8 : 4.3)) {
      continue;
    }

    params.findings.push({
      secretType: "High-Entropy Token",
      confidence: isSensitivePath ? "high" : "medium",
      filePath: params.filePath,
      commitSha: params.commitSha,
      snippet: createSnippet(params.content, match.index, token),
      remediation:
        "Treat this value as potentially sensitive: rotate if live, replace with environment injection, and add pre-commit secret scanning.",
      entropy: Number(entropy.toFixed(2)),
      fingerprint: findingFingerprint({
        secretType: "entropy",
        filePath: params.filePath,
        commitSha: params.commitSha,
        normalizedValue: token.toLowerCase()
      })
    });

    if (params.findings.length >= params.maxFindings) {
      return;
    }
  }
}

export function scanText(params: {
  content: string;
  filePath: string;
  commitSha?: string;
  maxFindings?: number;
}) {
  const findings: ScannerFinding[] = [];
  const maxFindings = params.maxFindings ?? 80;

  addPatternFindings({
    content: params.content,
    filePath: params.filePath,
    commitSha: params.commitSha,
    findings,
    maxFindings
  });

  if (findings.length < maxFindings) {
    addEntropyFindings({
      content: params.content,
      filePath: params.filePath,
      commitSha: params.commitSha,
      findings,
      maxFindings
    });
  }

  const unique = new Map<string, ScannerFinding>();
  for (const finding of findings) {
    unique.set(finding.fingerprint, finding);
  }

  return [...unique.values()].slice(0, maxFindings);
}

export function scanPatch(params: {
  patch: string;
  filePath: string;
  commitSha: string;
  maxFindings?: number;
}) {
  return scanText({
    content: params.patch,
    filePath: params.filePath,
    commitSha: params.commitSha,
    maxFindings: params.maxFindings ?? 40
  });
}
