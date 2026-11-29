/** Read a request body with an actual byte limit, including chunked requests without Content-Length. */
export async function boundedBody(request: Pick<Request, "body">, limit: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new RangeError("Request body is too large"); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * The client's mistake, not ours: invalid JSON is a 400 and a body over the limit (boundedBody's RangeError) is a 413.
 * Route catch blocks call this before answering 5xx, so a malformed request never reads as an outage.
 */
export function requestBodyError(error: unknown, headers: Record<string, string> = {}): Response | null {
  if (error instanceof SyntaxError) return Response.json({ error: "Request body must be valid JSON." }, { status: 400, headers });
  if (error instanceof RangeError) return Response.json({ error: "Request body is too large." }, { status: 413, headers });
  return null;
}
