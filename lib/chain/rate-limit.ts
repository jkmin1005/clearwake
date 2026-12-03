const buckets = new Map<string, number[]>();

export function clientKey(request: Request, route: string): string {
  const fwd = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = fwd || realIp || "local";
  return `${route}:${ip}`;
}

/**
 * In-memory sliding-window rate limiter for Devnet state-mutating endpoints.
 * Protects server-held Devnet deployer SOL from burst abuse.
 */
export function checkRateLimit(
  request: Request,
  route: string,
  limit = 10,
  windowMs = 60_000,
): Response | null {
  const now = Date.now();
  const key = clientKey(request, route);
  const recent = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    const retrySec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    return Response.json(
      { error: `요청이 너무 많습니다. ${retrySec}초 뒤에 다시 시도해 주세요.` },
      { status: 429, headers: { "Retry-After": String(retrySec) } },
    );
  }
  recent.push(now);
  buckets.set(key, recent);
  // Periodically prune stale keys
  if (buckets.size > 500) {
    for (const [k, list] of buckets.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) buckets.delete(k);
    }
  }
  return null;
}
