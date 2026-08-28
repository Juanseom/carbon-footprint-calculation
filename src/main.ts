import type { Server } from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { SERVICE_VERSION } from './config/version';
import { logger } from './shared/logger';

/**
 * Punto de entrada del proceso.
 *
 * Responsabilidades exclusivas: cargar configuración, abrir el puerto y cerrar
 * ordenadamente. Toda la lógica vive en módulos testeables sin red.
 */
function bootstrap(): void {
  const config = loadConfig();
  const app = createApp(config);

  const server: Server = app.listen(config.PORT, () => {
    logger.info('Carbon Tracker Service escuchando', {
      port: config.PORT,
      env: config.NODE_ENV,
      version: SERVICE_VERSION,
    });
  });

  // Cierre ordenado: deja de aceptar conexiones y espera a las peticiones en
  // vuelo antes de salir, evitando respuestas cortadas en un redespliegue.
  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info('Señal de parada recibida, cerrando el servicio', { signal });
    server.close((error) => {
      if (error) {
        logger.error('Fallo al cerrar el servidor', { error: error.message });
        process.exit(1);
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap();
