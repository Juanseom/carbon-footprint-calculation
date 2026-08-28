import { InvalidVehicleProfileError } from '../errors/DomainError';
import type { VehicleProfile } from '../models/EnergyProfile';

/** Tolerancia al comparar la suma de reparto de distancia con 1 (coma flotante). */
const SHARE_SUM_TOLERANCE = 1e-9;

/**
 * Comprueba las invariantes de un perfil de vehículo.
 *
 * Vive en el dominio —y no en el repositorio— porque es una regla de negocio:
 * "un vehículo reparte el 100 % de su distancia entre sus fuentes de energía y
 * ninguno de sus coeficientes puede ser negativo". Cualquier adaptador que
 * cargue perfiles (memoria, base de datos, API externa) debe hacerla cumplir.
 *
 * Se invoca en el ARRANQUE (fail fast): un perfil corrupto produciría informes
 * de sostenibilidad silenciosamente erróneos, que es peor que no arrancar.
 */
export function assertValidVehicleProfile(profile: VehicleProfile): void {
  const { vehicleType, energySources, maxPayloadTons } = profile;

  if (energySources.length === 0) {
    throw new InvalidVehicleProfileError(vehicleType, 'no declara ninguna fuente de energía');
  }

  if (!(maxPayloadTons > 0)) {
    throw new InvalidVehicleProfileError(vehicleType, 'la carga útil máxima debe ser positiva');
  }

  for (const source of energySources) {
    if (!(source.distanceShare > 0) || source.distanceShare > 1) {
      throw new InvalidVehicleProfileError(
        vehicleType,
        `el reparto de distancia de '${source.carrier}' debe estar en (0, 1]`,
      );
    }
    if (source.baseConsumptionPerKm < 0 || source.loadConsumptionPerTonneKm < 0) {
      throw new InvalidVehicleProfileError(
        vehicleType,
        `los consumos de '${source.carrier}' no pueden ser negativos`,
      );
    }
    if (source.emissionFactorKgCo2ePerUnit < 0) {
      throw new InvalidVehicleProfileError(
        vehicleType,
        `el factor de emisión de '${source.carrier}' no puede ser negativo`,
      );
    }
  }

  const shareSum = energySources.reduce((acc, source) => acc + source.distanceShare, 0);
  if (Math.abs(shareSum - 1) > SHARE_SUM_TOLERANCE) {
    throw new InvalidVehicleProfileError(
      vehicleType,
      `el reparto de distancia entre fuentes suma ${shareSum} y debe sumar 1`,
    );
  }
}
