import { InMemoryVehicleProfileRepository } from '../../../src/infrastructure/repositories/InMemoryVehicleProfileRepository';
import { assertValidVehicleProfile } from '../../../src/domain/services/VehicleProfileValidator';
import { testConfig } from '../../helpers/factories';

describe('InMemoryVehicleProfileRepository', () => {
  const repository = new InMemoryVehicleProfileRepository(testConfig());

  it('publica los tres tipos de vehículo de la flota', () => {
    expect(repository.listSupportedTypes()).toEqual(['DIESEL', 'ELECTRIC', 'HYBRID']);
    expect(repository.listAll()).toHaveLength(3);
  });

  it('localiza perfiles sin distinguir mayúsculas ni espacios', () => {
    expect(repository.findByType('electric')?.vehicleType).toBe('ELECTRIC');
    expect(repository.findByType('  Hybrid  ')?.vehicleType).toBe('HYBRID');
  });

  it('devuelve null —y no lanza— ante un tipo desconocido', () => {
    expect(repository.findByType('SUBMARINO')).toBeNull();
    expect(repository.findByType('')).toBeNull();
  });

  it('todos los perfiles del catálogo cumplen las invariantes del dominio', () => {
    for (const profile of repository.listAll()) {
      expect(() => assertValidVehicleProfile(profile)).not.toThrow();
    }
  });

  it('inyecta en el catálogo los factores de emisión configurados', () => {
    const greenGrid = new InMemoryVehicleProfileRepository(
      testConfig({ GRID_EMISSION_FACTOR_KG_PER_KWH: '0.04', DIESEL_EMISSION_FACTOR_KG_PER_L: '3.1' }),
    );

    expect(greenGrid.findByType('ELECTRIC')!.energySources[0]!.emissionFactorKgCo2ePerUnit).toBe(0.04);
    expect(greenGrid.findByType('DIESEL')!.energySources[0]!.emissionFactorKgCo2ePerUnit).toBe(3.1);
  });

  it('el híbrido declara sus dos vectores energéticos repartiendo el 100 % del trayecto', () => {
    const hybrid = repository.findByType('HYBRID')!;
    const shareSum = hybrid.energySources.reduce((acc, source) => acc + source.distanceShare, 0);

    expect(hybrid.energySources).toHaveLength(2);
    expect(shareSum).toBeCloseTo(1, 9);
  });

  it('cada vehículo declara una carga útil realista y positiva', () => {
    for (const profile of repository.listAll()) {
      expect(profile.maxPayloadTons).toBeGreaterThan(0);
      expect(profile.maxPayloadTons).toBeLessThanOrEqual(40);
      expect(profile.label.length).toBeGreaterThan(0);
    }
  });
});
