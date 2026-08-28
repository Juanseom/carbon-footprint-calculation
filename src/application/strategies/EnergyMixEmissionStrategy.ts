import type { EmissionStrategy } from '../../domain/ports/EmissionStrategy';
import type { EmissionResult, EnergySourceBreakdown } from '../../domain/models/EmissionResult';
import type { EnergySourceProfile, VehicleProfile } from '../../domain/models/EnergyProfile';
import type { Shipment } from '../../domain/models/Shipment';
import type { VehicleType } from '../../domain/models/VehicleType';
import { roundTo } from '../../shared/math';

/** Decimales de salida para masas (kg) y energía (L / kWh). */
const MASS_DECIMALS = 4;
/** Decimales de salida para indicadores de intensidad y porcentajes. */
const INDICATOR_DECIMALS = 2;
const GRAMS_PER_KG = 1000;

/**
 * Estrategia de cálculo dirigida por datos, válida para cualquier vehículo
 * descrito como una mezcla de vectores energéticos.
 *
 * Para cada fuente de energía `s` del vehículo:
 *
 *   1. distancia_s      = distanciaTotal * s.distanceShare
 *   2. consumo_s        = (s.base + s.cargaPorTonelada * toneladas) / factorEficiencia   [unidad/km]
 *   3. energía_s        = consumo_s * distancia_s                                        [unidad]
 *   4. emisiones_s      = energía_s * s.factorEmisión                                    [kg CO2e]
 *
 * y el total es la suma de las emisiones de todas las fuentes. Un diésel y un
 * eléctrico son el caso de una sola fuente con `distanceShare = 1`; un híbrido
 * es el caso de dos fuentes cuyos `distanceShare` suman 1. Añadir un vehículo
 * nuevo (GNC, hidrógeno, e-fuel) es, por tanto, añadir DATOS al catálogo y no
 * código nuevo: principio Abierto/Cerrado satisfecho por composición de datos.
 */
export class EnergyMixEmissionStrategy implements EmissionStrategy {
  readonly name = 'energy-mix';

  calculate(shipment: Shipment, profile: VehicleProfile): EmissionResult {
    const { distanceKm, loadTons, efficiencyFactor } = shipment;

    const rawBreakdown = profile.energySources.map((source) =>
      this.calculateSource(source, distanceKm, loadTons, efficiencyFactor),
    );

    const totalCo2eKg = rawBreakdown.reduce((acc, item) => acc + item.co2eKg, 0);

    const breakdown: EnergySourceBreakdown[] = rawBreakdown.map((item) => ({
      carrier: item.carrier,
      unit: item.unit,
      distanceKm: roundTo(item.distanceKm, MASS_DECIMALS),
      consumptionPerKm: roundTo(item.consumptionPerKm, 6),
      energyConsumed: roundTo(item.energyConsumed, MASS_DECIMALS),
      co2eKg: roundTo(item.co2eKg, MASS_DECIMALS),
      // Evita 0/0 = NaN cuando el total es cero (distancia 0 o factores a 0).
      sharePct: totalCo2eKg > 0 ? roundTo((item.co2eKg / totalCo2eKg) * 100, INDICATOR_DECIMALS) : 0,
    }));

    return {
      vehicleType: profile.vehicleType as VehicleType,
      vehicleLabel: profile.label,
      distanceKm,
      loadTons,
      efficiencyFactor,
      totalCo2eKg: roundTo(totalCo2eKg, MASS_DECIMALS),
      intensity: this.buildIntensity(totalCo2eKg, distanceKm, loadTons),
      breakdown,
    };
  }

  private calculateSource(
    source: EnergySourceProfile,
    distanceKm: number,
    loadTons: number,
    efficiencyFactor: number,
  ) {
    const sourceDistanceKm = distanceKm * source.distanceShare;
    const nominalConsumptionPerKm =
      source.baseConsumptionPerKm + source.loadConsumptionPerTonneKm * loadTons;
    // El factor de eficiencia es > 0 por invariante de `Shipment`: no hay división por cero.
    const consumptionPerKm = nominalConsumptionPerKm / efficiencyFactor;
    const energyConsumed = consumptionPerKm * sourceDistanceKm;

    return {
      carrier: source.carrier,
      unit: source.unit,
      distanceKm: sourceDistanceKm,
      consumptionPerKm,
      energyConsumed,
      co2eKg: energyConsumed * source.emissionFactorKgCo2ePerUnit,
    };
  }

  /**
   * Los indicadores de intensidad son cocientes: se devuelve `null` —y no 0 ni
   * `Infinity`— cuando el denominador es cero, porque "no procede" y "cero
   * emisiones por t·km" son afirmaciones distintas para un informe de sostenibilidad.
   */
  private buildIntensity(totalCo2eKg: number, distanceKm: number, loadTons: number) {
    const totalGrams = totalCo2eKg * GRAMS_PER_KG;
    const tonneKm = distanceKm * loadTons;

    return {
      gCo2ePerKm: distanceKm > 0 ? roundTo(totalGrams / distanceKm, INDICATOR_DECIMALS) : null,
      gCo2ePerTonneKm: tonneKm > 0 ? roundTo(totalGrams / tonneKm, INDICATOR_DECIMALS) : null,
    };
  }
}
