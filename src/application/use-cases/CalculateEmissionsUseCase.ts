import { UnsupportedVehicleTypeError, ValidationError } from '../../domain/errors/DomainError';
import type { EmissionResult } from '../../domain/models/EmissionResult';
import { createShipment } from '../../domain/services/ShipmentFactory';
import type { VehicleProfileRepository } from '../../domain/ports/VehicleProfileRepository';
import type { EmissionStrategyRegistry } from '../strategies/EmissionStrategyRegistry';
import type { CalculateEmissionsCommand } from '../dto/CalculateEmissionsCommand';

/**
 * Caso de uso principal: calcular la huella de carbono de un envío.
 *
 * Orquesta —no calcula—: localiza el perfil del vehículo, construye un envío
 * válido y delega la aritmética en la estrategia correspondiente
 * (Responsabilidad Única). Depende de abstracciones (`VehicleProfileRepository`,
 * `EmissionStrategyRegistry`) inyectadas por el composition root.
 */
export class CalculateEmissionsUseCase {
  constructor(
    private readonly vehicleRepository: VehicleProfileRepository,
    private readonly strategyRegistry: EmissionStrategyRegistry,
  ) {}

  execute(command: CalculateEmissionsCommand): EmissionResult {
    const vehicleType = command.vehicleType;

    if (typeof vehicleType !== 'string' || vehicleType.trim() === '') {
      throw new ValidationError("El campo 'vehicleType' es obligatorio y debe ser una cadena.", {
        field: 'vehicleType',
      });
    }

    const profile = this.vehicleRepository.findByType(vehicleType);
    if (profile === null) {
      throw new UnsupportedVehicleTypeError(
        vehicleType,
        this.vehicleRepository.listSupportedTypes(),
      );
    }

    const shipment = createShipment(command, profile);

    return this.strategyRegistry.resolve(profile.vehicleType).calculate(shipment, profile);
  }
}
