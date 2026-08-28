import { CalculateEmissionsUseCase } from '../../../src/application/use-cases/CalculateEmissionsUseCase';
import { EmissionStrategyRegistry } from '../../../src/application/strategies/EmissionStrategyRegistry';
import {
  PayloadExceededError,
  UnsupportedVehicleTypeError,
  ValidationError,
} from '../../../src/domain/errors/DomainError';
import { buildProfile, fakeRepository, spyStrategy } from '../../helpers/factories';

function buildUseCase() {
  const repository = fakeRepository([
    buildProfile({ vehicleType: 'DIESEL', maxPayloadTons: 25 }),
    buildProfile({ vehicleType: 'ELECTRIC', maxPayloadTons: 20 }),
  ]);
  const strategy = spyStrategy();
  const registry = new EmissionStrategyRegistry(strategy);

  return { useCase: new CalculateEmissionsUseCase(repository, registry), strategy };
}

describe('CalculateEmissionsUseCase · orquestación', () => {
  it('resuelve el perfil, construye el envío y delega en la estrategia', () => {
    const { useCase, strategy } = buildUseCase();

    const result = useCase.execute({ vehicleType: 'DIESEL', distanceKm: 100, loadTons: 5 });

    expect(strategy.calls).toEqual([
      { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 5, efficiencyFactor: 1 },
    ]);
    expect(result.totalCo2eKg).toBe(42);
  });

  it('acepta el tipo de vehículo en cualquier caja y con espacios', () => {
    const { useCase } = buildUseCase();

    expect(useCase.execute({ vehicleType: '  diesel ', distanceKm: 10, loadTons: 1 }).vehicleType).toBe(
      'DIESEL',
    );
  });

  it('propaga el factor de eficiencia indicado por el cliente', () => {
    const { useCase, strategy } = buildUseCase();

    useCase.execute({ vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1, efficiencyFactor: 1.3 });

    expect(strategy.calls[0]!.efficiencyFactor).toBe(1.3);
  });
});

describe('CalculateEmissionsUseCase · errores', () => {
  it('rechaza un tipo de vehículo desconocido enumerando los soportados', () => {
    const { useCase } = buildUseCase();

    try {
      useCase.execute({ vehicleType: 'AVION', distanceKm: 10, loadTons: 1 });
      throw new Error('debería haber lanzado');
    } catch (error) {
      expect(error).toBeInstanceOf(UnsupportedVehicleTypeError);
      expect((error as UnsupportedVehicleTypeError).details.supportedVehicleTypes).toEqual([
        'DIESEL',
        'ELECTRIC',
      ]);
    }
  });

  it.each([
    ['ausente', undefined],
    ['null', null],
    ['numérico', 42],
    ['cadena vacía', ''],
    ['sólo espacios', '   '],
    ['objeto', {}],
  ])('rechaza el tipo de vehículo %s sin llegar a romper por tipos', (_label, vehicleType) => {
    const { useCase } = buildUseCase();

    expect(() => useCase.execute({ vehicleType, distanceKm: 10, loadTons: 1 })).toThrow(
      ValidationError,
    );
  });

  it('no invoca la estrategia si la validación falla', () => {
    const { useCase, strategy } = buildUseCase();

    expect(() => useCase.execute({ vehicleType: 'DIESEL', distanceKm: -5, loadTons: 1 })).toThrow(
      ValidationError,
    );
    expect(strategy.calls).toHaveLength(0);
  });

  it('valida la carga contra el vehículo solicitado', () => {
    const { useCase } = buildUseCase();

    // 22 t caben en el diésel (25 t) pero no en el eléctrico (20 t).
    expect(() =>
      useCase.execute({ vehicleType: 'DIESEL', distanceKm: 10, loadTons: 22 }),
    ).not.toThrow();
    expect(() =>
      useCase.execute({ vehicleType: 'ELECTRIC', distanceKm: 10, loadTons: 22 }),
    ).toThrow(PayloadExceededError);
  });
});
