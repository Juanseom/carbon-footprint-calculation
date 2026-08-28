import type { Request, Response } from 'express';
import type { VehicleProfileRepository } from '../../../domain/ports/VehicleProfileRepository';

/**
 * Expone el catálogo de la flota y los factores de emisión en uso.
 *
 * La trazabilidad es un requisito de sostenibilidad: quien consume un informe
 * debe poder auditar CON QUÉ coeficientes se calculó.
 */
export class VehiclesController {
  constructor(private readonly vehicleRepository: VehicleProfileRepository) {}

  list = (req: Request, res: Response): void => {
    const vehicles = this.vehicleRepository.listAll().map((profile) => ({
      vehicleType: profile.vehicleType,
      label: profile.label,
      maxPayloadTons: profile.maxPayloadTons,
      energySources: profile.energySources.map((source) => ({
        carrier: source.carrier,
        unit: source.unit,
        distanceShare: source.distanceShare,
        baseConsumptionPerKm: source.baseConsumptionPerKm,
        loadConsumptionPerTonneKm: source.loadConsumptionPerTonneKm,
        emissionFactorKgCo2ePerUnit: source.emissionFactorKgCo2ePerUnit,
      })),
    }));

    res.status(200).json({
      data: { vehicles },
      meta: { count: vehicles.length, requestId: req.requestId },
    });
  };
}
