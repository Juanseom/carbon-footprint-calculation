import type { EnergyCarrier, EnergyUnit } from './EnergyProfile';
import type { VehicleType } from './VehicleType';

/** Aportación de una fuente de energía al total de emisiones. */
export interface EnergySourceBreakdown {
  readonly carrier: EnergyCarrier;
  readonly unit: EnergyUnit;
  /** Kilómetros cubiertos con esta fuente. */
  readonly distanceKm: number;
  /** Consumo unitario ya corregido por el factor de eficiencia, en `unit`/km. */
  readonly consumptionPerKm: number;
  /** Energía o combustible total consumido, en `unit`. */
  readonly energyConsumed: number;
  readonly co2eKg: number;
  /** Porcentaje que esta fuente representa sobre el total de emisiones. */
  readonly sharePct: number;
}

/** Indicadores de intensidad de carbono del envío. */
export interface EmissionIntensity {
  /** g CO2e por kilómetro. `null` si la distancia es 0. */
  readonly gCo2ePerKm: number | null;
  /** g CO2e por tonelada-kilómetro (KPI estándar GLEC). `null` si distancia o carga son 0. */
  readonly gCo2ePerTonneKm: number | null;
}

/** Resultado completo e inmutable de un cálculo de huella de carbono. */
export interface EmissionResult {
  readonly vehicleType: VehicleType;
  readonly vehicleLabel: string;
  readonly distanceKm: number;
  readonly loadTons: number;
  readonly efficiencyFactor: number;
  readonly totalCo2eKg: number;
  readonly intensity: EmissionIntensity;
  readonly breakdown: readonly EnergySourceBreakdown[];
}
