import { CalculateEmissionsUseCase } from '../../../src/application/use-cases/CalculateEmissionsUseCase';
import { CompareVehiclesUseCase } from '../../../src/application/use-cases/CompareVehiclesUseCase';
import { EmissionStrategyRegistry } from '../../../src/application/strategies/EmissionStrategyRegistry';
import { EnergyMixEmissionStrategy } from '../../../src/application/strategies/EnergyMixEmissionStrategy';
import { ValidationError } from '../../../src/domain/errors/DomainError';
import { InMemoryVehicleProfileRepository } from '../../../src/infrastructure/repositories/InMemoryVehicleProfileRepository';
import { testConfig } from '../../helpers/factories';

function buildUseCase() {
  const repository = new InMemoryVehicleProfileRepository(testConfig());
  const registry = new EmissionStrategyRegistry(new EnergyMixEmissionStrategy());
  const calculate = new CalculateEmissionsUseCase(repository, registry);
  return new CompareVehiclesUseCase(repository, calculate);
}

describe('CompareVehiclesUseCase', () => {
  const useCase = buildUseCase();

  it('evalúa todos los vehículos del catálogo', () => {
    const result = useCase.execute({ distanceKm: 100, loadTons: 10 });

    expect(result.options.map((option) => option.vehicleType)).toEqual([
      'DIESEL',
      'ELECTRIC',
      'HYBRID',
    ]);
  });

  it('elige como mejor opción la de menor huella', () => {
    const result = useCase.execute({ distanceKm: 100, loadTons: 10 });

    expect(result.bestOption).toBe('ELECTRIC');
  });

  it('calcula el ahorro porcentual frente al diésel de referencia', () => {
    const result = useCase.execute({ distanceKm: 100, loadTons: 10 });
    const electric = result.options.find((option) => option.vehicleType === 'ELECTRIC');

    expect(electric).toMatchObject({ available: true });
    // (92,46 - 23,37) / 92,46 = 74,72 %
    expect((electric as { savingsVsBaselinePct: number }).savingsVsBaselinePct).toBeCloseTo(74.72, 1);
  });

  it('la referencia se compara consigo misma con un ahorro del 0 %', () => {
    const result = useCase.execute({ distanceKm: 100, loadTons: 10 });
    const diesel = result.options.find((option) => option.vehicleType === 'DIESEL');

    expect((diesel as { savingsVsBaselinePct: number }).savingsVsBaselinePct).toBe(0);
  });

  it('admite cambiar el vehículo de referencia', () => {
    const result = useCase.execute({
      distanceKm: 100,
      loadTons: 10,
      baselineVehicleType: 'electric',
    });
    const diesel = result.options.find((option) => option.vehicleType === 'DIESEL');

    // Frente al eléctrico, el diésel empeora: ahorro negativo.
    expect((diesel as { savingsVsBaselinePct: number }).savingsVsBaselinePct).toBeLessThan(0);
  });

  it('marca como no disponible el vehículo que no admite la carga, sin tumbar la comparativa', () => {
    // 22 t: caben en diésel (25 t) e híbrido (22 t), pero no en eléctrico (20 t).
    const result = useCase.execute({ distanceKm: 50, loadTons: 22 });

    expect(result.options.find((option) => option.vehicleType === 'ELECTRIC')).toMatchObject({
      available: false,
      reason: expect.stringContaining('supera la capacidad'),
    });
    expect(result.bestOption).toBe('HYBRID');
  });

  it('devuelve intensidades nulas y sin ahorro cuando la distancia es cero', () => {
    const result = useCase.execute({ distanceKm: 0, loadTons: 10 });

    expect(result.options.every((option) => option.available)).toBe(true);
    // Con la referencia a 0 kg no hay porcentaje que calcular: null, no Infinity.
    for (const option of result.options) {
      expect(option).toMatchObject({ savingsVsBaselinePct: null, gCo2ePerTonneKm: null });
    }
  });

  it('propaga los errores de entrada en lugar de devolver una comparativa vacía', () => {
    expect(() => useCase.execute({ distanceKm: -10, loadTons: 5 })).toThrow(ValidationError);
    expect(() => useCase.execute({ distanceKm: 10, loadTons: 5, efficiencyFactor: 0 })).toThrow(
      ValidationError,
    );
  });

  it('devuelve bestOption nulo si ningún vehículo admite la carga', () => {
    const result = useCase.execute({ distanceKm: 10, loadTons: 25.5 });

    expect(result.options.every((option) => !option.available)).toBe(true);
    expect(result.bestOption).toBeNull();
  });
});
