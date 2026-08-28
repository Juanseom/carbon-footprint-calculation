import { DomainError } from '../../domain/errors/DomainError';
import { roundTo } from '../../shared/math';
import type {
  BatchEmissionResult,
  BatchItemResult,
  CalculateEmissionsCommand,
} from '../dto/CalculateEmissionsCommand';
import type { CalculateEmissionsUseCase } from './CalculateEmissionsUseCase';

const GRAMS_PER_KG = 1000;

/**
 * Calcula la huella de una ruta completa (varios envíos) en una sola petición.
 *
 * Es tolerante a fallos parciales: un envío inválido no invalida el lote
 * entero. Un cliente que sube 80 expediciones desde su ERP necesita saber
 * CUÁLES fallaron, no recibir un 400 opaco y perder las 79 correctas.
 */
export class CalculateBatchEmissionsUseCase {
  constructor(private readonly calculateEmissions: CalculateEmissionsUseCase) {}

  execute(commands: readonly CalculateEmissionsCommand[]): BatchEmissionResult {
    const items: BatchItemResult[] = commands.map((command, index) =>
      this.runOne(command, index),
    );

    return { summary: this.summarize(commands.length, items), items };
  }

  private runOne(command: CalculateEmissionsCommand, index: number): BatchItemResult {
    try {
      return {
        status: 'ok',
        index,
        ...(command.reference !== undefined ? { reference: command.reference } : {}),
        result: this.calculateEmissions.execute(command),
      };
    } catch (error) {
      // Sólo se absorben los errores de negocio conocidos; un fallo inesperado
      // (bug, configuración corrupta) debe propagarse y devolver un 500 honesto.
      if (!(error instanceof DomainError)) throw error;

      return {
        status: 'error',
        index,
        ...(command.reference !== undefined ? { reference: command.reference } : {}),
        error: { code: error.code, message: error.message, details: { ...error.details } },
      };
    }
  }

  private summarize(requested: number, items: readonly BatchItemResult[]) {
    const succeeded = items.filter(
      (item): item is Extract<BatchItemResult, { status: 'ok' }> => item.status === 'ok',
    );

    const totalCo2eKg = succeeded.reduce((acc, item) => acc + item.result.totalCo2eKg, 0);
    const totalDistanceKm = succeeded.reduce((acc, item) => acc + item.result.distanceKm, 0);
    const totalTonneKm = succeeded.reduce(
      (acc, item) => acc + item.result.distanceKm * item.result.loadTons,
      0,
    );

    return {
      requested,
      succeeded: succeeded.length,
      failed: items.length - succeeded.length,
      totalCo2eKg: roundTo(totalCo2eKg, 4),
      totalDistanceKm: roundTo(totalDistanceKm, 4),
      totalTonneKm: roundTo(totalTonneKm, 4),
      averageGCo2ePerTonneKm:
        totalTonneKm > 0 ? roundTo((totalCo2eKg * GRAMS_PER_KG) / totalTonneKm, 2) : null,
    };
  }
}
