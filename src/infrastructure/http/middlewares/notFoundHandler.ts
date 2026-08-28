import type { Request, Response } from 'express';

/** Respuesta 404 con el mismo contrato de error que el resto del servicio. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `La ruta ${req.method} ${req.path} no existe.`,
      details: {},
    },
    requestId: req.requestId,
  });
}
