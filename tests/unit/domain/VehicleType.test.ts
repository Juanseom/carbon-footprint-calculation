import { VEHICLE_TYPES, normalizeVehicleType } from '../../../src/domain/models/VehicleType';

describe('normalizeVehicleType', () => {
  it.each([
    ['diesel', 'DIESEL'],
    ['  Hybrid  ', 'HYBRID'],
    ['ElEcTrIc', 'ELECTRIC'],
    ['', ''],
    ['   ', ''],
  ])('normaliza %p a %p', (raw, expected) => {
    expect(normalizeVehicleType(raw)).toBe(expected);
  });
});

describe('VEHICLE_TYPES', () => {
  it('declara el contrato estático de la flota sin duplicados', () => {
    expect([...VEHICLE_TYPES]).toEqual(['DIESEL', 'ELECTRIC', 'HYBRID']);
    expect(new Set(VEHICLE_TYPES).size).toBe(VEHICLE_TYPES.length);
  });
});
