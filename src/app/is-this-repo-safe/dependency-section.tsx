import { ScanCheckoutButton } from "@/components/scan-checkout-button";
import type { DependencyReport, DependencyTeaser, DepSeverity } from "@/lib/dependency-safety";

const STATUS: Record<DepSeverity, string> = { critical: "fail", high: "fail", medium: "warn", info: "info" };
const LABEL: Record<DepSeverity, string> = { critical: "Critical", high: "High", medium: "Read this", info: "Fact" };

function listed(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** npm dependencies of a checked repository. Without a pass: counts only. With one: every package, version and reason. */
export function DependencySection({ repo, dependencies }: { repo: string; dependencies: DependencyReport | DependencyTeaser }) {
  const flagged = dependencies.counts.critical + dependencies.counts.high + dependencies.counts.medium;
  // A lookup npm did not answer is said plainly: "no red flags" must never stand in for "could not check".
  const advisories = dependencies.lockfile && dependencies.advisoriesChecked !== false;
  const downloads = dependencies.downloadsChecked !== false;
  const scope = `${dependencies.total.toLocaleString("en-US")} npm package${dependencies.total === 1 ? "" : "s"} (${dependencies.direct} direct)${dependencies.lockfile ? "" : " · no lockfile, so direct dependencies only"}${dependencies.partial ? " · partial" : ""}`;
  const checked = [advisories ? "known malware and security advisories" : null, downloads ? "look-alike names" : null, "unexpected install scripts", downloads ? "packages almost nobody uses" : null].filter(Boolean) as string[];
  const missed = [
    !dependencies.lockfile ? "Without a committed lockfile the exact versions are unknown, so malware and security advisories could not be checked." : !advisories ? "npm's advisory database did not answer, so known malware and security advisories were not checked this time." : null,
    !downloads ? "npm's download counts did not answer, so look-alike names and rarely used packages were not judged." : null,
  ].filter(Boolean).join(" ");
  // Without a lockfile the direct-only scope is already in the title; a lookup that failed is not.
  const complete = (advisories || !dependencies.lockfile) && downloads;
  const title = flagged ? `${flagged} of its packages need a look` : !complete ? "No red flags in what could be checked" : dependencies.lockfile ? "No red flags in its packages" : "No red flags in its direct packages";
  return (
    <section className="dep-check" aria-labelledby="dep-check-title">
      <p className="section-kicker">DEPENDENCIES</p>
      <h2 id="dep-check-title">{title}</h2>
      <p className="plugin-line">{scope}. Checked for {listed(checked)}.{missed ? ` ${missed}` : ""}</p>
      {"locked" in dependencies ? (
        flagged ? (
          <div className="plan-unlock">
            <div>
              <strong>{dependencies.counts.critical} critical · {dependencies.counts.high} high · {dependencies.counts.medium} to read</strong>
              <p>The code in the repository can be clean while a package it installs is not. See which packages, the versions, and why each one was flagged. Included in the 24-hour pass with unlimited scans.</p>
            </div>
            <ScanCheckoutButton plan="day" context={`safety:${repo}`}>See which packages · $2 →</ScanCheckoutButton>
          </div>
        ) : null
      ) : dependencies.findings.length ? (
        <ol className="safe-findings">
          {dependencies.findings.map(f => (
            <li key={`${f.kind}-${f.package}-${f.title}`} className={`is-${STATUS[f.severity]}`}>
              <span className="safe-area">{LABEL[f.severity]} · {f.package}{f.version ? `@${f.version}` : ""}</span>
              <strong>{f.title}</strong>
              <p>{f.detail}{f.url ? <> <a href={f.url} target="_blank" rel="noopener noreferrer">Advisory ↗</a></> : null}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
