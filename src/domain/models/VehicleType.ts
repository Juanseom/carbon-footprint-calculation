/**
 * Tipos de vehículo soportados por la flota de EcoLogistics.
 *
 * Se modela como tupla `as const` + union type derivado, en lugar de `enum` de
 * TypeScript, para evitar el objeto en tiempo de ejecución con doble indexación
 * de los enums numéricos y mantener una única fuente de verdad para el tipo.
 *
 * El catálogo de vehículos (`VehicleProfileRepository`) es quien decide en
 * tiempo de ejecución qué tipos existen; esta lista fija el contrato estático.
 */
export const VEHICLE_TYPES = ['DIESEL', 'ELECTRIC', 'HYBRID'] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** Normaliza la entrada del usuario ("diesel", " Diesel ") a la clave canónica. */
export function normalizeVehicleType(raw: string): string {
  return raw.trim().toUpperCase();
}
