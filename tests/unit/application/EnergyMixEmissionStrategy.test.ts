import { EnergyMixEmissionStrategy } from '../../../src/application/strategies/EnergyMixEmissionStrategy';
import { InMemoryVehicleProfileRepository } from '../../../src/infrastructure/repositories/InMemoryVehicleProfileRepository';
import { buildProfile, buildShipment, testConfig } from '../../helpers/factories';

const strategy = new EnergyMixEmissionStrategy();
const repository = new InMemoryVehicleProfileRepository(testConfig());

// Perfil sintético: 0,2 L/km en vacío + 0,01 L/(km·t), a 2,5 kg CO2e/L.
const synthetic = buildProfile();

describe('EnergyMixEmissionStrategy · aritmética del modelo', () => {
  it('aplica consumo = base + coeficiente·toneladas, y emisiones = energía · factor', () => {
    // consumo = 0,2 + 0,01·10 = 0,3 L/km -> 30 L en 100 km -> 30 · 2,5 = 75 kg
    const result = strategy.calculate(buildShipment({ distanceKm: 100, loadTons: 10 }), synthetic);

    expect(result.breakdown[0]!.consumptionPerKm).toBe(0.3);
    expect(result.breakdown[0]!.energyConsumed).toBe(30);
    expect(result.totalCo2eKg).toBe(75);
  });

  it('es lineal en la distancia', () => {
    const short = strategy.calculate(buildShipment({ distanceKm: 100 }), synthetic);
    const long = strategy.calculate(buildShipment({ distanceKm: 200 }), synthetic);

    expect(long.totalCo2eKg).toBeCloseTo(short.totalCo2eKg * 2, 6);
  });

  it('crece de forma monótona con la carga', () => {
    const emissions = [0, 5, 10, 20].map(
      (loadTons) => strategy.calculate(buildShipment({ loadTons }), synthetic).totalCo2eKg,
    );

    expect(emissions).toEqual([...emissions].sort((a, b) => a - b));
    expect(new Set(emissions).size).toBe(emissions.length);
  });

  it('el factor de eficiencia divide al consumo: más eficiencia, menos emisiones', () => {
    const nominal = strategy.calculate(buildShipment({ efficiencyFactor: 1 }), synthetic);
    const efficient = strategy.calculate(buildShipment({ efficiencyFactor: 1.25 }), synthetic);
    const degraded = strategy.calculate(buildShipment({ efficiencyFactor: 0.8 }), synthetic);

    expect(efficient.totalCo2eKg).toBeCloseTo(nominal.totalCo2eKg / 1.25, 6);
    expect(degraded.totalCo2eKg).toBeCloseTo(nominal.totalCo2eKg / 0.8, 6);
    expect(efficient.totalCo2eKg).toBeLessThan(nominal.totalCo2eKg);
    expect(degraded.totalCo2eKg).toBeGreaterThan(nominal.totalCo2eKg);
  });

  it('es determinista: la misma entrada produce exactamente el mismo resultado', () => {
    const shipment = buildShipment({ distanceKm: 137.5, loadTons: 7.25, efficiencyFactor: 1.13 });
    expect(strategy.calculate(shipment, synthetic)).toEqual(strategy.calculate(shipment, synthetic));
  });

  it('no muta ni el envío ni el perfil recibidos (función pura)', () => {
    const shipment = buildShipment();
    const profileSnapshot = JSON.parse(JSON.stringify(synthetic));

    strategy.calculate(shipment, synthetic);

    expect(shipment).toEqual(buildShipment());
    expect(synthetic).toEqual(profileSnapshot);
  });
});

describe('EnergyMixEmissionStrategy · casos de borde', () => {
  it('con distancia cero devuelve cero emisiones y NO intensidades infinitas', () => {
    const result = strategy.calculate(buildShipment({ distanceKm: 0, loadTons: 10 }), synthetic);

    expect(result.totalCo2eKg).toBe(0);
    expect(result.breakdown[0]!.energyConsumed).toBe(0);
    // `null` = "no procede". Un 0 haría creer que el envío es neutro en carbono.
    expect(result.intensity).toEqual({ gCo2ePerKm: null, gCo2ePerTonneKm: null });
    expect(result.breakdown[0]!.sharePct).toBe(0);
    expect(Number.isNaN(result.breakdown[0]!.sharePct)).toBe(false);
  });

  it('con carga cero calcula g/km pero deja g/t·km sin definir', () => {
    const result = strategy.calculate(buildShipment({ distanceKm: 100, loadTons: 0 }), synthetic);

    // 0,2 L/km · 100 km · 2,5 = 50 kg -> 500 g/km
    expect(result.totalCo2eKg).toBe(50);
    expect(result.intensity.gCo2ePerKm).toBe(500);
    expect(result.intensity.gCo2ePerTonneKm).toBeNull();
  });

  it('con un mix eléctrico 100 % renovable consume energía pero no emite', () => {
    const renewable = buildProfile({
      energySources: [
        {
          carrier: 'ELECTRICITY',
          unit: 'kWh',
          distanceShare: 1,
          baseConsumptionPerKm: 1,
          loadConsumptionPerTonneKm: 0,
          emissionFactorKgCo2ePerUnit: 0,
        },
      ],
    });

    const result = strategy.calculate(buildShipment({ distanceKm: 100 }), renewable);

    expect(result.breakdown[0]!.energyConsumed).toBe(100);
    expect(result.totalCo2eKg).toBe(0);
    expect(result.intensity.gCo2ePerKm).toBe(0);
    expect(result.breakdown[0]!.sharePct).toBe(0);
  });

  it('mantiene la precisión con distancias muy grandes', () => {
    const result = strategy.calculate(buildShipment({ distanceKm: 20_000, loadTons: 20 }), synthetic);
    // consumo = 0,2 + 0,2 = 0,4 L/km -> 8000 L -> 20 000 kg
    expect(result.totalCo2eKg).toBe(20_000);
  });
});

