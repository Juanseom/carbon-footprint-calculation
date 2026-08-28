import type { AppConfig } from '../../src/config/env';
import { loadConfig } from '../../src/config/env';
import type { VehicleProfile } from '../../src/domain/models/EnergyProfile';
import type { EmissionResult } from '../../src/domain/models/EmissionResult';
import type { Shipment } from '../../src/domain/models/Shipment';
import type { EmissionStrategy } from '../../src/domain/ports/EmissionStrategy';
import type { VehicleProfileRepository } from '../../src/domain/ports/VehicleProfileRepository';

/** Configuración de prueba con los valores por defecto y sobrescrituras puntuales. */
export function testConfig(overrides: Partial<Record<string, string>> = {}): AppConfig {
  return loadConfig({ NODE_ENV: 'test', ...overrides } as NodeJS.ProcessEnv);
}

/** Perfil de vehículo sintético y controlable, para aislar la aritmética. */
export function buildProfile(overrides: Partial<VehicleProfile> = {}): VehicleProfile {
  return {
    vehicleType: 'DIESEL',
    label: 'Vehículo de prueba',
    maxPayloadTons: 20,
    energySources: [
      {
        carrier: 'DIESEL',
        unit: 'L',
        distanceShare: 1,
        baseConsumptionPerKm: 0.2,
        loadConsumptionPerTonneKm: 0.01,
        emissionFactorKgCo2ePerUnit: 2.5,
      },
    ],
    ...overrides,
  };
}

export function buildShipment(overrides: Partial<Shipment> = {}): Shipment {
  return { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10, efficiencyFactor: 1, ...overrides };
}

/** Doble de prueba del repositorio, sin depender del catálogo real. */
export function fakeRepository(profiles: VehicleProfile[]): VehicleProfileRepository {
  const byType = new Map(profiles.map((profile) => [profile.vehicleType, profile]));
  return {
    findByType: (vehicleType) => byType.get(vehicleType.trim().toUpperCase()) ?? null,
    listAll: () => [...byType.values()],
    listSupportedTypes: () => [...byType.keys()],
  };
}

/** Estrategia espía que devuelve un resultado fijo y registra sus invocaciones. */
export function spyStrategy(name = 'spy'): EmissionStrategy & { calls: Shipment[] } {
  const calls: Shipment[] = [];
  return {
    name,
    calls,
    calculate(shipment: Shipment, profile: VehicleProfile): EmissionResult {
      calls.push(shipment);
      return {
        vehicleType: shipment.vehicleType,
        vehicleLabel: profile.label,
        distanceKm: shipment.distanceKm,
        loadTons: shipment.loadTons,
        efficiencyFactor: shipment.efficiencyFactor,
        totalCo2eKg: 42,
        intensity: { gCo2ePerKm: null, gCo2ePerTonneKm: null },
        breakdown: [],
      };
    },
  };
}
