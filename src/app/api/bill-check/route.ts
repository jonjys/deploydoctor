import { z } from "zod";
import { boundedBody } from "@/lib/bounded-body";
import { sameOrigin } from "@/lib/stripe";
import { activePlan, hashRequestIp, requestCustomer } from "@/lib/access";
import { acquireWork, releaseWork, workLimitResponse } from "@/lib/work-budget";
import { billCheckRules } from "@/lib/budget-policy";
import { langFromRequest } from "@/lib/i18n";
import { LeakCheckError } from "@/lib/bundle-leaks";
import { checkBill, lockReport } from "@/lib/bill-check";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/**
 * Free and unsaved: what is open and how bad. The fix steps and the pinned next.config come with a pass.
 * The visitor confirms the site is theirs (or that they may test it): the image check asks the site to resize one
 * 1x1 image, which is one optimization on the owner's account.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Open the bill check from DeployDoctor." }, { status: 403, headers });
  let lease: string | null = null;
  try {
    const parsed = z.object({ url: z.string().min(4).max(300), consent: z.literal(true) }).safeParse(JSON.parse(await boundedBody(request, 1000)));
    if (!parsed.success) return Response.json({ error: "Enter your live app address and confirm it is yours." }, { status: 400, headers });
    lease = await acquireWork(billCheckRules(hashRequestIp(request)), "bill:active", 4, 45);
    const report = await checkBill(parsed.data.url);
    const { customer } = await requestCustomer(request).catch(() => ({ customer: null }));
    const paid = Boolean(await activePlan(customer).catch(() => null));
    return Response.json(paid ? report : lockReport(report), { headers });
  } catch (error) {
    const limited = workLimitResponse(error, langFromRequest(request));
    if (limited) return limited;
    if (error instanceof LeakCheckError) return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof SyntaxError || error instanceof RangeError) return Response.json({ error: "Invalid request." }, { status: 400, headers });
    console.error("Bill check failed");
    return Response.json({ error: "The check could not finish. Try again shortly." }, { status: 503, headers });
  } finally {
    if (lease) await releaseWork(lease);
  }
}
