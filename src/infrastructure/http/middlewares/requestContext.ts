import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Identificador de correlación de la petición. */
      requestId: string;
    }
  }
}

/**
 * Asigna un identificador de correlación a cada petición.
 *
 * Se acepta el `X-Request-Id` entrante para poder seguir una traza a través de
 * varios microservicios, pero se SANEA (formato y longitud) antes de reflejarlo
 * en la respuesta: un encabezado controlado por el cliente que se devuelve tal
 * cual es un vector de inyección de encabezados y de contaminación de logs.
 */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  req.requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
}
