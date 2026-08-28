import request from 'supertest';
import { createApp } from '../../src/app';
import { testConfig } from '../helpers/factories';

const app = createApp(testConfig());
const CALCULATE = '/api/v1/emissions/calculate';

describe('GET /health', () => {
  it('responde con el estado del servicio', async () => {
    const response = await request(app).get('/health').expect(200);

    expect(response.body).toMatchObject({ status: 'ok', service: 'carbon-tracker-service' });
    expect(typeof response.body.uptimeSeconds).toBe('number');
  });
});

describe('GET /api/v1/vehicles', () => {
  it('publica el catálogo con los factores de emisión usados (auditabilidad)', async () => {
    const response = await request(app).get('/api/v1/vehicles').expect(200);

    expect(response.body.meta.count).toBe(3);
    expect(response.body.data.vehicles.map((v: { vehicleType: string }) => v.vehicleType)).toEqual([
      'DIESEL',
      'ELECTRIC',
      'HYBRID',
    ]);
    expect(response.body.data.vehicles[0].energySources[0]).toMatchObject({
      carrier: 'DIESEL',
      unit: 'L',
      emissionFactorKgCo2ePerUnit: 2.68,
    });
  });
});

describe('POST /api/v1/emissions/calculate · camino feliz', () => {
  it('calcula la huella de un envío en diésel', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10 })
      .expect(200);

    expect(response.body.data).toMatchObject({
      vehicleType: 'DIESEL',
      distanceKm: 100,
      loadTons: 10,
      efficiencyFactor: 1,
      totalCo2eKg: 92.46,
    });
    expect(response.body.data.intensity.gCo2ePerTonneKm).toBeCloseTo(92.46, 2);
    expect(typeof response.body.meta.calculatedAt).toBe('string');
  });

  it('devuelve el desglose por vector energético de un híbrido', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'hybrid', distanceKm: 100, loadTons: 10 })
      .expect(200);

    expect(response.body.data.breakdown).toHaveLength(2);
    expect(response.body.data.totalCo2eKg).toBeCloseTo(63.059, 3);
  });

  it('acepta un factor de eficiencia opcional', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10, efficiencyFactor: 1.25 })
      .expect(200);

    expect(response.body.data.totalCo2eKg).toBeCloseTo(73.968, 3);
  });

  it('un retorno en vacío emite: la carga cero no es huella cero', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'DIESEL', distanceKm: 100, loadTons: 0 })
      .expect(200);

    // 0,28 L/km · 100 km · 2,68 kg/L = 75,04 kg
    expect(response.body.data.totalCo2eKg).toBeCloseTo(75.04, 2);
    expect(response.body.data.intensity.gCo2ePerKm).toBeCloseTo(750.4, 1);
    expect(response.body.data.intensity.gCo2ePerTonneKm).toBeNull();
  });

  it('admite distancia y carga cero sin errores', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'ELECTRIC', distanceKm: 0, loadTons: 0 })
      .expect(200);

    expect(response.body.data.totalCo2eKg).toBe(0);
    expect(response.body.data.intensity).toEqual({ gCo2ePerKm: null, gCo2ePerTonneKm: null });
  });
});

