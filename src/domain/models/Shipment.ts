import type { VehicleType } from './VehicleType';

/**
 * Envío ya validado y normalizado: es la entrada canónica del dominio.
 * Cualquier objeto de este tipo cumple ya las invariantes de negocio, de forma
 * que el motor de cálculo no vuelve a validar (validación en el borde).
 */
export interface Shipment {
  readonly vehicleType: VehicleType;
  /** Distancia recorrida en kilómetros (>= 0). */
  readonly distanceKm: number;
  /** Peso de la carga en toneladas (>= 0, <= carga útil del vehículo). */
  readonly loadTons: number;
  /**
   * Factor de eficiencia del combustible/energía (0 < f <= 2).
   * 1 = consumo nominal del perfil; 1.2 = un 20 % más eficiente
   * (conducción eficiente, mantenimiento, orografía favorable);
   * 0.8 = un 20 % menos eficiente. Divide al consumo unitario.
   */
  readonly efficiencyFactor: number;
}
