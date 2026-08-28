import type { EmissionResult } from '../models/EmissionResult';
import type { VehicleProfile } from '../models/EnergyProfile';
import type { Shipment } from '../models/Shipment';

/**
 * Algoritmo de cálculo de emisiones (patrón Strategy).
 *
 * Recibe un envío YA validado y el perfil del vehículo. Debe ser una función
 * pura y determinista: mismos argumentos, mismo resultado, sin efectos de borde.
 */
export interface EmissionStrategy {
  readonly name: string;
  calculate(shipment: Shipment, profile: VehicleProfile): EmissionResult;
}
