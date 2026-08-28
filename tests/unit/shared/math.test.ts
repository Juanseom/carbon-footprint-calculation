import { isFiniteNumber, roundTo } from '../../../src/shared/math';

describe('roundTo', () => {
  it('redondea al número de decimales indicado', () => {
    expect(roundTo(92.4649, 2)).toBe(92.46);
    expect(roundTo(92.465, 2)).toBe(92.47);
    expect(roundTo(1.23456789, 4)).toBe(1.2346);
  });

  it('corrige el error de representación en coma flotante', () => {
    // 0.1 + 0.2 === 0.30000000000000004 en IEEE-754.
    expect(roundTo(0.1 + 0.2, 2)).toBe(0.3);
    expect(roundTo(92.46000000000001, 4)).toBe(92.46);
  });

  it('conserva el signo al redondear negativos', () => {
    expect(roundTo(-1.005, 2)).toBe(-1.01);
    expect(roundTo(-0.0001, 2)).toBe(-0);
  });

  it('devuelve el valor sin tocar si no es finito', () => {
    expect(roundTo(Number.NaN, 2)).toBeNaN();
    expect(roundTo(Number.POSITIVE_INFINITY, 2)).toBe(Number.POSITIVE_INFINITY);
  });

  it('con 0 decimales devuelve el entero más cercano', () => {
    expect(roundTo(2.5, 0)).toBe(3);
    expect(roundTo(2.4, 0)).toBe(2);
  });
});

describe('isFiniteNumber', () => {
  it.each([
    [0, true],
    [-12.5, true],
    [Number.NaN, false],
    [Number.POSITIVE_INFINITY, false],
    [Number.NEGATIVE_INFINITY, false],
    ['10', false],
    [null, false],
    [undefined, false],
    [{}, false],
    [[], false],
    [true, false],
  ])('isFiniteNumber(%p) === %p', (value, expected) => {
    expect(isFiniteNumber(value)).toBe(expected);
  });
});
