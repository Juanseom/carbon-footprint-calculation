# Carbon Tracker Service

Microservicio de cálculo de huella de carbono para la flota logística de **EcoLogistics**.
Desarrollado con **programación asistida por IA generativa** (Claude Opus como *pair programmer*),
aplicando ingeniería de prompts estructurada: *persona*, *chain-of-thought*, *few-shot* y
*refinamiento iterativo*.

| | |
|---|---|
| **Stack** | Node.js 20+ · TypeScript 5.9 (modo `strict`) · Express 5 · Zod 4 · Jest 30 |
| **Arquitectura** | Hexagonal / por capas (dominio → aplicación → infraestructura) |
| **Pruebas** | 204 pruebas · 100 % sentencias · 99,3 % ramas |

## Entregables del ejercicio

| Entregable | Ubicación |
|---|---|
| Bitácora de prompts | [docs/BITACORA-PROMPTS.md](docs/BITACORA-PROMPTS.md) |
| Reflexión crítica | [docs/REFLEXION-CRITICA.md](docs/REFLEXION-CRITICA.md) |
| Modelo de cálculo | [docs/MODELO-CALCULO.md](docs/MODELO-CALCULO.md) |
| Código fuente | [src/](src/) |
| Suite de pruebas | [tests/](tests/) |

## Puesta en marcha

```bash
npm install
cp .env.example .env      # ajuste los factores de emisión a su país
npm test                  # 204 pruebas
npm run test:coverage     # informe de cobertura
npm run build && npm start
```

## API

Prefijo: `/api/v1`. Todas las respuestas correctas usan el sobre `{ data, meta }` y todos los
errores el sobre `{ error: { code, message, details }, requestId }`.

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Sonda de vida (versión, *uptime*) |
| `GET` | `/api/v1/vehicles` | Catálogo de la flota y factores de emisión en uso |
| `POST` | `/api/v1/emissions/calculate` | Huella de un envío |
| `POST` | `/api/v1/emissions/batch` | Huella de una ruta completa (hasta 100 envíos) |
| `POST` | `/api/v1/emissions/compare` | Compara la flota para un mismo envío |

### Ejemplo

```bash
curl -X POST http://localhost:3000/api/v1/emissions/calculate \
  -H 'Content-Type: application/json' \
  -d '{"vehicleType":"HYBRID","distanceKm":100,"loadTons":10,"efficiencyFactor":1}'
```

```jsonc
{
  "data": {
    "vehicleType": "HYBRID",
    "vehicleLabel": "Camión híbrido enchufable diésel-eléctrico",
    "distanceKm": 100,
    "loadTons": 10,
    "efficiencyFactor": 1,
    "totalCo2eKg": 63.059,
    "intensity": { "gCo2ePerKm": 630.59, "gCo2ePerTonneKm": 63.06 },
    "breakdown": [
      { "carrier": "ELECTRICITY", "unit": "kWh", "distanceKm": 35, "consumptionPerKm": 1.1,
        "energyConsumed": 38.5, "co2eKg": 7.315, "sharePct": 11.6 },
      { "carrier": "DIESEL", "unit": "L", "distanceKm": 65, "consumptionPerKm": 0.32,
        "energyConsumed": 20.8, "co2eKg": 55.744, "sharePct": 88.4 }
    ]
  },
  "meta": { "calculatedAt": "2026-08-27T10:00:00.000Z", "requestId": "…" }
}
```

### Códigos de error

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Campo ausente, tipo incorrecto, fuera de rango, propiedad desconocida, JSON ilegible |
| 404 | `ROUTE_NOT_FOUND` | Ruta inexistente |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo por encima de `JSON_BODY_LIMIT` |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Codificación del cuerpo no soportada |
| 422 | `UNSUPPORTED_VEHICLE_TYPE` | Tipo de vehículo fuera del catálogo |
| 422 | `PAYLOAD_EXCEEDED` | Carga por encima de la capacidad del vehículo |
| 429 | `RATE_LIMIT_EXCEEDED` | Umbral de peticiones superado |
| 500 | `INTERNAL_ERROR` | Fallo inesperado (nunca expone traza ni mensaje interno) |

