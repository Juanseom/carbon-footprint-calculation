import { z } from 'zod';
import {
  MAX_DISTANCE_KM,
  MAX_EFFICIENCY_FACTOR,
} from '../../../domain/services/ShipmentFactory';

/**
 * Esquemas de validación del borde HTTP.
 *
 * `strictObject` rechaza propiedades desconocidas: un `distancekm` mal escrito
 * debe producir un 400 explícito y no un cálculo silencioso con la distancia
 * por defecto. También cierra la puerta a que un payload inflado con claves
 * arbitrarias viaje hacia capas internas.
 *
 * Zod 4 rechaza `NaN` e `Infinity` en `z.number()` de serie, de modo que aquí
 * sólo se acotan los rangos de negocio.
 */
const efficiencyFactorSchema = z
  .number()
  .gt(0, 'El factor de eficiencia debe ser mayor que 0.')
  .max(MAX_EFFICIENCY_FACTOR, `El factor de eficiencia no puede superar ${MAX_EFFICIENCY_FACTOR}.`)
  .optional();

export const calculateEmissionsSchema = z.strictObject({
  vehicleType: z
    .string()
    .trim()
    .min(1, 'El tipo de vehículo es obligatorio.')
    .max(32, 'El tipo de vehículo no puede exceder 32 caracteres.'),
  distanceKm: z
    .number()
    .min(0, 'La distancia no puede ser negativa.')
    .max(MAX_DISTANCE_KM, `La distancia no puede superar ${MAX_DISTANCE_KM} km.`),
  loadTons: z.number().min(0, 'El peso de la carga no puede ser negativo.'),
  efficiencyFactor: efficiencyFactorSchema,
  reference: z.string().trim().max(64).optional(),
});

export const compareVehiclesSchema = z.strictObject({
  distanceKm: z.number().min(0).max(MAX_DISTANCE_KM),
  loadTons: z.number().min(0),
  efficiencyFactor: efficiencyFactorSchema,
  baselineVehicleType: z.string().trim().min(1).max(32).optional(),
});

/** El tamaño máximo del lote es configurable: se inyecta al construir el esquema. */
export function buildBatchSchema(maxBatchSize: number) {
  return z.strictObject({
    shipments: z
      .array(calculateEmissionsSchema)
      .min(1, 'El lote debe contener al menos un envío.')
      .max(maxBatchSize, `El lote no puede superar ${maxBatchSize} envíos.`),
  });
}

export type CalculateEmissionsPayload = z.infer<typeof calculateEmissionsSchema>;
export type CompareVehiclesPayload = z.infer<typeof compareVehiclesSchema>;
