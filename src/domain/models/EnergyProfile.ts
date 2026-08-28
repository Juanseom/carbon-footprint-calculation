/** Vector energético que alimenta al vehículo. */
export type EnergyCarrier = 'DIESEL' | 'ELECTRICITY';

/** Unidad física en la que se mide el consumo del vector energético. */
export type EnergyUnit = 'L' | 'kWh';

/**
 * Perfil de consumo y emisión de UNA fuente de energía de un vehículo.
 *
 * El consumo se modela como una recta respecto al peso de la carga:
 *
 *     consumo(unidad/km) = baseConsumptionPerKm + loadConsumptionPerTonneKm * toneladas
 *
 * Es la aproximación estándar en logística: un vehículo vacío ya consume
 * (masa en vacío + resistencia aerodinámica) y cada tonelada adicional añade
 * un consumo marginal aproximadamente constante en el rango operativo.
 */
export interface EnergySourceProfile {
  readonly carrier: EnergyCarrier;
  readonly unit: EnergyUnit;
  /**
   * Fracción de la distancia total cubierta con esta fuente (0 < share <= 1).
   * Vehículos puros: 1. Híbridos: reparto entre modo eléctrico y térmico.
   * La suma de los `distanceShare` de un vehículo debe ser 1.
   */
  readonly distanceShare: number;
  /** Consumo con el vehículo vacío, en `unit`/km. */
  readonly baseConsumptionPerKm: number;
  /** Consumo marginal por tonelada transportada, en `unit`/(km·t). */
  readonly loadConsumptionPerTonneKm: number;
  /** Factor de emisión del vector energético, en kg CO2e por `unit`. */
  readonly emissionFactorKgCo2ePerUnit: number;
}

/** Ficha técnica completa de un tipo de vehículo de la flota. */
export interface VehicleProfile {
  readonly vehicleType: string;
  readonly label: string;
  /** Carga útil máxima homologada, en toneladas. */
  readonly maxPayloadTons: number;
  /** Fuentes de energía del vehículo (1 para puros, 2 para híbridos). */
  readonly energySources: readonly EnergySourceProfile[];
}
