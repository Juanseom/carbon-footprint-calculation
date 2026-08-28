import { PayloadExceededError, ValidationError } from '../errors/DomainError';
import type { VehicleProfile } from '../models/EnergyProfile';
import type { Shipment } from '../models/Shipment';
import type { VehicleType } from '../models/VehicleType';
import { isFiniteNumber } from '../../shared/math';

export const DEFAULT_EFFICIENCY_FACTOR = 1;
export const MIN_EFFICIENCY_FACTOR = 0;
export const MAX_EFFICIENCY_FACTOR = 2;
/** Cota superior sensata para un trayecto terrestre único (~½ vuelta al mundo). */
export const MAX_DISTANCE_KM = 20_000;

/** Entrada sin refinar, tal y como llega desde cualquier adaptador. */
export interface ShipmentInput {
  readonly distanceKm: unknown;
  readonly loadTons: unknown;
  readonly efficiencyFactor?: unknown;
}

/**
 * Construye un `Shipment` válido o falla.
 *
 * Es el ÚNICO camino para crear un envío, de modo que las invariantes de
 * negocio se cumplen sea cual sea el adaptador de entrada (HTTP, cola, CLI).
 * La validación del esquema HTTP no sustituye a esta comprobación: es una
 * primera barrera para dar mensajes de error precisos, no la garantía última.
 */
export function createShipment(input: ShipmentInput, profile: VehicleProfile): Shipment {
  const distanceKm = requireNumberInRange(input.distanceKm, 'distanceKm', 0, MAX_DISTANCE_KM);
  const loadTons = requireNumberInRange(input.loadTons, 'loadTons', 0, profile.maxPayloadTons, {
    onUpperBound: () =>
      new PayloadExceededError(profile.vehicleType, Number(input.loadTons), profile.maxPayloadTons),
  });

  const efficiencyFactor =
    input.efficiencyFactor === undefined || input.efficiencyFactor === null
      ? DEFAULT_EFFICIENCY_FACTOR
      : requireNumberInRange(
          input.efficiencyFactor,
          'efficiencyFactor',
          MIN_EFFICIENCY_FACTOR,
          MAX_EFFICIENCY_FACTOR,
          { exclusiveMin: true },
        );

  return Object.freeze({
    vehicleType: profile.vehicleType as VehicleType,
    distanceKm,
    loadTons,
    efficiencyFactor,
  });
}

interface RangeOptions {
  /** El límite inferior es estricto (`> min` en lugar de `>= min`). */
  readonly exclusiveMin?: boolean;
  /** Error específico a lanzar cuando se supera el límite superior. */
  readonly onUpperBound?: () => Error;
}

function requireNumberInRange(
  value: unknown,
  field: string,
  min: number,
  max: number,
  options: RangeOptions = {},
): number {
  // `typeof NaN === 'number'` e `Infinity` también son `number`: hay que
  // exigir explícitamente finitud, o el cálculo propagaría NaN hasta la respuesta.
  if (!isFiniteNumber(value)) {
    throw new ValidationError(`El campo '${field}' debe ser un número finito.`, {
      field,
      received: describe(value),
    });
  }

  const belowMin = options.exclusiveMin ? value <= min : value < min;
  if (belowMin) {
    throw new ValidationError(
      `El campo '${field}' debe ser ${options.exclusiveMin ? 'mayor que' : 'mayor o igual que'} ${min}.`,
      { field, value, min },
    );
  }

  if (value > max) {
    if (options.onUpperBound) throw options.onUpperBound();
    throw new ValidationError(`El campo '${field}' debe ser menor o igual que ${max}.`, {
      field,
      value,
      max,
    });
  }

  return value;
}

/** Describe un valor inválido sin volcar datos del cliente en los mensajes. */
function describe(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'number') return Number.isNaN(value) ? 'NaN' : String(value);
  return typeof value;
}