describe('EnergyMixEmissionStrategy · vehículos híbridos', () => {
  const hybrid = repository.findByType('HYBRID')!;

  it('reparte la distancia entre los dos vectores energéticos', () => {
    const result = strategy.calculate(buildShipment({ vehicleType: 'HYBRID' }), hybrid);

    expect(result.breakdown).toHaveLength(2);
    expect(result.breakdown.map((item) => item.distanceKm)).toEqual([35, 65]);
    expect(result.breakdown.map((item) => item.carrier)).toEqual(['ELECTRICITY', 'DIESEL']);
    expect(result.breakdown.map((item) => item.unit)).toEqual(['kWh', 'L']);
  });

  it('suma las emisiones de ambos modos', () => {
    const result = strategy.calculate(buildShipment({ vehicleType: 'HYBRID' }), hybrid);

    // Eléctrico: 35 km · 1,10 kWh/km · 0,19 = 7,315 kg
    // Diésel:    65 km · 0,32 L/km   · 2,68 = 55,744 kg
    expect(result.breakdown[0]!.co2eKg).toBeCloseTo(7.315, 4);
    expect(result.breakdown[1]!.co2eKg).toBeCloseTo(55.744, 4);
    expect(result.totalCo2eKg).toBeCloseTo(63.059, 4);
  });

  it('los porcentajes de reparto suman 100 y reflejan el peso real de cada modo', () => {
    const result = strategy.calculate(buildShipment({ vehicleType: 'HYBRID' }), hybrid);
    const total = result.breakdown.reduce((acc, item) => acc + item.sharePct, 0);

    expect(total).toBeCloseTo(100, 2);
    // El 65 % de los kilómetros en diésel produce ~88 % de las emisiones.
    expect(result.breakdown[1]!.sharePct).toBeGreaterThan(85);
  });
});

describe('EnergyMixEmissionStrategy · catálogo real de EcoLogistics', () => {
  const shipment = { distanceKm: 100, loadTons: 10, efficiencyFactor: 1 };

  it.each([
    ['DIESEL', 92.46],
    ['ELECTRIC', 23.37],
    ['HYBRID', 63.059],
  ])('%s emite %p kg CO2e en 100 km con 10 t', (vehicleType, expected) => {
    const profile = repository.findByType(vehicleType)!;
    const result = strategy.calculate(
      { ...shipment, vehicleType: vehicleType as 'DIESEL' },
      profile,
    );

    expect(result.totalCo2eKg).toBeCloseTo(expected, 3);
    expect(result.vehicleLabel).toBe(profile.label);
  });

  it('ordena las tecnologías como cabe esperar: eléctrico < híbrido < diésel', () => {
    const emissions = (['ELECTRIC', 'HYBRID', 'DIESEL'] as const).map(
      (vehicleType) =>
        strategy.calculate({ ...shipment, vehicleType }, repository.findByType(vehicleType)!)
          .totalCo2eKg,
    );

    expect(emissions[0]).toBeLessThan(emissions[1]!);
    expect(emissions[1]).toBeLessThan(emissions[2]!);
  });

  it('calcula la intensidad en g CO2e por tonelada-kilómetro (KPI del marco GLEC)', () => {
    const result = strategy.calculate(
      { ...shipment, vehicleType: 'DIESEL' },
      repository.findByType('DIESEL')!,
    );

    // 92,46 kg -> 92 460 g / (100 km · 10 t) = 92,46 g/t·km
    expect(result.intensity.gCo2ePerTonneKm).toBeCloseTo(92.46, 2);
    expect(result.intensity.gCo2ePerKm).toBeCloseTo(924.6, 2);
  });
});
