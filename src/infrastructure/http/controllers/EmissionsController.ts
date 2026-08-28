import type { Request, Response } from 'express';
import type { CalculateBatchEmissionsUseCase } from '../../../application/use-cases/CalculateBatchEmissionsUseCase';
import type { CalculateEmissionsUseCase } from '../../../application/use-cases/CalculateEmissionsUseCase';
import type { CompareVehiclesUseCase } from '../../../application/use-cases/CompareVehiclesUseCase';
import type { CalculateEmissionsPayload, CompareVehiclesPayload } from '../validation/schemas';

/**
 * Adaptador HTTP de los casos de uso de emisiones.
 *
 * El controlador NO contiene lógica de negocio: traduce petición -> comando,
 * invoca el caso de uso y envuelve el resultado. Los errores no se capturan
 * aquí: se dejan burbujear hasta el manejador centralizado (Express 5 propaga
 * también los rechazos de promesas), de forma que exista UN único punto donde
 * se decide cómo se muestra un error.
 */
export class EmissionsController {
  constructor(
    private readonly calculateEmissions: CalculateEmissionsUseCase,
    private readonly calculateBatch: CalculateBatchEmissionsUseCase,
    private readonly compareVehicles: CompareVehiclesUseCase,
  ) {}

  calculate = (req: Request, res: Response): void => {
    const payload = req.body as CalculateEmissionsPayload;
    const result = this.calculateEmissions.execute(payload);
    res.status(200).json(envelope(result, req));
  };

  batch = (req: Request, res: Response): void => {
    const { shipments } = req.body as { shipments: CalculateEmissionsPayload[] };
    const result = this.calculateBatch.execute(shipments);
    res.status(200).json(envelope(result, req));
  };

  compare = (req: Request, res: Response): void => {
    const payload = req.body as CompareVehiclesPayload;
    const result = this.compareVehicles.execute(payload);
    res.status(200).json(envelope(result, req));
  };
}

function envelope<T>(data: T, req: Request) {
  return { data, meta: { calculatedAt: new Date().toISOString(), requestId: req.requestId } };
}
