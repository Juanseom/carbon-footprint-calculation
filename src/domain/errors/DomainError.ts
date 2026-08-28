/**
 * Jerarquía de errores del dominio.
 *
 * El dominio NO conoce HTTP: expone un `code` estable y un `httpStatus`
 * sugerido que la capa de infraestructura traduce. Así el mismo dominio
 * puede reutilizarse desde una cola de mensajes o un job batch.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly httpStatus: number;
  /** Información estructurada y segura de exponer al cliente. */
  readonly details: Readonly<Record<string, unknown>>;

  protected constructor(message: string, details: Record<string, unknown>) {
    super(message);
    this.name = new.target.name;
    this.details = Object.freeze({ ...details });
    Error.captureStackTrace?.(this, new.target);
  }
}

/** El payload no cumple el contrato de entrada (tipos, rangos, campos). */
export class ValidationError extends DomainError {
  readonly code = 'VALIDATION_ERROR';
  readonly httpStatus = 400;

  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message, details);
  }
}

/** El tipo de vehículo no está registrado en el catálogo de la flota. */
export class UnsupportedVehicleTypeError extends DomainError {
  readonly code = 'UNSUPPORTED_VEHICLE_TYPE';
  readonly httpStatus = 422;

  constructor(vehicleType: string, supported: readonly string[]) {
    super(`El tipo de vehículo '${vehicleType}' no está soportado.`, {
      vehicleType,
      supportedVehicleTypes: [...supported],
    });
  }
}

/** La carga supera la capacidad homologada del vehículo. */
export class PayloadExceededError extends DomainError {
  readonly code = 'PAYLOAD_EXCEEDED';
  readonly httpStatus = 422;

  constructor(vehicleType: string, loadTons: number, maxPayloadTons: number) {
    super(
      `La carga de ${loadTons} t supera la capacidad de ${maxPayloadTons} t del vehículo '${vehicleType}'.`,
      { vehicleType, loadTons, maxPayloadTons },
    );
  }
}

/** El catálogo de vehículos contiene un perfil inconsistente (fallo de configuración). */
export class InvalidVehicleProfileError extends DomainError {
  readonly code = 'INVALID_VEHICLE_PROFILE';
  readonly httpStatus = 500;

  constructor(vehicleType: string, reason: string) {
    super(`Perfil del vehículo '${vehicleType}' inválido: ${reason}`, { vehicleType, reason });
  }
}
