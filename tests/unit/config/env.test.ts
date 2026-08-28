import { loadConfig } from '../../../src/config/env';

describe('loadConfig', () => {
  it('aplica valores por defecto seguros cuando no hay entorno', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);

    expect(config).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      DIESEL_EMISSION_FACTOR_KG_PER_L: 2.68,
      GRID_EMISSION_FACTOR_KG_PER_KWH: 0.19,
      MAX_BATCH_SIZE: 100,
    });
  });

  it('convierte las cadenas del entorno al tipo correcto', () => {
    const config = loadConfig({ PORT: '8080', MAX_BATCH_SIZE: '25' } as NodeJS.ProcessEnv);

    expect(config.PORT).toBe(8080);
    expect(config.MAX_BATCH_SIZE).toBe(25);
  });

  it('permite ajustar los factores de emisión al mix eléctrico del país', () => {
    const config = loadConfig({ GRID_EMISSION_FACTOR_KG_PER_KWH: '0.035' } as NodeJS.ProcessEnv);

    expect(config.GRID_EMISSION_FACTOR_KG_PER_KWH).toBe(0.035);
  });

  it('admite un mix 100 % renovable (factor cero)', () => {
    expect(
      loadConfig({ GRID_EMISSION_FACTOR_KG_PER_KWH: '0' } as NodeJS.ProcessEnv)
        .GRID_EMISSION_FACTOR_KG_PER_KWH,
    ).toBe(0);
  });

  it('devuelve un objeto congelado: la configuración no se toca en caliente', () => {
    expect(Object.isFrozen(loadConfig({} as NodeJS.ProcessEnv))).toBe(true);
  });

  it.each([
    ['puerto fuera de rango', { PORT: '70000' }],
    ['puerto no numérico', { PORT: 'ocho mil' }],
    ['entorno desconocido', { NODE_ENV: 'staging' }],
    ['factor diésel negativo', { DIESEL_EMISSION_FACTOR_KG_PER_L: '-2' }],
    ['factor de red negativo', { GRID_EMISSION_FACTOR_KG_PER_KWH: '-0.1' }],
    ['factor diésel absurdo', { DIESEL_EMISSION_FACTOR_KG_PER_L: '999' }],
    ['lote máximo cero', { MAX_BATCH_SIZE: '0' }],
    ['ventana de límite negativa', { RATE_LIMIT_WINDOW_MS: '-1' }],
  ])('falla en el arranque ante %s', (_label, env) => {
    expect(() => loadConfig(env as NodeJS.ProcessEnv)).toThrow(/Configuración de entorno inválida/);
  });

  it('lee process.env cuando no se le pasa una fuente explícita', () => {
    expect(loadConfig().NODE_ENV).toBe('test');
  });

  it('señala la raíz cuando lo inválido es la fuente entera, no un campo', () => {
    expect(() => loadConfig('no soy un entorno' as unknown as NodeJS.ProcessEnv)).toThrow(
      /\(raíz\)/,
    );
  });

  it('el mensaje de error señala la variable culpable', () => {
    expect(() => loadConfig({ PORT: '-1' } as NodeJS.ProcessEnv)).toThrow(/PORT/);
  });
});
