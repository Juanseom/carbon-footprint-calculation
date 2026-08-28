import { PayloadExceededError } from '../../domain/errors/DomainError';
import { roundTo } from '../../shared/math';
import type { VehicleProfileRepository } from '../../domain/ports/VehicleProfileRepository';
import type {
  VehicleComparisonEntry,
  VehicleComparisonResult,
} from '../dto/CalculateEmissionsCommand';
import type { CalculateEmissionsUseCase } from './CalculateEmissionsUseCase';

export interface CompareVehiclesCommand {
  readonly distanceKm: unknown;
  readonly loadTons: unknown;
  readonly efficiencyFactor?: unknown;
  /** Vehículo de referencia contra el que se miden los ahorros. */
  readonly baselineVehicleType?: string;
}

const DEFAULT_BASELINE = 'DIESEL';

/**
 * Compara el mismo envío en todos los vehículos de la flota.
 *
 * Es la funcionalidad que convierte al servicio en una herramienta de decisión
 * y no sólo de reporte: responde "¿cuánto CO2e ahorro si asigno este envío al
 * eléctrico?". Reutiliza íntegramente `CalculateEmissionsUseCase` en lugar de
 * duplicar la aritmética (DRY).
 */
export class CompareVehiclesUseCase {
  constructor(
    private readonly vehicleRepository: VehicleProfileRepository,
    private readonly calculateEmissions: CalculateEmissionsUseCase,
  ) {}

  execute(command: CompareVehiclesCommand): VehicleComparisonResult {
    const baselineVehicleType = command.baselineVehicleType ?? DEFAULT_BASELINE;

    const evaluations = this.vehicleRepository.listSupportedTypes().map((vehicleType) => ({
      vehicleType,
      outcome: this.evaluate(vehicleType, command),
    }));

    const baseline = evaluations.find(
      (evaluation) => evaluation.vehicleType === baselineVehicleType.trim().toUpperCase(),
    )?.outcome;
    const baselineCo2eKg = baseline?.kind === 'ok' ? baseline.totalCo2eKg : null;

    const options: VehicleComparisonEntry[] = evaluations.map(({ vehicleType, outcome }) =>
      outcome.kind === 'unavailable'
        ? { vehicleType, available: false, reason: outcome.reason }
        : {
            vehicleType,
            available: true,
            totalCo2eKg: outcome.totalCo2eKg,
            gCo2ePerTonneKm: outcome.gCo2ePerTonneKm,
            savingsVsBaselinePct: computeSavingsPct(outcome.totalCo2eKg, baselineCo2eKg),
          },
    );

    return {
      baselineVehicleType,
      // Se reexponen ya normalizados por la fábrica de envíos.
      distanceKm: Number(command.distanceKm),
      loadTons: Number(command.loadTons),
      bestOption: pickBestOption(options),
      options,
    };
  }

  private evaluate(vehicleType: string, command: CompareVehiclesCommand) {
    try {
      const result = this.calculateEmissions.execute({ ...command, vehicleType });
      return {
        kind: 'ok' as const,
        totalCo2eKg: result.totalCo2eKg,
        gCo2ePerTonneKm: result.intensity.gCo2ePerTonneKm,
      };
    } catch (error) {
      // Que un vehículo no pueda con la carga es información útil de la
      // comparativa. Cualquier otro error (distancia inválida, factor de
      // eficiencia fuera de rango) es un fallo del cliente y debe propagarse:
      // silenciarlo devolvería una comparativa vacía en lugar de un 400 claro.
      if (error instanceof PayloadExceededError) {
        return { kind: 'unavailable' as const, reason: error.message };
      }
      throw error;
    }
  }
}

function computeSavingsPct(totalCo2eKg: number, baselineCo2eKg: number | null): number | null {
  if (baselineCo2eKg === null || baselineCo2eKg <= 0) return null;
  return roundTo(((baselineCo2eKg - totalCo2eKg) / baselineCo2eKg) * 100, 2);
}

function pickBestOption(options: readonly VehicleComparisonEntry[]): string | null {
  const available = options.filter(
    (option): option is Extract<VehicleComparisonEntry, { available: true }> => option.available,
  );
  if (available.length === 0) return null;

  return available.reduce((best, option) =>
    option.totalCo2eKg < best.totalCo2eKg ? option : best,
  ).vehicleType;
}
