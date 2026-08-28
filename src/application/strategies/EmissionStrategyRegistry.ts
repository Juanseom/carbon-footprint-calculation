import type { EmissionStrategy } from '../../domain/ports/EmissionStrategy';
import { normalizeVehicleType } from '../../domain/models/VehicleType';

/**
 * Registro de estrategias por tipo de vehículo (Strategy + Factory).
 *
 * La estrategia por defecto cubre todo vehículo describible como mezcla de
 * vectores energéticos. Un vehículo con una física distinta (p. ej. hidrógeno,
 * con pérdidas de la pila de combustible no lineales) se incorpora registrando
 * su propia estrategia SIN modificar ni el registro ni las demás estrategias.
 */
export class EmissionStrategyRegistry {
  private readonly strategies = new Map<string, EmissionStrategy>();

  constructor(private readonly defaultStrategy: EmissionStrategy) {}

  register(vehicleType: string, strategy: EmissionStrategy): this {
    this.strategies.set(normalizeVehicleType(vehicleType), strategy);
    return this;
  }

  resolve(vehicleType: string): EmissionStrategy {
    return this.strategies.get(normalizeVehicleType(vehicleType)) ?? this.defaultStrategy;
  }
}
