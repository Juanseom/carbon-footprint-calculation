import type { EmissionResult } from '../../domain/models/EmissionResult';

/** Petición de cálculo, agnóstica del transporte. */
export interface CalculateEmissionsCommand {
  readonly vehicleType: unknown;
  readonly distanceKm: unknown;
  readonly loadTons: unknown;
  readonly efficiencyFactor?: unknown;
  /** Referencia opcional del cliente (nº de expedición) para trazar lotes. */
  readonly reference?: string;
}

/** Resultado de un elemento dentro de un cálculo por lotes. */
export type BatchItemResult =
  | { readonly status: 'ok'; readonly index: number; readonly reference?: string; readonly result: EmissionResult }
  | {
      readonly status: 'error';
      readonly index: number;
      readonly reference?: string;
      readonly error: { readonly code: string; readonly message: string; readonly details: Record<string, unknown> };
    };

/** Resumen agregado de un lote de envíos. */
export interface BatchEmissionSummary {
  readonly requested: number;
  readonly succeeded: number;
  readonly failed: number;
  readonly totalCo2eKg: number;
  readonly totalDistanceKm: number;
  readonly totalTonneKm: number;
  readonly averageGCo2ePerTonneKm: number | null;
}

export interface BatchEmissionResult {
  readonly summary: BatchEmissionSummary;
  readonly items: readonly BatchItemResult[];
}

/** Alternativa evaluada al comparar tipos de vehículo para un mismo envío. */
export type VehicleComparisonEntry =
  | {
      readonly vehicleType: string;
      readonly available: true;
      readonly totalCo2eKg: number;
      readonly gCo2ePerTonneKm: number | null;
      /** Reducción porcentual frente a la opción de referencia. Negativo = empeora. */
      readonly savingsVsBaselinePct: number | null;
    }
  | {
      readonly vehicleType: string;
      readonly available: false;
      readonly reason: string;
    };

export interface VehicleComparisonResult {
  readonly baselineVehicleType: string;
  readonly distanceKm: number;
  readonly loadTons: number;
  readonly bestOption: string | null;
  readonly options: readonly VehicleComparisonEntry[];
}
