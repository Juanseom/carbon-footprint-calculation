import type { VehicleProfile } from '../models/EnergyProfile';

/**
 * Puerto de acceso al catálogo de vehículos y factores de emisión.
 *
 * Los factores de emisión cambian cada año (DEFRA, IPCC, mix eléctrico
 * nacional). Aislarlos tras un puerto permite sustituir el adaptador en
 * memoria por uno de base de datos o de API externa sin tocar el dominio
 * (Inversión de Dependencias).
 */
export interface VehicleProfileRepository {
  /** Devuelve el perfil, o `null` si el tipo no existe en el catálogo. */
  findByType(vehicleType: string): VehicleProfile | null;
  listAll(): readonly VehicleProfile[];
  listSupportedTypes(): readonly string[];
}
