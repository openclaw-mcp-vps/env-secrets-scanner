import crypto from "node:crypto";
import { shortenSecret } from "@/lib/utils";

type SecretSeverity = "critical" | "high" | "medium";

export type ScannerFinding = {
  secretType: string;
  severity: SecretSeverity;
  valuePreview: string;
  fingerprint: string;
  filePath: string | null;
  commitSha: string | null;
  commitUrl: string | null;
  lineNumber: number | null;
  remediation: string;
  verificationState: "unverified" | "likely_live" | "likely_invalid";
};

type SecretPattern = {
  id: string;
  label: string;
  severity: SecretSeverity;
  regex: RegExp;
  remediation: string;
  extract?: (match: RegExpExecArray) => string;
};

const SECRET_PATTERNS: SecretPattern[] = [
  {
    id: "aws-access-key-id",
    label: "AWS Access Key ID",
    severity: "critical",
    regex: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
    remediation:
      "Disable this key in AWS IAM immediately, rotate credentials, and move access to environment variables or IAM roles."
  },
  {
    id: "aws-secret-access-key",
    label: "AWS Secret Access Key",
    severity: "critical",
    regex:
      /aws(.{0,30})?(secret|access)?.{0,30}[=:]\s*["']?([A-Za-z0-9\/+=]{40})["']?/gi,
    extract: (match) => match[3] || match[0],
    remediation:
      "Rotate the AWS secret in IAM, invalidate old credentials, and keep secrets in AWS Secrets Manager or parameter store."
  },
  {
    id: "stripe-live-secret",
    label: "Stripe Live Secret Key",
    severity: "critical",
    regex: /\b(sk_live_[0-9a-zA-Z]{24,})\b/g,
    extract: (match) => match[1] || match[0],
    remediation:
      "Roll the leaked Stripe key in the Stripe dashboard and migrate code to fetch keys from secure server-side environment variables."
  },
  {
    id: "openai-api-key",
    label: "OpenAI API Key",
    severity: "high",
    regex: /\b(sk-(?:proj-)?[A-Za-z0-9_-]{20,})\b/g,
    extract: (match) => match[1] || match[0],
    remediation:
      "Revoke this API key from the OpenAI dashboard, create a new scoped key, and load it only on the server at runtime."
  },
  {
    id: "github-token",
    label: "GitHub Personal Access Token",
    severity: "high",
    regex: /\b(gh[pousr]_[A-Za-z0-9]{30,})\b/g,
    extract: (match) => match[1] || match[0],
    remediation:
      "Revoke the leaked token in GitHub settings, replace with a fine-grained token, and remove it from code history."
  },
  {
    id: "slack-token",
    label: "Slack Token",
    severity: "high",
    regex: /\b(xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    extract: (match) => match[1] || match[0],
    remediation:
      "Regenerate the Slack token in your app config and store it in a secret manager, never inside repository files."
  },
  {
    id: "google-api-key",
    label: "Google API Key",
    severity: "medium",
    regex: /\b(AIza[0-9A-Za-z\-_]{35})\b/g,
    extract: (match) => match[1] || match[0],
    remediation:
      "Restrict this key by referrer/IP and API scope in Google Cloud, rotate it, and remove hardcoded usage in source files."
  },
  {
    id: "private-key",
    label: "Private Key Block",
    severity: "critical",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    remediation:
      "Treat this private key as compromised, replace key pairs immediately, and keep private keys out of git history."
  }
];

function getExternalValidatorUrl() {
  const value = process.env.SECRET_VALIDATOR_URL;
  if (!value) {
    return null;
  }

  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

function hashFingerprint(input: string) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function parseAddedLines(patch: string) {
  const lines = patch.split("\n");
  const addedLines: Array<{ content: string; lineNumber: number | null }> = [];

  let newLine: number | null = null;

  for (const line of lines) {
    if (line.startsWith("@@")) {
      const match = line.match(/\+(\d+)(?:,\d+)?/);
      newLine = match ? Number(match[1]) : null;
      continue;
    }

    if (line.startsWith("+") && !line.startsWith("+++")) {
      addedLines.push({
        content: line.slice(1),
        lineNumber: newLine
      });
      if (newLine !== null) {
        newLine += 1;
      }
      continue;
    }

    if (line.startsWith("-") && !line.startsWith("---")) {
      continue;
    }

    if (newLine !== null) {
      newLine += 1;
    }
  }

  return addedLines;
}

async function verifyCandidateWithExternalApi(input: {
  secretValue: string;
  secretType: string;
}) {
  const validatorUrl = getExternalValidatorUrl();

  if (!validatorUrl) {
    return "unverified" as const;
  }

  try {
    const response = await fetch(validatorUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: process.env.SECRET_VALIDATOR_TOKEN
          ? `Bearer ${process.env.SECRET_VALIDATOR_TOKEN}`
          : ""
      },
      body: JSON.stringify({
        secretType: input.secretType,
        candidate: input.secretValue
      })
    });

    if (!response.ok) {
      return "unverified" as const;
    }

    const data = (await response.json()) as { state?: string };

    if (data.state === "likely_live" || data.state === "likely_invalid") {
      return data.state;
    }

    return "unverified" as const;
  } catch {
    return "unverified" as const;
  }
}

export async function scanCommitDiff(input: {
  commitSha: string;
  commitUrl: string;
  files: Array<{ filename: string; patch?: string }>;
}) {
  const findings: ScannerFinding[] = [];

  for (const file of input.files) {
    if (!file.patch) {
      continue;
    }

    const lines = parseAddedLines(file.patch);

    for (const { content, lineNumber } of lines) {
      for (const pattern of SECRET_PATTERNS) {
        const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
        let match = regex.exec(content);

        while (match) {
          const secretValue = pattern.extract ? pattern.extract(match) : match[0];
          const fingerprint = hashFingerprint(`${pattern.id}:${secretValue}`);
          const verificationState = await verifyCandidateWithExternalApi({
            secretValue,
            secretType: pattern.id
          });

          findings.push({
            secretType: pattern.label,
            severity: pattern.severity,
            valuePreview: shortenSecret(secretValue),
            fingerprint,
            filePath: file.filename,
            commitSha: input.commitSha,
            commitUrl: input.commitUrl,
            lineNumber,
            remediation: pattern.remediation,
            verificationState
          });

          match = regex.exec(content);
        }
      }
    }
  }

  return dedupeFindings(findings);
}

export function dedupeFindings(findings: ScannerFinding[]) {
  const seen = new Set<string>();
  const unique: ScannerFinding[] = [];

  for (const finding of findings) {
    const key = [
      finding.fingerprint,
      finding.filePath ?? "",
      finding.commitSha ?? "",
      finding.lineNumber ?? ""
    ].join(":");

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(finding);
  }

  return unique;
}
