import { logger } from '../../../src/shared/logger';

describe('logger', () => {
  const originalEnv = process.env.NODE_ENV;
  let stdout: jest.SpyInstance;
  let stderr: jest.SpyInstance;

  beforeEach(() => {
    stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    stdout.mockRestore();
    stderr.mockRestore();
  });

  it('no escribe nada bajo NODE_ENV=test para no ensuciar la suite', () => {
    process.env.NODE_ENV = 'test';
    logger.info('silencio');
    logger.error('silencio');
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).not.toHaveBeenCalled();
  });

  it('emite JSON por línea con nivel, mensaje, marca de tiempo y metadatos', () => {
    process.env.NODE_ENV = 'production';
    logger.info('servicio arrancado', { port: 3000 });

    const line = stdout.mock.calls[0]?.[0] as string;
    expect(line.endsWith('\n')).toBe(true);
    expect(JSON.parse(line)).toMatchObject({
      level: 'info',
      message: 'servicio arrancado',
      port: 3000,
    });
    expect(typeof JSON.parse(line).timestamp).toBe('string');
  });

  it('envía los avisos a stdout y los errores a stderr', () => {
    process.env.NODE_ENV = 'production';
    logger.warn('aviso');
    logger.error('fallo');

    expect(JSON.parse(stdout.mock.calls[0]?.[0] as string).level).toBe('warn');
    expect(JSON.parse(stderr.mock.calls[0]?.[0] as string).level).toBe('error');
  });
});
