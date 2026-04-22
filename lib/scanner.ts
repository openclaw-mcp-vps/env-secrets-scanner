import { createHash } from "node:crypto";

export type Severity = "critical" | "high" | "medium";

type SecretPattern = {
  type: string;
  severity: Severity;
  regex: RegExp;
  remediation: string;
};

export type ScannerFinding = {
  fingerprint: string;
  secretType: string;
  severity: Severity;
  filePath: string;
  lineNumber: number;
  commitSha: string;
  commitUrl: string;
  valuePreview: string;
  entropy: number;
  remediation: string;
  sourceSnippet: string;
};

type FileSnapshot = {
  filePath: string;
  content: string;
  commitSha: string;
  commitUrl: string;
};

const SECRET_PATTERNS: SecretPattern[] = [
  {
    type: "AWS Access Key",
    severity: "critical",
    regex: /\bAKIA[0-9A-Z]{16}\b/g,
    remediation:
      "Deactivate this IAM access key immediately, create a replacement key with least privilege, and migrate workloads to the new credential.",
  },
  {
    type: "AWS Secret Access Key",
    severity: "critical",
    regex: /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})["']?/g,
    remediation:
      "Rotate the AWS secret access key, then purge the leaked value from commit history and move credentials to a secrets manager.",
  },
  {
    type: "Stripe Secret Key",
    severity: "critical",
    regex: /\bsk_(?:live|test)_[0-9a-zA-Z]{20,}\b/g,
    remediation:
      "Roll the Stripe secret key in Dashboard > Developers > API keys and reconfigure all server environments with the new key.",
  },
  {
    type: "OpenAI API Key",
    severity: "critical",
    regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g,
    remediation:
      "Revoke the exposed OpenAI key and generate a new one with scope-limited project permissions.",
  },
  {
    type: "GitHub Personal Access Token",
    severity: "critical",
    regex: /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82,})\b/g,
    remediation:
      "Revoke the exposed token in GitHub settings and replace with a new fine-grained token bound to minimal repo scopes.",
  },
  {
    type: "Slack Bot/User Token",
    severity: "high",
    regex: /\bxox(?:b|p|a|s|r)-[A-Za-z0-9-]{10,48}\b/g,
    remediation:
      "Rotate the Slack token from the app configuration and audit channel/member access for misuse.",
  },
  {
    type: "Google API Key",
    severity: "high",
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    remediation:
      "Restrict and rotate the Google API key, then enforce referrer/IP restrictions from Google Cloud Console.",
  },
  {
    type: "Private Key Block",
    severity: "critical",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
    remediation:
      "Assume this private key is compromised, generate a replacement keypair, and invalidate the old public key wherever it is trusted.",
  },
];

const TOKEN_CANDIDATE_REGEX = /\b[A-Za-z0-9_\-\/=+]{20,}\b/g;

function shannonEntropy(value: string): number {
  if (value.length === 0) {
    return 0;
  }

  const frequency = new Map<string, number>();
  for (const character of value) {
    frequency.set(character, (frequency.get(character) ?? 0) + 1);
  }

  let entropy = 0;
  for (const count of frequency.values()) {
    const probability = count / value.length;
    entropy -= probability * Math.log2(probability);
  }

  return entropy;
}

function maskValue(value: string): string {
  if (value.length <= 10) {
    return "*".repeat(value.length);
  }

  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

function severityFromEntropy(entropy: number): Severity {
  if (entropy >= 4.7) {
    return "critical";
  }
  if (entropy >= 4.3) {
    return "high";
  }
  return "medium";
}

function buildFingerprint(args: {
  secretType: string;
  filePath: string;
  lineNumber: number;
  value: string;
}): string {
  return createHash("sha256")
    .update(`${args.secretType}:${args.filePath}:${args.lineNumber}:${args.value}`)
    .digest("hex");
}

function looksLikeNoiseToken(token: string): boolean {
  const lowered = token.toLowerCase();
  const denyFragments = ["example", "localhost", "placeholder", "sample", "dummy"];
  return denyFragments.some((fragment) => lowered.includes(fragment));
}

export function scanFileSnapshot(snapshot: FileSnapshot): ScannerFinding[] {
  const findings: ScannerFinding[] = [];
  const dedupe = new Set<string>();
  const lines = snapshot.content.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const matchedValues = new Set<string>();

    for (const pattern of SECRET_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match: RegExpExecArray | null = regex.exec(line);

      while (match) {
        const fullMatch = match[0];
        const extracted = match[1] ?? fullMatch;
        const entropy = shannonEntropy(extracted);
        const fingerprint = buildFingerprint({
          secretType: pattern.type,
          filePath: snapshot.filePath,
          lineNumber,
          value: extracted,
        });

        matchedValues.add(extracted);

        if (!dedupe.has(fingerprint)) {
          dedupe.add(fingerprint);
          findings.push({
            fingerprint,
            secretType: pattern.type,
            severity: pattern.severity,
            filePath: snapshot.filePath,
            lineNumber,
            commitSha: snapshot.commitSha,
            commitUrl: snapshot.commitUrl,
            valuePreview: maskValue(extracted),
            entropy,
            remediation: pattern.remediation,
            sourceSnippet: line.trim(),
          });
        }

        match = regex.exec(line);
      }
    }

    const candidateMatches = line.match(TOKEN_CANDIDATE_REGEX) ?? [];
    for (const token of candidateMatches) {
      if (matchedValues.has(token)) {
        continue;
      }

      if (looksLikeNoiseToken(token)) {
        continue;
      }

      if (!/[A-Za-z]/.test(token) || !/[0-9]/.test(token)) {
        continue;
      }

      const entropy = shannonEntropy(token);
      if (entropy < 4.4) {
        continue;
      }

      const fingerprint = buildFingerprint({
        secretType: "High entropy credential candidate",
        filePath: snapshot.filePath,
        lineNumber,
        value: token,
      });

      if (dedupe.has(fingerprint)) {
        continue;
      }

      dedupe.add(fingerprint);
      findings.push({
        fingerprint,
        secretType: "High entropy credential candidate",
        severity: severityFromEntropy(entropy),
        filePath: snapshot.filePath,
        lineNumber,
        commitSha: snapshot.commitSha,
        commitUrl: snapshot.commitUrl,
        valuePreview: maskValue(token),
        entropy,
        remediation:
          "Treat this token as compromised until proven safe. Rotate if valid, then move secret handling to environment variables or a secrets manager.",
        sourceSnippet: line.trim(),
      });
    }
  });

  return findings;
}

export function scanSnapshots(snapshots: FileSnapshot[]): ScannerFinding[] {
  const findings: ScannerFinding[] = [];
  const seen = new Set<string>();

  for (const snapshot of snapshots) {
    const snapshotFindings = scanFileSnapshot(snapshot);
    for (const finding of snapshotFindings) {
      if (seen.has(finding.fingerprint)) {
        continue;
      }
      seen.add(finding.fingerprint);
      findings.push(finding);
    }
  }

  return findings;
}