## Arquitectura

```
src/
├── domain/                     ← Reglas de negocio. Cero dependencias externas.
│   ├── models/                 Shipment, VehicleProfile, EmissionResult, VehicleType
│   ├── errors/                 Jerarquía DomainError (code + httpStatus estables)
│   ├── ports/                  Interfaces: VehicleProfileRepository, EmissionStrategy
│   └── services/               ShipmentFactory (invariantes), VehicleProfileValidator
├── application/                ← Orquestación de casos de uso.
│   ├── dto/                    Comandos y resultados agnósticos del transporte
│   ├── strategies/             EnergyMixEmissionStrategy + registro (Strategy/Factory)
│   └── use-cases/              Calculate, Batch, Compare
├── infrastructure/             ← Detalles reemplazables.
│   ├── repositories/           Catálogo en memoria (adaptador del puerto)
│   └── http/                   Controladores, rutas, middlewares, esquemas Zod
├── config/                     Carga y validación del entorno (fail fast)
├── shared/                     Utilidades puras (redondeo, logger)
├── container.ts                Composition root: único lugar con `new`
└── app.ts / main.ts            Fábrica de la app / arranque del proceso
```

**La dependencia apunta siempre hacia dentro.** El dominio no importa Express, Zod ni el
repositorio: sólo sus propios puertos. Sustituir el catálogo en memoria por PostgreSQL, o HTTP
por una cola de mensajes, no toca ni una línea de `domain/`.

### Principios SOLID aplicados

| Principio | Dónde |
|---|---|
| **S** — Responsabilidad única | El controlador traduce HTTP, el caso de uso orquesta, la estrategia calcula, la fábrica valida. Ninguno hace dos cosas. |
| **O** — Abierto/Cerrado | Añadir un vehículo (GNC, hidrógeno) es añadir **datos** al catálogo; si su física difiere, se registra una estrategia nueva sin tocar las existentes. |
| **L** — Sustitución de Liskov | Toda `EmissionStrategy` cumple el mismo contrato (pura, determinista); el registro las intercambia sin condicionales. |
| **I** — Segregación de interfaces | `VehicleProfileRepository` y `EmissionStrategy` son puertos mínimos, sin métodos que sus clientes no usen. |
| **D** — Inversión de dependencias | Los casos de uso reciben abstracciones; las implementaciones concretas sólo se instancian en `container.ts`. |

## Seguridad

- Cabeceras endurecidas con **Helmet**; `x-powered-by` deshabilitado.
- **Límite de tamaño del cuerpo** (`32kb`) y **límite de peticiones** por IP con `Retry-After`.
- Validación **estricta** con Zod: las propiedades desconocidas se rechazan (evita que un
  `distancekm` mal escrito produzca un cálculo silenciosamente erróneo).
- Los errores inesperados **nunca** filtran mensaje ni traza al cliente; se registran completos
  en el servidor con el `requestId` de correlación.
- El `X-Request-Id` entrante se **sanea** antes de reflejarse (inyección de cabeceras y
  contaminación de logs).
- Configuración validada en el arranque: el servicio **no arranca** con un factor de emisión corrupto.

## Limitaciones conocidas

- Los coeficientes de consumo son valores de referencia del sector, no telemetría de la flota
  real. Para *reporting* regulatorio (GLEC, ISO 14083) deben sustituirse por datos propios.
- El modelo es *tank-to-wheel*: no incluye emisiones de la producción del combustible ni de la
  fabricación de las baterías.
- El limitador de peticiones es por proceso; con varias réplicas hace falta uno distribuido (Redis).
- El catálogo en memoria no persiste cambios: es un adaptador de arranque, sustituible por el puerto.
