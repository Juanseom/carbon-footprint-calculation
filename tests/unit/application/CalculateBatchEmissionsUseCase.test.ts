import { CalculateBatchEmissionsUseCase } from '../../../src/application/use-cases/CalculateBatchEmissionsUseCase';
import { CalculateEmissionsUseCase } from '../../../src/application/use-cases/CalculateEmissionsUseCase';
import { EmissionStrategyRegistry } from '../../../src/application/strategies/EmissionStrategyRegistry';
import { EnergyMixEmissionStrategy } from '../../../src/application/strategies/EnergyMixEmissionStrategy';
import { InMemoryVehicleProfileRepository } from '../../../src/infrastructure/repositories/InMemoryVehicleProfileRepository';
import { testConfig } from '../../helpers/factories';

function buildUseCase() {
  const repository = new InMemoryVehicleProfileRepository(testConfig());
  const registry = new EmissionStrategyRegistry(new EnergyMixEmissionStrategy());
  return new CalculateBatchEmissionsUseCase(new CalculateEmissionsUseCase(repository, registry));
}

describe('CalculateBatchEmissionsUseCase', () => {
  const useCase = buildUseCase();

  it('calcula todos los envíos y agrega el total de la ruta', () => {
    const result = useCase.execute([
      { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10 },
      { vehicleType: 'ELECTRIC', distanceKm: 100, loadTons: 10 },
    ]);

    expect(result.summary).toMatchObject({ requested: 2, succeeded: 2, failed: 0 });
    expect(result.summary.totalCo2eKg).toBeCloseTo(92.46 + 23.37, 3);
    expect(result.summary.totalDistanceKm).toBe(200);
    expect(result.summary.totalTonneKm).toBe(2000);
    // (92,46 + 23,37) kg -> 115 830 g / 2000 t·km = 57,915 -> 57,92 al redondear
    expect(result.summary.averageGCo2ePerTonneKm).toBe(57.92);
  });

  it('conserva el orden y el índice de cada envío', () => {
    const result = useCase.execute([
      { vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1 },
      { vehicleType: 'ELECTRIC', distanceKm: 20, loadTons: 2 },
      { vehicleType: 'HYBRID', distanceKm: 30, loadTons: 3 },
    ]);

    expect(result.items.map((item) => item.index)).toEqual([0, 1, 2]);
  });

  it('devuelve la referencia del cliente para poder casar resultados con su ERP', () => {
    const result = useCase.execute([
      { vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1, reference: 'EXP-001' },
    ]);

    expect(result.items[0]).toMatchObject({ status: 'ok', reference: 'EXP-001' });
  });

  it('omite la referencia cuando el cliente no la envía', () => {
    const result = useCase.execute([{ vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1 }]);

    expect(result.items[0]).not.toHaveProperty('reference');
  });

  it('tolera fallos parciales: un envío inválido no invalida el lote', () => {
    const result = useCase.execute([
      { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10 },
      { vehicleType: 'HELICOPTERO', distanceKm: 100, loadTons: 10, reference: 'EXP-002' },
      { vehicleType: 'ELECTRIC', distanceKm: 100, loadTons: 99 },
    ]);

    expect(result.summary).toMatchObject({ requested: 3, succeeded: 1, failed: 2 });
    expect(result.items[1]).toMatchObject({
      status: 'error',
      index: 1,
      reference: 'EXP-002',
      error: { code: 'UNSUPPORTED_VEHICLE_TYPE' },
    });
    expect(result.items[2]).toMatchObject({ status: 'error', error: { code: 'PAYLOAD_EXCEEDED' } });
    // El agregado sólo cuenta los envíos válidos.
    expect(result.summary.totalCo2eKg).toBeCloseTo(92.46, 3);
  });

  it('con un lote enteramente inválido devuelve totales a cero y ninguna intensidad', () => {
    const result = useCase.execute([{ vehicleType: 'COHETE', distanceKm: 10, loadTons: 1 }]);

    expect(result.summary).toMatchObject({ succeeded: 0, failed: 1, totalCo2eKg: 0 });
    expect(result.summary.averageGCo2ePerTonneKm).toBeNull();
  });

  it('con un lote vacío devuelve un resumen neutro sin romper', () => {
    const result = useCase.execute([]);

    expect(result.items).toEqual([]);
    expect(result.summary).toMatchObject({ requested: 0, succeeded: 0, failed: 0, totalCo2eKg: 0 });
  });

  it('no absorbe errores inesperados: un fallo de programación debe llegar arriba', () => {
    const explodingUseCase = {
      execute: () => {
        throw new TypeError('fallo inesperado en la estrategia');
      },
    } as unknown as CalculateEmissionsUseCase;

    const batch = new CalculateBatchEmissionsUseCase(explodingUseCase);

    expect(() => batch.execute([{ vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1 }])).toThrow(
      TypeError,
    );
  });
});
