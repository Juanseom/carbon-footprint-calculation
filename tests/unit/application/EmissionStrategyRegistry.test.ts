import { EmissionStrategyRegistry } from '../../../src/application/strategies/EmissionStrategyRegistry';
import { spyStrategy } from '../../helpers/factories';

describe('EmissionStrategyRegistry', () => {
  it('devuelve la estrategia por defecto para un tipo sin registrar', () => {
    const fallback = spyStrategy('default');
    const registry = new EmissionStrategyRegistry(fallback);

    expect(registry.resolve('DIESEL')).toBe(fallback);
  });

  it('devuelve la estrategia específica cuando existe', () => {
    const fallback = spyStrategy('default');
    const hydrogen = spyStrategy('hydrogen');
    const registry = new EmissionStrategyRegistry(fallback).register('HYDROGEN', hydrogen);

    expect(registry.resolve('HYDROGEN')).toBe(hydrogen);
    expect(registry.resolve('DIESEL')).toBe(fallback);
  });

  it('resuelve sin distinguir mayúsculas ni espacios sobrantes', () => {
    const hydrogen = spyStrategy('hydrogen');
    const registry = new EmissionStrategyRegistry(spyStrategy()).register('hydrogen', hydrogen);

    expect(registry.resolve('  HyDrOgEn ')).toBe(hydrogen);
  });

  it('permite encadenar registros (interfaz fluida)', () => {
    const registry = new EmissionStrategyRegistry(spyStrategy());
    expect(registry.register('A', spyStrategy())).toBe(registry);
  });

  it('la última estrategia registrada para un tipo sustituye a la anterior', () => {
    const first = spyStrategy('v1');
    const second = spyStrategy('v2');
    const registry = new EmissionStrategyRegistry(spyStrategy())
      .register('DIESEL', first)
      .register('DIESEL', second);

    expect(registry.resolve('DIESEL')).toBe(second);
  });

  it('permite añadir una tecnología nueva sin tocar el código existente (Abierto/Cerrado)', () => {
    const fallback = spyStrategy('energy-mix');
    const registry = new EmissionStrategyRegistry(fallback);

    // Un vehículo de hidrógeno con física propia entra registrando su estrategia.
    const hydrogen = spyStrategy('fuel-cell');
    registry.register('HYDROGEN', hydrogen);

    expect(registry.resolve('HYDROGEN').name).toBe('fuel-cell');
    // Y las estrategias previas siguen intactas.
    expect(registry.resolve('ELECTRIC').name).toBe('energy-mix');
  });
});
