import type { AppConfig } from './config/env';
import { CalculateBatchEmissionsUseCase } from './application/use-cases/CalculateBatchEmissionsUseCase';
import { CalculateEmissionsUseCase } from './application/use-cases/CalculateEmissionsUseCase';
import { CompareVehiclesUseCase } from './application/use-cases/CompareVehiclesUseCase';
import { EmissionStrategyRegistry } from './application/strategies/EmissionStrategyRegistry';
import { EnergyMixEmissionStrategy } from './application/strategies/EnergyMixEmissionStrategy';
import type { VehicleProfileRepository } from './domain/ports/VehicleProfileRepository';
import { InMemoryVehicleProfileRepository } from './infrastructure/repositories/InMemoryVehicleProfileRepository';

/** Grafo de dependencias ya resuelto del servicio. */
export interface Container {
  readonly config: AppConfig;
  readonly vehicleRepository: VehicleProfileRepository;
  readonly strategyRegistry: EmissionStrategyRegistry;
  readonly calculateEmissions: CalculateEmissionsUseCase;
  readonly calculateBatch: CalculateBatchEmissionsUseCase;
  readonly compareVehicles: CompareVehiclesUseCase;
}

/**
 * Composition root: el ÚNICO lugar donde se instancian implementaciones concretas.
 *
 * El resto del código depende sólo de interfaces, lo que permite sustituir el
 * repositorio en memoria por uno de base de datos, o inyectar dobles de prueba,
 * sin tocar ni el dominio ni los controladores (Inversión de Dependencias).
 */
export function buildContainer(config: AppConfig): Container {
  const vehicleRepository = new InMemoryVehicleProfileRepository(config);
  const strategyRegistry = new EmissionStrategyRegistry(new EnergyMixEmissionStrategy());

  const calculateEmissions = new CalculateEmissionsUseCase(vehicleRepository, strategyRegistry);

  return {
    config,
    vehicleRepository,
    strategyRegistry,
    calculateEmissions,
    calculateBatch: new CalculateBatchEmissionsUseCase(calculateEmissions),
    compareVehicles: new CompareVehiclesUseCase(vehicleRepository, calculateEmissions),
  };
}
