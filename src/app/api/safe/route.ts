import { z } from "zod";
import { boundedBody } from "@/lib/bounded-body";
import { sameOrigin } from "@/lib/stripe";
import { activePlan, hashRequestIp, requestCustomer } from "@/lib/access";
import { acquireWork, releaseWork, workLimitResponse } from "@/lib/work-budget";
import { appSafetyRules } from "@/lib/budget-policy";
import { langFromRequest } from "@/lib/i18n";
import { LeakCheckError } from "@/lib/bundle-leaks";
import { checkAppSafety } from "@/lib/app-safety";
import { sealFromReport } from "@/lib/site-seal";
import { storeSiteSeal } from "@/lib/site-seal-store";

export const runtime = "nodejs";
export const maxDuration = 45;
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/**
 * Free and unsaved. The report holds masked keys, table names and row counts, never a row or a key.
 * The lock-down SQL for readable tables is part of the pass: without one, only how many tables it covers.
 * A verified owner's check also sets the site's public "Security checked" seal: a date and a count, never a finding.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Open the safety check from DeployDoctor." }, { status: 403, headers });
  let lease: string | null = null;
  try {
    const parsed = z.object({ url: z.string().min(4).max(300) }).safeParse(JSON.parse(await boundedBody(request, 1000)));
    if (!parsed.success) return Response.json({ error: "Enter your live app address." }, { status: 400, headers });
    lease = await acquireWork(appSafetyRules(hashRequestIp(request)), "safe:active", 4, 60);
    const report = await checkAppSafety(parsed.data.url);
    const seal = sealFromReport(report);
    if (seal) await storeSiteSeal(seal);
    if (report.lockdown) {
      const { customer } = await requestCustomer(request).catch(() => ({ customer: null }));
      const paid = Boolean(await activePlan(customer).catch(() => null));
      if (!paid) report.lockdown = { tables: report.lockdown.tables, sql: null, locked: true };
    }
    return Response.json(report, { headers });
  } catch (error) {
    const limited = workLimitResponse(error, langFromRequest(request));
    if (limited) return limited;
    if (error instanceof LeakCheckError) return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof SyntaxError || error instanceof RangeError) return Response.json({ error: "Invalid request." }, { status: 400, headers });
    console.error("Safety check failed");
    return Response.json({ error: "The check could not finish. Try again shortly." }, { status: 503, headers });
  } finally {
    if (lease) await releaseWork(lease);
  }
}
