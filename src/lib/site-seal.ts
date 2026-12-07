/**
 * "Security checked by DeployDoctor": a public seal a site owner can show, backed by their own verified check.
 * Only a verified owner's check can create or change it, and it says nothing about what failed: a stranger
 * looking at another site's badge learns "checked on <date>" or "no current check", never a finding.
 */
import type { SafetyReport } from "@/lib/app-safety-copy";

export type SiteSeal = {
  host: string;
  /** "checked": every owner check ran and nothing failed. "recheck": the owner's latest check did not pass. */
  status: "checked" | "recheck";
  checkedAt: string;
  /** What the check covered, for the public page. Counts only. */
  passed: number;
  database: boolean;
};

/** A seal is current for 30 days: an app changes, so an old green badge would say more than anyone checked. */
export const SEAL_DAYS = 30;
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** The site host from a URL path segment, lowercased; null for anything that is not a plain public host name. */
export function sealHost(input: string): string | null {
  let host = input.trim().toLowerCase();
  try { host = decodeURIComponent(host); } catch { return null; }
  host = host.replace(/\.$/, "");
  return HOST.test(host) ? host : null;
}

/**
 * What a check changes on the public seal: a new seal, or null to leave the stored one as it is.
 * Unverified checks never touch it. A partial check that found nothing wrong proves too little to grant a seal,
 * and too little to take one away.
 */
export function sealFromReport(report: SafetyReport, now = new Date()): SiteSeal | null {
  if (!report.owner.verified) return null;
  const host = sealHost(report.host);
  if (!host) return null;
  const checkedAt = now.toISOString();
  const database = report.findings.some(finding => finding.area === "database" && finding.status === "pass");
  if (report.verdict === "not-safe") return { host, status: "recheck", checkedAt, passed: 0, database: false };
  if (report.verdict !== "no-issues" || report.partial) return null;
  return { host, status: "checked", checkedAt, passed: report.summary.pass, database };
}

/** A seal still worth showing as green: checked, and within SEAL_DAYS. */
export function sealCurrent(seal: SiteSeal | null, now = new Date()): seal is SiteSeal {
  if (!seal || seal.status !== "checked") return false;
  const age = now.getTime() - Date.parse(seal.checkedAt);
  return Number.isFinite(age) && age >= 0 && age <= SEAL_DAYS * 86_400_000;
}

export function sealDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function sealBadge(seal: SiteSeal | null, now = new Date()): { right: string; color: "green" | "neutral" } {
  if (sealCurrent(seal, now)) return { right: `checked ${sealDate(seal.checkedAt)}`, color: "green" };
  return { right: "no current check", color: "neutral" };
}

/** The HTML a site owner pastes into their footer. */
export function sealSnippet(host: string, site: string): string {
  return `<a href="${site}/safe/${host}" target="_blank" rel="noopener"><img src="${site}/badge/site/${host}.svg" alt="Security checked by DeployDoctor" height="20"></a>`;
}
