/**
 * pages/api/analyse.js
 *
 * Server-side proxy for the Anthropic API.
 * Runs on Vercel's Node.js runtime — NEVER exposed to the browser.
 *
 * SECURITY MODEL:
 *   • ANTHROPIC_API_KEY is stored as a Vercel environment variable.
 *     It is never sent to the client, never in source code, never in git.
 *   • All requests are validated before being forwarded to Anthropic.
 *   • Rate limiting: 10 requests per IP per minute (in-memory, resets on cold start).
 *     For production scale, replace with Redis + upstash/ratelimit.
 *   • Only POST is accepted; all other methods return 405.
 *   • Response from Anthropic is forwarded as-is — client still validates the shape.
 *
 * OWASP refs: A02 (key handling), A03 (injection), A04 (rate limiting), A05 (config)
 */

// ── In-memory rate limiter ──────────────────────────────────────────────────
// Simple token-bucket per IP. Resets on each serverless cold start.
// Good enough for personal/portfolio use; swap for Redis at scale.
const rateLimitMap = new Map(); // ip -> { count, resetAt }

const RATE_LIMIT_MAX      = 10;          // max requests per window
const RATE_LIMIT_WINDOW   = 60 * 1000;  // 1 minute window

function checkServerRateLimit(ip) {
  const now    = Date.now();
  const bucket = rateLimitMap.get(ip);

  if (!bucket || now > bucket.resetAt) {
    // New window
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return { allowed: true };
  }

  if (bucket.count >= RATE_LIMIT_MAX) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    return { allowed: false, retryAfter };
  }

  bucket.count++;
  return { allowed: true };
}

// ── Input validation ────────────────────────────────────────────────────────
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MB — generous for PDF base64

function validateRequestBody(body) {
  if (!body || typeof body !== 'object') return 'Invalid request body.';
  if (!Array.isArray(body.messages))    return 'Missing messages array.';
  if (body.messages.length === 0)       return 'Messages array is empty.';

  // Only forward the exact fields we expect — strip everything else
  // This prevents prompt injection via unexpected body fields
  return null; // null = valid
}

// ── Handler ─────────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  // 1. Method guard
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  // 2. IP-based rate limiting
  // Vercel sets x-forwarded-for; fall back to socket address
  const ip  = (req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'unknown')
                .split(',')[0].trim();
  const rl  = checkServerRateLimit(ip);

  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    return res.status(429).json({
      error: 'Too many requests. Please wait before trying again.',
      retryAfter: rl.retryAfter,
    });
  }

  // 3. Body validation — only accept what we expect
  const validationError = validateRequestBody(req.body);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  // 4. Check API key is configured
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is not set in environment variables.');
    return res.status(500).json({ error: 'Server configuration error.' });
  }

  // 5. Build a clean, allowlisted payload — never forward the raw body
  const payload = {
    model:      'claude-sonnet-4-5-20250929',
    max_tokens: 2000,
    // Only forward the messages array — nothing else from the client body
    messages:   req.body.messages,
  };

  // 6. Forward to Anthropic with a server-side timeout
  const controller = new AbortController();
  const timeoutId  = setTimeout(() => controller.abort(), 55_000); // 55s (Vercel limit is 60s)

  try {
    const anthropicResp = await fetch('https://api.anthropic.com/v1/messages', {
      method:  'POST',
      signal:  controller.signal,
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         apiKey,          // ← key lives here, server-side only
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
    });

    clearTimeout(timeoutId);

    // Forward Anthropic's status and body back to the client
    const data = await anthropicResp.json();

    // Surface 429s from Anthropic as our own 429
    if (anthropicResp.status === 429) {
      return res.status(429).json({ error: 'AI service is busy. Please try again shortly.' });
    }

    if (!anthropicResp.ok) {
      // Log the real error server-side but never send internal details to the client
      console.error('Anthropic API error:', anthropicResp.status, data);
      return res.status(502).json({ error: 'AI service returned an error. Please try again.' });
    }

    return res.status(200).json(data);

  } catch (err) {
    clearTimeout(timeoutId);

    if (err.name === 'AbortError') {
      return res.status(504).json({ error: 'Request timed out. Please try again.' });
    }

    // Log real error server-side, return safe message to client
    console.error('Proxy fetch error:', err);
    return res.status(502).json({ error: 'Could not reach AI service. Please check your connection.' });
  }
}

// Tell Next.js to increase the body size limit for PDF uploads (base64 ~33% larger)
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};
