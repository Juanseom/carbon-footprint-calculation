import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../../../domain/errors/DomainError';

/**
 * Valida y NORMALIZA `req.body` contra un esquema Zod.
 *
 * El cuerpo se reemplaza por el resultado del parseo, de modo que los
 * controladores trabajan siempre con datos ya saneados y tipados, sin
 * propiedades desconocidas (Zod las rechaza con `strictObject`).
 */
export function validateBody<T>(schema: ZodType<T>) {
  return function validate(req: Request, _res: Response, next: NextFunction): void {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(
        new ValidationError('El cuerpo de la petición no es válido.', {
          issues: result.error.issues.map((issue) => ({
            field: issue.path.join('.') || '(raíz)',
            code: issue.code,
            message: issue.message,
          })),
        }),
      );
      return;
    }

    req.body = result.data;
    next();
  };
}
