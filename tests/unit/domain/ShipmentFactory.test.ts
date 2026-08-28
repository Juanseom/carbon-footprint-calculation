import { PayloadExceededError, ValidationError } from '../../../src/domain/errors/DomainError';
import {
  DEFAULT_EFFICIENCY_FACTOR,
  MAX_DISTANCE_KM,
  createShipment,
} from '../../../src/domain/services/ShipmentFactory';
import { buildProfile } from '../../helpers/factories';

const profile = buildProfile({ vehicleType: 'DIESEL', maxPayloadTons: 25 });

describe('createShipment · camino feliz', () => {
  it('normaliza la entrada y adopta el tipo canónico del perfil', () => {
    const shipment = createShipment({ distanceKm: 120, loadTons: 8, efficiencyFactor: 1.1 }, profile);

    expect(shipment).toEqual({
      vehicleType: 'DIESEL',
      distanceKm: 120,
      loadTons: 8,
      efficiencyFactor: 1.1,
    });
  });

  it('devuelve un objeto inmutable', () => {
    const shipment = createShipment({ distanceKm: 10, loadTons: 1 }, profile);
    expect(Object.isFrozen(shipment)).toBe(true);
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('aplica el factor de eficiencia por defecto cuando es %s', (_label, value) => {
    const shipment = createShipment(
      { distanceKm: 10, loadTons: 1, efficiencyFactor: value },
      profile,
    );
    expect(shipment.efficiencyFactor).toBe(DEFAULT_EFFICIENCY_FACTOR);
  });
});

describe('createShipment · casos de borde admitidos', () => {
  it('acepta distancia cero (vehículo asignado que no llegó a salir)', () => {
    expect(createShipment({ distanceKm: 0, loadTons: 5 }, profile).distanceKm).toBe(0);
  });

  it('acepta carga cero (retorno en vacío)', () => {
    expect(createShipment({ distanceKm: 80, loadTons: 0 }, profile).loadTons).toBe(0);
  });

  it('acepta exactamente la carga útil máxima del vehículo', () => {
    expect(createShipment({ distanceKm: 10, loadTons: 25 }, profile).loadTons).toBe(25);
  });

  it('acepta exactamente la distancia máxima', () => {
    expect(createShipment({ distanceKm: MAX_DISTANCE_KM, loadTons: 1 }, profile).distanceKm).toBe(
      MAX_DISTANCE_KM,
    );
  });
});

describe('createShipment · entradas rechazadas', () => {
  it('rechaza la distancia negativa', () => {
    expect(() => createShipment({ distanceKm: -1, loadTons: 5 }, profile)).toThrow(ValidationError);
  });

  it('rechaza la carga negativa', () => {
    expect(() => createShipment({ distanceKm: 10, loadTons: -0.5 }, profile)).toThrow(
      ValidationError,
    );
  });

  it('rechaza distancias por encima del máximo operativo', () => {
    expect(() => createShipment({ distanceKm: MAX_DISTANCE_KM + 1, loadTons: 1 }, profile)).toThrow(
      /menor o igual que 20000/,
    );
  });

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['cadena numérica', '100'],
    ['null', null],
    ['objeto', {}],
    ['array', []],
    ['booleano', true],
  ])('rechaza la distancia no finita: %s', (_label, value) => {
    expect(() => createShipment({ distanceKm: value, loadTons: 5 }, profile)).toThrow(
      /debe ser un número finito/,
    );
  });

  it('describe el valor recibido sin volcar datos del cliente', () => {
    try {
      createShipment({ distanceKm: Number.NaN, loadTons: 5 }, profile);
      throw new Error('debería haber lanzado');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).details).toEqual({ field: 'distanceKm', received: 'NaN' });
    }
  });

  it.each([
    ['cero', 0],
    ['negativo', -1],
  ])('rechaza el factor de eficiencia %s (evita división por cero)', (_label, value) => {
    expect(() =>
      createShipment({ distanceKm: 10, loadTons: 1, efficiencyFactor: value }, profile),
    ).toThrow(/mayor que 0/);
  });

  it('rechaza un factor de eficiencia irrealmente alto', () => {
    expect(() =>
      createShipment({ distanceKm: 10, loadTons: 1, efficiencyFactor: 2.1 }, profile),
    ).toThrow(/menor o igual que 2/);
  });

  it('lanza PayloadExceededError —y no un error genérico— al superar la carga útil', () => {
    try {
      createShipment({ distanceKm: 10, loadTons: 26 }, profile);
      throw new Error('debería haber lanzado');
    } catch (error) {
      expect(error).toBeInstanceOf(PayloadExceededError);
      expect((error as PayloadExceededError).details).toEqual({
        vehicleType: 'DIESEL',
        loadTons: 26,
        maxPayloadTons: 25,
      });
    }
  });

  it('valida la carga contra el máximo del vehículo concreto, no contra uno global', () => {
    const smallVan = buildProfile({ vehicleType: 'ELECTRIC', maxPayloadTons: 3 });
    expect(() => createShipment({ distanceKm: 10, loadTons: 5 }, smallVan)).toThrow(
      PayloadExceededError,
    );
    expect(() => createShipment({ distanceKm: 10, loadTons: 5 }, profile)).not.toThrow();
  });
});
