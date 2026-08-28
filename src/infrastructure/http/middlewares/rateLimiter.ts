import type { NextFunction, Request, Response } from 'express';

export interface RateLimiterOptions {
  readonly windowMs: number;
  readonly maxRequests: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Limitador de peticiones por IP con ventana fija, sin dependencias externas.
 *
 * El cálculo es barato, pero la API es pública y sin límite un único cliente
 * puede saturar el servicio (DoS por agotamiento de CPU). La limpieza de
 * cubetas caducadas es PEREZOSA —se hace al atender peticiones— y no con
 * `setInterval`: un temporizador activo mantendría vivo el proceso e impediría
 * que Jest termine, además de crecer sin control en memoria.
 *
 * Para un despliegue con varias réplicas debe sustituirse por un limitador
 * distribuido (Redis); esta implementación es por proceso.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, Bucket>();

  const prune = (now: number): void => {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  };

  return function rateLimiter(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    if (buckets.size > 0 && buckets.size % 512 === 0) prune(now);

    const key = req.ip ?? 'unknown';
    const bucket = buckets.get(key);

    if (bucket === undefined || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      setRateHeaders(res, options.maxRequests - 1, now + options.windowMs);
      next();
      return;
    }

    bucket.count += 1;

    if (bucket.count > options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      setRateHeaders(res, 0, bucket.resetAt);
      res.setHeader('Retry-After', retryAfterSeconds);
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Demasiadas peticiones. Inténtelo de nuevo más tarde.',
          details: { retryAfterSeconds },
        },
        requestId: req.requestId,
      });
      return;
    }

    setRateHeaders(res, options.maxRequests - bucket.count, bucket.resetAt);
    next();
  };
}

function setRateHeaders(res: Response, remaining: number, resetAt: number): void {
  res.setHeader('X-RateLimit-Remaining', Math.max(0, remaining));
  res.setHeader('X-RateLimit-Reset', Math.ceil(resetAt / 1000));
}
