export type BudgetRule = { key: string; limit: number; seconds: number };
/** Diagnosis no longer uses the daily scan quota, but each identity keeps its own daily cap, so one visitor cannot use up the shared site budget. */
export const PAID_DIAGNOSES_PER_DAY = 10;
export const FREE_DIAGNOSES_PER_DAY = 3;
export const AI_SITE_DIAGNOSES_PER_DAY = 40;
export const AI_MAX_OUTPUT_TOKENS = 2000;
export function diagnosisRules(identity: string, paid: boolean): BudgetRule[] {
  return [
    { key: "ai:site:day", limit: AI_SITE_DIAGNOSES_PER_DAY, seconds: 86400 },
    { key: `ai:${identity}:day`, limit: paid ? PAID_DIAGNOSES_PER_DAY : FREE_DIAGNOSES_PER_DAY, seconds: 86400 },
    { key: `ai:${identity}:minute`, limit: 2, seconds: 60 },
  ];
}
export function githubRules(): BudgetRule[] {
  return [{ key: "github:site:hour", limit: 4000, seconds: 3600 }, { key: "github:site:minute", limit: 200, seconds: 60 }];
}
export function detectionRules(identity: string): BudgetRule[] {
  return [{ key: `detect:${identity}`, limit: 10, seconds: 60 }, { key: "detect:site", limit: 50, seconds: 60 }];
}
export function mailRules(recipient: string): BudgetRule[] {
  return [{ key: `watch:mail:${recipient}:cooldown`, limit: 1, seconds: 900 },
    { key: `watch:mail:${recipient}:day`, limit: 3, seconds: 86400 }, { key: "watch:mail:site", limit: 100, seconds: 86400 }];
}

/** Shared across instances, unlike the previous in-memory patch limiter. */
export function patchRules(identity: string, stage: "prepare" | "checkout" | "restore" | "delivery"): BudgetRule[] {
  const limits = { prepare: [6, 60], checkout: [6, 60], restore: [5, 30], delivery: [30, 120] } as const;
  return [{ key: `patch:${stage}:${identity}`, limit: limits[stage][0], seconds: 60 },
    { key: `patch:${stage}:site`, limit: limits[stage][1], seconds: 60 }];
}
/** Live leak checks fetch a stranger's site: few per visitor, a cap per day, and a site-wide ceiling. */
export function leakCheckRules(identity: string): BudgetRule[] {
  return [{ key: `leak:${identity}:minute`, limit: 3, seconds: 60 }, { key: `leak:${identity}:day`, limit: 20, seconds: 86400 },
    { key: "leak:site:minute", limit: 40, seconds: 60 }];
}
/** The live site check fetches the site, up to about 25 pages on it, and VIES once: tighter than the leak check, with its own site-wide ceiling. */
export function siteCheckRules(identity: string): BudgetRule[] {
  return [{ key: `site:${identity}:minute`, limit: 2, seconds: 60 }, { key: `site:${identity}:day`, limit: 15, seconds: 86400 },
    { key: "site:site:minute", limit: 20, seconds: 60 }];
}
/** "Is my app safe?" reads a site and, for its verified owner, probes their Supabase project: a few per visitor. */
export function appSafetyRules(identity: string): BudgetRule[] {
  return [{ key: `safe:${identity}:minute`, limit: 3, seconds: 60 }, { key: `safe:${identity}:day`, limit: 20, seconds: 86400 },
    { key: "safe:site:minute", limit: 30, seconds: 60 }];
}
/** "Is this repo safe?" downloads one public tarball per check: a handful per visitor, a ceiling for the site. */
export function repoSafetyRules(identity: string): BudgetRule[] {
  return [{ key: `reposafe:${identity}:minute`, limit: 4, seconds: 60 }, { key: `reposafe:${identity}:day`, limit: 30, seconds: 86400 },
    { key: "reposafe:site:minute", limit: 30, seconds: 60 }];
}
/** "Can strangers run up my bill?" sends three or four small GETs to the site per check. */
export function billCheckRules(identity: string): BudgetRule[] {
  return [{ key: `bill:${identity}:minute`, limit: 3, seconds: 60 }, { key: `bill:${identity}:day`, limit: 20, seconds: 86400 },
    { key: "bill:site:minute", limit: 30, seconds: 60 }];
}
