// Retry with capped exponential backoff + full jitter (ch13). Only for idempotent work or calls with an idempotency key.
export async function retry(fn, { retries = 3, baseMs = 100, capMs = 2000, isRetryable = () => true, random = Math.random, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      await sleep(Math.floor(random() * Math.min(capMs, baseMs * 2 ** attempt))); // full jitter: 0..min(cap, base·2^n)
    }
  }
}
