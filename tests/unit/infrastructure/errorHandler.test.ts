import type { NextFunction, Request, Response } from 'express';
import { errorHandler } from '../../../src/infrastructure/http/middlewares/errorHandler';
import {
  InvalidVehicleProfileError,
  ValidationError,
} from '../../../src/domain/errors/DomainError';

function buildResponse() {
  const res = {
    headersSent: false,
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: any; headersSent: boolean };
}

const req = { requestId: 'req-123' } as Request;

describe('errorHandler', () => {
  it('traduce un error de dominio a su estado y código', () => {
    const res = buildResponse();

    errorHandler(new ValidationError('dato inválido', { field: 'loadTons' }), req, res, jest.fn());

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'dato inválido', details: { field: 'loadTons' } },
      requestId: 'req-123',
    });
  });

  it('registra los errores de dominio 5xx y devuelve su código estable', () => {
    const res = buildResponse();

    errorHandler(new InvalidVehicleProfileError('HYBRID', 'los repartos no suman 1'), req, res, jest.fn());

    expect(res.statusCode).toBe(500);
    expect(res.body.error.code).toBe('INVALID_VEHICLE_PROFILE');
  });

  it('no filtra el mensaje ni la traza de un error inesperado', () => {
    const res = buildResponse();

    errorHandler(new Error('conexión a postgres://user:pass@db fallida'), req, res, jest.fn());

    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('postgres');
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Se ha producido un error interno en el servicio.',
      details: {},
    });
  });

  it('trata un valor lanzado que no es Error sin romperse', () => {
    const res = buildResponse();

    errorHandler('cadena lanzada', req, res, jest.fn());

    expect(res.statusCode).toBe(500);
  });

  it('traduce el JSON malformado de body-parser a 400 y no a 500', () => {
    const res = buildResponse();
    const parseError = Object.assign(new SyntaxError('Unexpected token }'), {
      status: 400,
      type: 'entity.parse.failed',
      body: '{"a":}',
    });

    errorHandler(parseError, req, res, jest.fn());

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('traduce un cuerpo demasiado grande a 413 (culpa del cliente, no del servicio)', () => {
    const res = buildResponse();
    const tooLarge = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });

    errorHandler(tooLarge, req, res, jest.fn());

    expect(res.statusCode).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('traduce una codificación no soportada a 415', () => {
    const res = buildResponse();
    const unsupported = Object.assign(new Error('unsupported charset'), {
      status: 415,
      type: 'charset.unsupported',
    });

    errorHandler(unsupported, req, res, jest.fn());

    expect(res.statusCode).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('reduce a 400 cualquier otro fallo 4xx de lectura del cuerpo', () => {
    const res = buildResponse();
    const other = Object.assign(new Error('aborted'), { status: 400, type: 'request.aborted' });

    errorHandler(other, req, res, jest.fn());

    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('un fallo 5xx del lector de cuerpo se trata como error interno', () => {
    const res = buildResponse();
    const serverSide = Object.assign(new Error('stream.encoding.set'), {
      status: 500,
      type: 'stream.encoding.set',
    });

    errorHandler(serverSide, req, res, jest.fn());

    expect(res.statusCode).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('un SyntaxError corriente sigue siendo un 500', () => {
    const res = buildResponse();

    errorHandler(new SyntaxError('error de programación'), req, res, jest.fn());

    expect(res.statusCode).toBe(500);
  });

  it('delega en Express si la respuesta ya empezó a enviarse', () => {
    const res = buildResponse();
    res.headersSent = true;
    const next: NextFunction = jest.fn();
    const error = new ValidationError('tarde');

    errorHandler(error, req, res, next);

    expect(next).toHaveBeenCalledWith(error);
    expect(res.statusCode).toBe(0);
  });
});
