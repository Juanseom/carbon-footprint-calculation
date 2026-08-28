import { Router } from 'express';
import type { EmissionsController } from '../controllers/EmissionsController';
import { validateBody } from '../middlewares/validateBody';
import {
  buildBatchSchema,
  calculateEmissionsSchema,
  compareVehiclesSchema,
} from '../validation/schemas';

/** Rutas del recurso `emissions`. */
export function createEmissionsRouter(
  controller: EmissionsController,
  maxBatchSize: number,
): Router {
  const router = Router();

  router.post('/calculate', validateBody(calculateEmissionsSchema), controller.calculate);
  router.post('/batch', validateBody(buildBatchSchema(maxBatchSize)), controller.batch);
  router.post('/compare', validateBody(compareVehiclesSchema), controller.compare);

  return router;
}
