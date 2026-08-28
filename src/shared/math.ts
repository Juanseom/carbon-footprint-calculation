/** Utilidades numéricas puras compartidas por todo el servicio. */

/**
 * Redondea a un número fijo de decimales corrigiendo el error de
 * representación de IEEE-754 (p. ej. 1.005 -> 1.01 y no 1.00).
 */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor;
}

/** `true` si el valor es un número real utilizable en un cálculo. */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
