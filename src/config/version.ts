/**
 * Versión del servicio expuesta por `/health`.
 *
 * Se lee del entorno (lo inyecta el pipeline de CI con el tag de la release)
 * en lugar de importar `package.json`, que quedaría fuera de `rootDir` al compilar.
 */
export const SERVICE_VERSION = process.env.SERVICE_VERSION ?? '1.0.0';
