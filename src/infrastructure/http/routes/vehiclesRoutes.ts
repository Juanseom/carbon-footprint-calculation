import { Router } from 'express';
import type { VehiclesController } from '../controllers/VehiclesController';

/** Rutas del recurso `vehicles` (catálogo y factores de emisión). */
export function createVehiclesRouter(controller: VehiclesController): Router {
  const router = Router();
  router.get('/', controller.list);
  return router;
}
