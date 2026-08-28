import request from 'supertest';
import { createApp } from '../../src/app';
import { testConfig } from '../helpers/factories';

/**
 * El limitador se prueba con una app propia y un umbral bajo: forzar 120
 * peticiones sobre la app compartida haría la suite lenta y frágil.
 */
describe('Limitación de peticiones', () => {
  const app = createApp(
    testConfig({ RATE_LIMIT_MAX_REQUESTS: '3', RATE_LIMIT_WINDOW_MS: '60000' }),
  );

  it('permite las peticiones dentro del umbral e informa del cupo restante', async () => {
    const first = await request(app).get('/health').expect(200);
    expect(first.headers['x-ratelimit-remaining']).toBe('2');

    await request(app).get('/health').expect(200);
    const third = await request(app).get('/health').expect(200);
    expect(third.headers['x-ratelimit-remaining']).toBe('0');
  });

  it('devuelve 429 con Retry-After al superar el umbral', async () => {
    const response = await request(app).get('/health').expect(429);

    expect(response.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    expect(response.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(response.body.requestId).toBeDefined();
  });

  it('vuelve a permitir peticiones cuando la ventana expira', async () => {
    // Ventana de 1 ms: la cubeta caduca entre peticiones consecutivas.
    const shortWindow = createApp(
      testConfig({ RATE_LIMIT_MAX_REQUESTS: '1', RATE_LIMIT_WINDOW_MS: '1' }),
    );

    await request(shortWindow).get('/health').expect(200);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await request(shortWindow).get('/health').expect(200);
  });

  it('el límite no bloquea el resto de rutas de forma distinta', async () => {
    const isolated = createApp(testConfig({ RATE_LIMIT_MAX_REQUESTS: '1' }));

    await request(isolated).post('/api/v1/emissions/calculate').send({}).expect(400);
    await request(isolated).get('/health').expect(429);
  });
});