describe('POST /api/v1/emissions/calculate · errores del cliente', () => {
  it.each([
    ['falta el tipo de vehículo', { distanceKm: 100, loadTons: 10 }],
    ['falta la distancia', { vehicleType: 'DIESEL', loadTons: 10 }],
    ['falta la carga', { vehicleType: 'DIESEL', distanceKm: 100 }],
    ['distancia como cadena', { vehicleType: 'DIESEL', distanceKm: '100', loadTons: 10 }],
    ['distancia negativa', { vehicleType: 'DIESEL', distanceKm: -1, loadTons: 10 }],
    ['carga negativa', { vehicleType: 'DIESEL', distanceKm: 100, loadTons: -5 }],
    ['distancia desmesurada', { vehicleType: 'DIESEL', distanceKm: 99_999, loadTons: 1 }],
    ['eficiencia cero', { vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1, efficiencyFactor: 0 }],
    [
      'eficiencia negativa',
      { vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1, efficiencyFactor: -1 },
    ],
    [
      'eficiencia irreal',
      { vehicleType: 'DIESEL', distanceKm: 10, loadTons: 1, efficiencyFactor: 5 },
    ],
    ['tipo de vehículo vacío', { vehicleType: '', distanceKm: 10, loadTons: 1 }],
    ['cuerpo vacío', {}],
  ])('devuelve 400 cuando %s', async (_label, payload) => {
    const response = await request(app).post(CALCULATE).send(payload).expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.requestId).toBeDefined();
  });

  it('rechaza propiedades desconocidas en lugar de ignorarlas en silencio', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10, distancekm: 999 })
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rechaza NaN e Infinity, que JSON transporta como null o cadena', async () => {
    await request(app)
      .post(CALCULATE)
      .set('Content-Type', 'application/json')
      .send('{"vehicleType":"DIESEL","distanceKm":null,"loadTons":10}')
      .expect(400);
  });

  it('devuelve 422 y las alternativas válidas ante un vehículo no soportado', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'AVION', distanceKm: 100, loadTons: 10 })
      .expect(422);

    expect(response.body.error.code).toBe('UNSUPPORTED_VEHICLE_TYPE');
    expect(response.body.error.details.supportedVehicleTypes).toEqual([
      'DIESEL',
      'ELECTRIC',
      'HYBRID',
    ]);
  });

  it('devuelve 422 cuando la carga supera la capacidad del vehículo', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .send({ vehicleType: 'ELECTRIC', distanceKm: 100, loadTons: 30 })
      .expect(422);

    expect(response.body.error).toMatchObject({
      code: 'PAYLOAD_EXCEEDED',
      details: { maxPayloadTons: 20, loadTons: 30 },
    });
  });

  it('devuelve 400 —y no 500— ante un JSON malformado', async () => {
    const response = await request(app)
      .post(CALCULATE)
      .set('Content-Type', 'application/json')
      .send('{"vehicleType": "DIESEL",,}')
      .expect(400);

    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('devuelve 413 ante un cuerpo desmesurado en lugar de agotar la memoria', async () => {
    const huge = { vehicleType: 'DIESEL', distanceKm: 1, loadTons: 1, reference: 'x'.repeat(60_000) };
    const response = await request(app).post(CALCULATE).send(huge).expect(413);

    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('devuelve 404 con el contrato de error común ante una ruta inexistente', async () => {
    const response = await request(app).get('/api/v1/no-existe').expect(404);

    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
  });
});

describe('POST /api/v1/emissions/batch', () => {
  it('calcula una ruta completa y agrega el total', async () => {
    const response = await request(app)
      .post('/api/v1/emissions/batch')
      .send({
        shipments: [
          { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10, reference: 'EXP-1' },
          { vehicleType: 'ELECTRIC', distanceKm: 50, loadTons: 5 },
        ],
      })
      .expect(200);

    expect(response.body.data.summary).toMatchObject({ requested: 2, succeeded: 2, failed: 0 });
    expect(response.body.data.items[0].reference).toBe('EXP-1');
  });

  it('responde 200 con el detalle de los envíos fallidos (éxito parcial)', async () => {
    const response = await request(app)
      .post('/api/v1/emissions/batch')
      .send({
        shipments: [
          { vehicleType: 'DIESEL', distanceKm: 100, loadTons: 10 },
          { vehicleType: 'TREN', distanceKm: 100, loadTons: 10 },
        ],
      })
      .expect(200);

    expect(response.body.data.summary).toMatchObject({ succeeded: 1, failed: 1 });
    expect(response.body.data.items[1].error.code).toBe('UNSUPPORTED_VEHICLE_TYPE');
  });

  it('rechaza un lote vacío', async () => {
    await request(app).post('/api/v1/emissions/batch').send({ shipments: [] }).expect(400);
  });

  it('rechaza un lote por encima del máximo configurado', async () => {
    const shipments = Array.from({ length: 101 }, () => ({
      vehicleType: 'DIESEL',
      distanceKm: 1,
      loadTons: 1,
    }));

    const response = await request(app)
      .post('/api/v1/emissions/batch')
      .send({ shipments })
      .expect(400);

    expect(response.body.error.details.issues[0].message).toMatch(/no puede superar 100 envíos/);
  });
});

describe('POST /api/v1/emissions/compare', () => {
  it('compara la flota completa y señala la mejor opción', async () => {
    const response = await request(app)
      .post('/api/v1/emissions/compare')
      .send({ distanceKm: 100, loadTons: 10 })
      .expect(200);

    expect(response.body.data.bestOption).toBe('ELECTRIC');
    expect(response.body.data.options).toHaveLength(3);
  });

  it('marca como no disponibles los vehículos que no admiten la carga', async () => {
    const response = await request(app)
      .post('/api/v1/emissions/compare')
      .send({ distanceKm: 100, loadTons: 21 })
      .expect(200);

    const electric = response.body.data.options.find(
      (option: { vehicleType: string }) => option.vehicleType === 'ELECTRIC',
    );
    expect(electric.available).toBe(false);
  });

  it('propaga como 400 una entrada inválida', async () => {
    await request(app)
      .post('/api/v1/emissions/compare')
      .send({ distanceKm: -1, loadTons: 10 })
      .expect(400);
  });
});

describe('Cabeceras de seguridad y trazabilidad', () => {
  it('no revela la tecnología del servidor', async () => {
    const response = await request(app).get('/health');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('aplica las cabeceras de seguridad de Helmet', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
  });

  it('devuelve un identificador de correlación en cada respuesta', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it('respeta el X-Request-Id del cliente para trazas entre microservicios', async () => {
    const response = await request(app).get('/health').set('X-Request-Id', 'trace-abc-123');

    expect(response.headers['x-request-id']).toBe('trace-abc-123');
  });

  it('descarta un X-Request-Id con formato peligroso y genera uno propio', async () => {
    const response = await request(app)
      .get('/health')
      .set('X-Request-Id', '<script>alert(1)</script>');

    expect(response.headers['x-request-id']).not.toContain('script');
  });

  it('descarta un X-Request-Id desmesurado (contaminación de logs)', async () => {
    const response = await request(app).get('/health').set('X-Request-Id', 'a'.repeat(500));

    expect(response.headers['x-request-id']!.length).toBeLessThanOrEqual(36);
  });
});
