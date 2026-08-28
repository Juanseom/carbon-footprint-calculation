import { z } from 'zod';

/**
 * Configuración del servicio a partir de variables de entorno.
 *
 * Los factores de emisión NO son constantes universales: cambian con el año de
 * publicación (DEFRA/IPCC) y con el mix eléctrico del país donde opera la flota.
 * Por eso se exponen como configuración y no como literales en el código.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),

  /** kg CO2e por litro de diésel quemado (DEFRA 2024, combustión directa). */
  DIESEL_EMISSION_FACTOR_KG_PER_L: z.coerce.number().positive().max(10).default(2.68),
  /** kg CO2e por kWh del mix eléctrico de la red (media UE ~0.19). */
  GRID_EMISSION_FACTOR_KG_PER_KWH: z.coerce.number().nonnegative().max(2).default(0.19),

  /** Límite de peticiones por ventana y por IP. */
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  /** Tamaño máximo del cuerpo JSON aceptado. */
  JSON_BODY_LIMIT: z.string().default('32kb'),
  /** Número máximo de envíos admitidos en una petición por lotes. */
  MAX_BATCH_SIZE: z.coerce.number().int().positive().max(1000).default(100),
});

export type AppConfig = Readonly<z.infer<typeof envSchema>>;

/**
 * Carga y valida la configuración. Falla rápido y de forma ruidosa en el
 * arranque si una variable es inválida: es preferible no arrancar a emitir
 * informes de sostenibilidad calculados con un factor de emisión corrupto.
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(raíz)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuración de entorno inválida:\n${detail}`);
  }

  return Object.freeze(parsed.data);
}
