import type { NextFunction, Request, Response } from 'express';
import { DomainError } from '../../../domain/errors/DomainError';
import { logger } from '../../../shared/logger';

/** Cuerpo de error homogéneo para todo el servicio. */
interface ErrorBody {
  error: { code: string; message: string; details: Record<string, unknown> };
  requestId: string;
}

/**
 * Manejador de errores centralizado (último middleware de la cadena).
 *
 * Reglas:
 *  - Los errores de dominio se traducen a su `httpStatus` y `code` estables.
 *  - Los errores de `body-parser` (JSON ilegible, cuerpo demasiado grande) se
 *    traducen a 400/413. Sin este tramo se convertirían en un 500 engañoso:
 *    la culpa es del cliente, no del servicio.
 *  - Cualquier otro error se registra COMPLETO en el servidor y se responde con
 *    un mensaje genérico: filtrar el mensaje o la traza de un fallo inesperado
 *    hacia el cliente es una fuga de información (rutas, versiones, SQL).
 */
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Si ya se empezaron a enviar cabeceras, Express debe cerrar la conexión.
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof DomainError) {
    if (error.httpStatus >= 500) {
      logger.error('Error de dominio no recuperable', {
        requestId: req.requestId,
        code: error.code,
        message: error.message,
      });
    }
    res.status(error.httpStatus).json(toBody(error.code, error.message, error.details, req));
    return;
  }

  const bodyParserFailure = asBodyParserFailure(error);
  if (bodyParserFailure !== null) {
    res
      .status(bodyParserFailure.status)
      .json(toBody(bodyParserFailure.code, bodyParserFailure.message, {}, req));
    return;
  }

  logger.error('Error no controlado', {
    requestId: req.requestId,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });

  res
    .status(500)
    .json(toBody('INTERNAL_ERROR', 'Se ha producido un error interno en el servicio.', {}, req));
}

function toBody(
  code: string,
  message: string,
  details: Readonly<Record<string, unknown>>,
  req: Request,
): ErrorBody {
  return { error: { code, message, details: { ...details } }, requestId: req.requestId };
}

/**
 * Reconoce los errores que `express.json()` (body-parser) marca con `type` y
 * `status`, y elige el código HTTP correcto para cada uno.
 */
function asBodyParserFailure(
  error: unknown,
): { status: number; code: string; message: string } | null {
  if (!(error instanceof Error) || !('type' in error) || !('status' in error)) return null;

  const { type, status } = error as unknown as { type: string; status: number };

  switch (type) {
    case 'entity.parse.failed':
      return {
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'El cuerpo de la petición no es un JSON válido.',
      };
    case 'entity.too.large':
      return {
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'El cuerpo de la petición supera el tamaño máximo admitido.',
      };
    case 'encoding.unsupported':
    case 'charset.unsupported':
      return {
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'La codificación del cuerpo de la petición no está soportada.',
      };
    default:
      // Otros fallos de lectura del cuerpo atribuibles al cliente (4xx).
      return status >= 400 && status < 500
        ? {
            status: 400,
            code: 'VALIDATION_ERROR',
            message: 'No se ha podido leer el cuerpo de la petición.',
          }
        : null;
  }
}
