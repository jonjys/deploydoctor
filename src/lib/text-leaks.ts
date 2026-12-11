/**
 * Secret-shaped values in one piece of text, by type. Shared by the live leak check (server) and "Scan anything",
 * which scans pasted code in the visitor's own browser so it is never uploaded. No Node APIs: it runs in both.
 * Only masked values are returned.
 */
import { findSecrets } from "@/lib/secrets";
import type { Leak, LeakKind, PublicKey } from "@/lib/bundle-leaks-copy";

/** Decodes base64url to text with the platform's own atob, which both browsers and Node have. */
function base64UrlText(value: string): string {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
}

const EXTRA: Array<{ kind: LeakKind; regex: RegExp }> = [
  { kind: "openai-key", regex: /\b(sk-(?:proj|svcacct|admin)-)([A-Za-z0-9_-]{40,})/g },
  { kind: "openai-key", regex: /\b(sk-)([A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20})\b/g },
  { kind: "anthropic-key", regex: /\b(sk-ant-(?:api|admin)\d{2}-)([A-Za-z0-9_-]{80,})/g },
  { kind: "stripe-test-secret", regex: /\b(sk_test_)([0-9A-Za-z]{24,})\b/g },
];
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{20,}/g;

function jwtRole(payload: string): string | null {
  try { const role = (JSON.parse(base64UrlText(payload)) as { role?: unknown }).role; return typeof role === "string" ? role : null; } catch { return null; }
}

/** Secrets and public keys in one downloaded file. Only masked values are returned. */
export function scanText(text: string, file: string): { leaks: Leak[]; publicKeys: PublicKey[] } {
  const leaks: Leak[] = findSecrets(text).map(match => ({ kind: match.kind, severity: "critical" as const, file, masked: match.masked }));
  for (const { kind, regex } of EXTRA) for (const match of text.matchAll(regex)) {
    const [, prefix, body] = match;
    if (new Set(body).size < 10 || /x{6,}|your|example|placeholder/i.test(body)) continue;
    leaks.push({ kind, severity: kind === "stripe-test-secret" ? "warning" : "critical", file, masked: `${prefix}…${body.slice(-4)}` });
  }
  const publicKeys: PublicKey[] = [];
  for (const match of text.matchAll(JWT)) {
    const role = jwtRole(match[1]);
    if (role === "service_role") leaks.push({ kind: "supabase-service-role", severity: "critical", file, masked: `eyJ…${match[0].slice(-4)} (role: service_role)` });
    else if (role === "anon") publicKeys.push({ kind: "supabase-anon", file });
  }
  if (/\bpk_live_[0-9A-Za-z]{24,}/.test(text)) publicKeys.push({ kind: "stripe-publishable", file });
  if (/\bsb_publishable_[0-9A-Za-z_-]{20,}/.test(text)) publicKeys.push({ kind: "supabase-publishable", file });
  return { leaks, publicKeys };
}
