import {
  DomainError,
  InvalidVehicleProfileError,
  PayloadExceededError,
  UnsupportedVehicleTypeError,
  ValidationError,
} from '../../../src/domain/errors/DomainError';

describe('jerarquía de errores de dominio', () => {
  it('todos son instancias de Error y de DomainError', () => {
    const errors = [
      new ValidationError('x'),
      new UnsupportedVehicleTypeError('AVION', ['DIESEL']),
      new PayloadExceededError('DIESEL', 30, 25),
      new InvalidVehicleProfileError('DIESEL', 'motivo'),
    ];

    for (const error of errors) {
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(DomainError);
      expect(error.stack).toBeDefined();
    }
  });

  it('expone códigos y estados HTTP estables (contrato de la API)', () => {
    expect(new ValidationError('x')).toMatchObject({ code: 'VALIDATION_ERROR', httpStatus: 400 });
    expect(new UnsupportedVehicleTypeError('AVION', [])).toMatchObject({
      code: 'UNSUPPORTED_VEHICLE_TYPE',
      httpStatus: 422,
    });
    expect(new PayloadExceededError('DIESEL', 30, 25)).toMatchObject({
      code: 'PAYLOAD_EXCEEDED',
      httpStatus: 422,
    });
    expect(new InvalidVehicleProfileError('DIESEL', 'x')).toMatchObject({
      code: 'INVALID_VEHICLE_PROFILE',
      httpStatus: 500,
    });
  });

  it('conserva el nombre de la subclase para los logs', () => {
    expect(new ValidationError('x').name).toBe('ValidationError');
    expect(new PayloadExceededError('DIESEL', 30, 25).name).toBe('PayloadExceededError');
  });

  it('congela los detalles para que nadie los mute tras crearlos', () => {
    const error = new ValidationError('x', { field: 'distanceKm' });
    expect(Object.isFrozen(error.details)).toBe(true);
    expect(() => {
      (error.details as Record<string, unknown>).field = 'otro';
    }).toThrow();
  });

  it('el error de vehículo no soportado enumera las alternativas válidas', () => {
    const error = new UnsupportedVehicleTypeError('AVION', ['DIESEL', 'ELECTRIC']);
    expect(error.message).toContain('AVION');
    expect(error.details).toEqual({
      vehicleType: 'AVION',
      supportedVehicleTypes: ['DIESEL', 'ELECTRIC'],
    });
  });

  it('el error de sobrecarga informa de la carga y del máximo', () => {
    const error = new PayloadExceededError('ELECTRIC', 30, 20);
    expect(error.message).toContain('30');
    expect(error.message).toContain('20');
    expect(error.details).toEqual({ vehicleType: 'ELECTRIC', loadTons: 30, maxPayloadTons: 20 });
  });
});
