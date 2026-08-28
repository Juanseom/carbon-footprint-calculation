import type { AppConfig } from '../../config/env';
import { assertValidVehicleProfile } from '../../domain/services/VehicleProfileValidator';
import type { VehicleProfile } from '../../domain/models/EnergyProfile';
import { normalizeVehicleType } from '../../domain/models/VehicleType';
import type { VehicleProfileRepository } from '../../domain/ports/VehicleProfileRepository';

/**
 * Catálogo de la flota de EcoLogistics.
 *
 * Adaptador en memoria del puerto `VehicleProfileRepository`. Sustituible por
 * uno respaldado por base de datos o por la API de un proveedor de factores de
 * emisión sin que el dominio se entere.
 *
 * Los coeficientes de consumo corresponden a camiones rígidos de reparto
 * regional y son órdenes de magnitud contrastados con literatura del sector
 * (diésel ~28 L/100 km en vacío y ~44 L/100 km a plena carga; camión eléctrico
 * ~0,95–1,5 kWh/km). Para uso en reporting regulatorio deben sustituirse por
 * los factores oficiales de la flota real.
 */
export class InMemoryVehicleProfileRepository implements VehicleProfileRepository {
  private readonly profiles: ReadonlyMap<string, VehicleProfile>;

  constructor(config: AppConfig) {
    const catalog = InMemoryVehicleProfileRepository.buildCatalog(config);
    catalog.forEach(assertValidVehicleProfile);
    this.profiles = new Map(catalog.map((profile) => [profile.vehicleType, profile]));
  }

  findByType(vehicleType: string): VehicleProfile | null {
    return this.profiles.get(normalizeVehicleType(vehicleType)) ?? null;
  }

  listAll(): readonly VehicleProfile[] {
    return [...this.profiles.values()];
  }

  listSupportedTypes(): readonly string[] {
    return [...this.profiles.keys()];
  }

  private static buildCatalog(config: AppConfig): VehicleProfile[] {
    const diesel = config.DIESEL_EMISSION_FACTOR_KG_PER_L;
    const grid = config.GRID_EMISSION_FACTOR_KG_PER_KWH;

    return [
      {
        vehicleType: 'DIESEL',
        label: 'Camión rígido diésel (Euro VI)',
        maxPayloadTons: 25,
        energySources: [
          {
            carrier: 'DIESEL',
            unit: 'L',
            distanceShare: 1,
            baseConsumptionPerKm: 0.28,
            loadConsumptionPerTonneKm: 0.0065,
            emissionFactorKgCo2ePerUnit: diesel,
          },
        ],
      },
      {
        vehicleType: 'ELECTRIC',
        label: 'Camión rígido 100 % eléctrico (BEV)',
        maxPayloadTons: 20,
        energySources: [
          {
            carrier: 'ELECTRICITY',
            unit: 'kWh',
            distanceShare: 1,
            baseConsumptionPerKm: 0.95,
            loadConsumptionPerTonneKm: 0.028,
            emissionFactorKgCo2ePerUnit: grid,
          },
        ],
      },
      {
        // El híbrido enchufable cubre el 35 % de la distancia en modo eléctrico
        // (típicamente el tramo urbano) y el 65 % restante en modo térmico.
        vehicleType: 'HYBRID',
        label: 'Camión híbrido enchufable diésel-eléctrico',
        maxPayloadTons: 22,
        energySources: [
          {
            carrier: 'ELECTRICITY',
            unit: 'kWh',
            distanceShare: 0.35,
            baseConsumptionPerKm: 0.85,
            loadConsumptionPerTonneKm: 0.025,
            emissionFactorKgCo2ePerUnit: grid,
          },
          {
            carrier: 'DIESEL',
            unit: 'L',
            distanceShare: 0.65,
            baseConsumptionPerKm: 0.26,
            loadConsumptionPerTonneKm: 0.006,
            emissionFactorKgCo2ePerUnit: diesel,
          },
        ],
      },
    ];
  }
}
