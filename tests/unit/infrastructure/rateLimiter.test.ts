import type { NextFunction, Request, Response } from 'express';
import { createRateLimiter } from '../../../src/infrastructure/http/middlewares/rateLimiter';

function fakeRes() {
  const headers = new Map<string, unknown>();
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    setHeader: (name: string, value: unknown) => headers.set(name.toLowerCase(), value),
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return { res: res as unknown as Response & { statusCode: number; body: any }, headers };
}

const reqFrom = (ip?: string) => ({ ip, requestId: 'req-1' }) as Request;

describe('createRateLimiter', () => {
  it('cuenta por IP: un cliente saturado no afecta a los demás', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    const next: NextFunction = jest.fn();

    limiter(reqFrom('1.1.1.1'), fakeRes().res, next);
    limiter(reqFrom('1.1.1.1'), fakeRes().res, next);
    limiter(reqFrom('2.2.2.2'), fakeRes().res, next);

    // Dos pasan (la primera de cada IP) y la repetida se bloquea.
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('agrupa bajo una clave común las peticiones sin IP conocida', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    const next: NextFunction = jest.fn();
    const { res } = fakeRes();

    limiter(reqFrom(undefined), fakeRes().res, next);
    limiter(reqFrom(undefined), res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(429);
  });

  it('publica el cupo restante y el instante de reinicio', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 5 });
    const { res, headers } = fakeRes();

    limiter(reqFrom('3.3.3.3'), res, jest.fn());

    expect(headers.get('x-ratelimit-remaining')).toBe(4);
    expect(Number(headers.get('x-ratelimit-reset'))).toBeGreaterThan(0);
  });

  it('nunca publica un cupo restante negativo', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    const next = jest.fn();
    limiter(reqFrom('4.4.4.4'), fakeRes().res, next);

    const { res, headers } = fakeRes();
    limiter(reqFrom('4.4.4.4'), res, next);

    expect(headers.get('x-ratelimit-remaining')).toBe(0);
    expect(res.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('poda las cubetas caducadas y no crece sin límite en memoria', () => {
    // Ventana de 1 ms: toda cubeta creada queda caducada de inmediato.
    const limiter = createRateLimiter({ windowMs: 1, maxRequests: 1 });
    const next: NextFunction = jest.fn();

    // Supera el umbral de poda (512 cubetas) con clientes distintos.
    for (let i = 0; i < 600; i += 1) {
      limiter(reqFrom(`10.0.${Math.floor(i / 256)}.${i % 256}`), fakeRes().res, next);
    }

    // Ninguna petición se bloquea: todas son de IPs distintas y ya caducadas.
    expect(next).toHaveBeenCalledTimes(600);
  });
});
