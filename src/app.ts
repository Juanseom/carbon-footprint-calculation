import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env';
import { SERVICE_VERSION } from './config/version';
import { buildContainer, type Container } from './container';
import { EmissionsController } from './infrastructure/http/controllers/EmissionsController';
import { HealthController } from './infrastructure/http/controllers/HealthController';
import { VehiclesController } from './infrastructure/http/controllers/VehiclesController';
import { errorHandler } from './infrastructure/http/middlewares/errorHandler';
import { notFoundHandler } from './infrastructure/http/middlewares/notFoundHandler';
import { createRateLimiter } from './infrastructure/http/middlewares/rateLimiter';
import { requestContext } from './infrastructure/http/middlewares/requestContext';
import { createEmissionsRouter } from './infrastructure/http/routes/emissionsRoutes';
import { createVehiclesRouter } from './infrastructure/http/routes/vehiclesRoutes';

export const API_PREFIX = '/api/v1';

/**
 * Construye la aplicación Express sin arrancarla.
 *
 * Separar construcción de escucha (`main.ts`) permite montar la app en las
 * pruebas de integración con Supertest sin ocupar un puerto real.
 *
 * El contenedor es un parámetro opcional para poder inyectar dobles en pruebas.
 */
export function createApp(config: AppConfig, container: Container = buildContainer(config)): Express {
  const app = express();

  // --- Seguridad y saneamiento de la entrada -------------------------------
  app.disable('x-powered-by');
  app.use(helmet());
  // Límite de tamaño del cuerpo: sin él, un JSON de 100 MB agota la memoria.
  app.use(express.json({ limit: config.JSON_BODY_LIMIT }));
  app.use(requestContext);
  app.use(
    createRateLimiter({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      maxRequests: config.RATE_LIMIT_MAX_REQUESTS,
    }),
  );

  // --- Rutas ---------------------------------------------------------------
  const health = new HealthController(SERVICE_VERSION);
  const emissions = new EmissionsController(
    container.calculateEmissions,
    container.calculateBatch,
    container.compareVehicles,
  );
  const vehicles = new VehiclesController(container.vehicleRepository);

  app.get('/health', health.check);
  app.use(`${API_PREFIX}/emissions`, createEmissionsRouter(emissions, config.MAX_BATCH_SIZE));
  app.use(`${API_PREFIX}/vehicles`, createVehiclesRouter(vehicles));

  // --- Cierre de la cadena -------------------------------------------------
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
