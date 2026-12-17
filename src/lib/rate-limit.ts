const attempts = new Map<string, { count: number; resetAt: number }>();
const maxTrackedKeys = 5_000;

/**
 * Enforces a bounded fixed-window rate limit per key.
 */
export function checkRateLimit(key: string, max = 10, windowMs = 15 * 60_000): boolean {
  const now = Date.now();
  if (attempts.size >= maxTrackedKeys) {
    for (const [trackedKey, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(trackedKey);
    }
    if (attempts.size >= maxTrackedKeys) attempts.clear();
  }

  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

export function clearRateLimit(key: string): void {
  attempts.delete(key);
}
