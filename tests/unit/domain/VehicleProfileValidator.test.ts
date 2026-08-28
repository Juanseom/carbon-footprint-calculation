import { InvalidVehicleProfileError } from '../../../src/domain/errors/DomainError';
import { assertValidVehicleProfile } from '../../../src/domain/services/VehicleProfileValidator';
import { buildProfile } from '../../helpers/factories';

const source = buildProfile().energySources[0]!;

describe('assertValidVehicleProfile', () => {
  it('acepta un perfil de fuente única con reparto 1', () => {
    expect(() => assertValidVehicleProfile(buildProfile())).not.toThrow();
  });

  it('acepta un perfil híbrido cuyas fuentes reparten el 100 % de la distancia', () => {
    const hybrid = buildProfile({
      energySources: [
        { ...source, distanceShare: 0.35, carrier: 'ELECTRICITY', unit: 'kWh' },
        { ...source, distanceShare: 0.65 },
      ],
    });
    expect(() => assertValidVehicleProfile(hybrid)).not.toThrow();
  });

  it('tolera el error de coma flotante al sumar los repartos', () => {
    // 0.1 + 0.2 + 0.7 === 0.9999999999999999
    const thirds = buildProfile({
      energySources: [
        { ...source, distanceShare: 0.1 },
        { ...source, distanceShare: 0.2 },
        { ...source, distanceShare: 0.7 },
      ],
    });
    expect(() => assertValidVehicleProfile(thirds)).not.toThrow();
  });

  it('rechaza un perfil sin fuentes de energía', () => {
    expect(() => assertValidVehicleProfile(buildProfile({ energySources: [] }))).toThrow(
      /no declara ninguna fuente/,
    );
  });

  it.each([0, -5])('rechaza una carga útil máxima no positiva (%p)', (maxPayloadTons) => {
    expect(() => assertValidVehicleProfile(buildProfile({ maxPayloadTons }))).toThrow(
      /carga útil máxima debe ser positiva/,
    );
  });

  it.each([0, -0.2, 1.5])('rechaza un reparto de distancia fuera de (0, 1]: %p', (distanceShare) => {
    expect(() =>
      assertValidVehicleProfile(buildProfile({ energySources: [{ ...source, distanceShare }] })),
    ).toThrow(/reparto de distancia/);
  });

  it('rechaza consumos negativos', () => {
    expect(() =>
      assertValidVehicleProfile(
        buildProfile({ energySources: [{ ...source, baseConsumptionPerKm: -0.1 }] }),
      ),
    ).toThrow(/consumos .* no pueden ser negativos/);

    expect(() =>
      assertValidVehicleProfile(
        buildProfile({ energySources: [{ ...source, loadConsumptionPerTonneKm: -0.01 }] }),
      ),
    ).toThrow(/consumos .* no pueden ser negativos/);
  });

  it('rechaza un factor de emisión negativo', () => {
    expect(() =>
      assertValidVehicleProfile(
        buildProfile({ energySources: [{ ...source, emissionFactorKgCo2ePerUnit: -1 }] }),
      ),
    ).toThrow(/factor de emisión .* no puede ser negativo/);
  });

  it('rechaza un híbrido cuyos repartos no suman 1 (fuga silenciosa de kilómetros)', () => {
    const broken = buildProfile({
      energySources: [
        { ...source, distanceShare: 0.3 },
        { ...source, distanceShare: 0.3 },
      ],
    });
    expect(() => assertValidVehicleProfile(broken)).toThrow(InvalidVehicleProfileError);
    expect(() => assertValidVehicleProfile(broken)).toThrow(/debe sumar 1/);
  });

  it('identifica el vehículo culpable en los detalles del error', () => {
    try {
      assertValidVehicleProfile(buildProfile({ vehicleType: 'HYBRID', energySources: [] }));
      throw new Error('debería haber lanzado');
    } catch (error) {
      expect((error as InvalidVehicleProfileError).details.vehicleType).toBe('HYBRID');
    }
  });
});
