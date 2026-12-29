import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { HttpError } from './errors';

/**
 * The Databricks Apps proxy signs people in and sets these headers itself, replacing anything
 * the browser sent. Outside development, a request without them is refused.
 */
export function ownerOf(req: Request): string {
  const email = req.header('x-forwarded-email') ?? req.header('x-forwarded-user');
  if (email && email.length <= 320) return email.trim().toLowerCase();
  if (process.env.NODE_ENV === 'development') return 'local-developer';
  throw new HttpError(401, 'Sign in to Databricks to use Weft.');
}

/** Vite needs inline scripts in development, so the policy applies to the built app only. */
export function securityHeaders(production: boolean): RequestHandler {
  const policy = [
    `default-src 'self'`,
    // The hash is AppKit's own fixed line that reads its settings. No other inline script can run.
    `script-src 'self' 'sha256-yVrk4LyjmPl8qTBbtBYK/+wmplRptpNXKEcL/TXUIlM='`,
    `style-src 'self' 'unsafe-inline'`, // CodeMirror and React set inline styles.
    `img-src 'self' data: https:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
  return (_req, res, next) => {
    if (production) res.setHeader('Content-Security-Policy', policy);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  };
}

/** Another site cannot add this header without a CORS preflight, which the app never approves. */
export const requireAppHeader: RequestHandler = (req, _res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.header('x-weft') !== '1')
    next(new HttpError(403, 'Request blocked.'));
  else next();
};

/** Token bucket per person. In memory is enough because a Databricks App runs as one instance. */
export function rateLimit(perMinute: number, message: string): RequestHandler {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 5_000) {
      for (const [key, b] of buckets) if (now - b.at > 60_000) buckets.delete(key);
    }
    const key = ownerOf(req);
    const bucket = buckets.get(key) ?? { tokens: perMinute, at: now };
    bucket.tokens = Math.min(perMinute, bucket.tokens + ((now - bucket.at) * perMinute) / 60_000);
    bucket.at = now;
    buckets.set(key, bucket);
    if (bucket.tokens < 1) return next(new HttpError(429, message));
    bucket.tokens -= 1;
    next();
  };
}
