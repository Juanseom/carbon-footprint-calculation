# Bitácora de prompts

**Proyecto:** Carbon Tracker Service — Microservicio de cálculo de huella de carbono (EcoLogistics)
**Rol del estudiante:** Desarrollador Senior · **Rol del LLM:** *Pair programmer*
**Modelo:** Claude Opus 5 (Claude Code) · **Fecha:** 27 de agosto de 2026

---

## Cómo leer este documento

Cada entrada recoge **(a)** el prompt tal y como se emitió, **(b)** la técnica de ingeniería de
prompts que aplica y por qué, **(c)** un resumen fiel de la respuesta clave del modelo y **(d)** el
artefacto del repositorio donde esa respuesta se materializó, para que cualquier afirmación de esta
bitácora sea verificable abriendo el código.

Los bloques «Respuesta clave» son **síntesis** de la salida del modelo, no transcripciones literales
completas: se conserva el razonamiento y las decisiones, y se omiten los volcados de código que ya
están en el repositorio.

**Principio de trabajo asumido durante todo el ejercicio:** el LLM propone, el desarrollador
**verifica y decide**. Toda cifra de este documento —emisiones, cobertura, número de pruebas— procede
de ejecutar el código, no de la afirmación del modelo.

---

# Fase 1 · Diseño y definición de prompts

## Prompt 1 — Contexto inicial (*Persona* + *Constraint prompting*)

> **Técnica:** asignación de rol, encuadre del dominio y fijación de restricciones **antes** de
> pedir nada. Un LLM sin rol produce el código medio de Internet: un `index.js` con la lógica
> dentro del `app.post()`. El rol y las restricciones desplazan la distribución de salida hacia el
> código que un revisor senior aceptaría.

```text
Actúa como un Desarrollador Backend Senior especializado en microservicios de
sostenibilidad, con experiencia en contabilidad de carbono (GHG Protocol, marco GLEC).

CONTEXTO DE NEGOCIO
La empresa de logística EcoLogistics necesita un microservicio "Carbon Tracker"
que calcule las emisiones de CO2e de sus envíos. Las variables son: tipo de
vehículo (Eléctrico, Diésel, Híbrido), peso de la carga en toneladas, distancia
en kilómetros y un factor de eficiencia del combustible/energía.
El resultado alimentará informes de sostenibilidad auditables por terceros.

STACK OBLIGATORIO
- Node.js 20+ con TypeScript en modo strict
- Express 5 como capa HTTP
- Zod para validación en el borde
- Jest + Supertest para pruebas

ESTÁNDARES DE CODIFICACIÓN INNEGOCIABLES
1. Arquitectura por capas: dominio / aplicación / infraestructura. Las
   dependencias apuntan siempre HACIA DENTRO. El dominio no importa Express.
2. Principios SOLID, con especial atención a Abierto/Cerrado: añadir un tipo de
   vehículo no puede obligar a modificar el código de cálculo existente.
3. Sin números mágicos: todo coeficiente lleva nombre, unidad y justificación.
4. Errores explícitos y tipados. Prohibido `any`, prohibido el `catch` silencioso.
5. Los comentarios explican POR QUÉ, nunca QUÉ hace la línea siguiente.
6. Cada función pública documenta sus unidades físicas (kg, km, L, kWh).

REGLA DE INTERACCIÓN
Si una especificación es ambigua, NO la rellenes con una suposición silenciosa:
enúnciala explícitamente y propón el valor por defecto que recomiendas.
```

**Respuesta clave (síntesis).** El modelo aceptó el encuadre y, antes de escribir nada, devolvió
**cinco ambigüedades** que el enunciado no resolvía:

1. ¿El «factor de eficiencia» **multiplica** o **divide** al consumo? Ambas lecturas son
   defendibles y dan resultados inversos.
2. ¿Qué ocurre con un vehículo **vacío** (carga = 0)? ¿Emite o no emite?
3. ¿El híbrido se modela como una mezcla continua o como **alternancia de modos**?
4. ¿El alcance es *tank-to-wheel* o *well-to-wheel*? Difieren en ~20 % en diésel.
5. ¿Los factores de emisión son constantes del código o **configuración**? El mix eléctrico varía
   de 0,02 kg/kWh (Noruega) a 0,65 kg/kWh (Polonia).

> **Valor de este prompt.** Las cinco preguntas se convirtieron en cinco decisiones documentadas en
> [MODELO-CALCULO.md](MODELO-CALCULO.md) y en el punto 5 quedó fijado que los factores viajan por
> variable de entorno ([`src/config/env.ts`](../src/config/env.ts)). Sin la «regla de interacción»
> final, el modelo habría elegido en silencio y el error habría aparecido en producción, no aquí.

---

## Prompt 2 — Lógica antes que código (*Chain-of-Thought*)

> **Técnica:** *Chain-of-Thought* con **prohibición explícita de código**. Es la instrucción más
> rentable del ejercicio: obliga a exponer el modelo físico para poder discutirlo cuando corregirlo
> todavía cuesta un párrafo y no una refactorización.

```text
NO ESCRIBAS CÓDIGO TODAVÍA. Si escribes una sola línea de TypeScript, has fallado
la tarea.

Razona paso a paso y en voz alta el MODELO DE CÁLCULO:

PASO 1. ¿De qué depende físicamente el consumo de un camión? Justifica por qué
        la carga no puede ser un simple multiplicador del total.
PASO 2. Escribe la fórmula para un vehículo de un solo vector energético.
        Indica las unidades de CADA término.
PASO 3. Extiende la fórmula al híbrido. Justifica el modelo elegido.
PASO 4. Enumera los casos degenerados que rompen la fórmula (divisiones por cero,
        valores no finitos) y di qué debe devolver el servicio en cada uno.
PASO 5. Propón valores de referencia para los coeficientes y CONTRÁSTALOS con
        magnitudes conocidas del sector. Si un valor no te consta, dilo.
PASO 6. Enuncia una propiedad cualitativa que el modelo deba cumplir SIEMPRE y
        que podamos convertir en prueba de regresión.

Sólo cuando yo apruebe el modelo pasaremos al código.
```

**Respuesta clave (síntesis).**

- **Paso 1.** Un modelo proporcional a la carga (`emisiones ∝ toneladas`) implica **cero emisiones
  en un retorno en vacío**, lo cual es falso y además destruye justo el caso que EcoLogistics
  quiere optimizar. El consumo es afín: `base + coeficiente × toneladas`.
- **Paso 3.** El híbrido enchufable **alterna modos**, no mezcla. Propuso modelarlo como reparto de
  distancia (35 % eléctrico / 65 % térmico). *Consecuencia arquitectónica inesperada y decisiva:* si
  un vehículo puro es «un solo vector con reparto 1», **una única fórmula cubre los tres tipos**.
- **Paso 4.** Distancia 0 → emisiones 0, pero las intensidades (g/km, g/t·km) deben ser `null`, no
  `0` ni `Infinity`; carga 0 → g/t·km indefinido; `NaN`/`Infinity` deben rechazarse en el borde
  porque `typeof NaN === 'number'` y se propagarían hasta la respuesta.
- **Paso 5.** Propuso los coeficientes y los contrastó: diésel 28 L/100 km en vacío → 44 L/100 km a
  plena carga; eléctrico 0,95–1,51 kWh/km. Advirtió explícitamente que son **valores de referencia
  del sector, no telemetría de EcoLogistics**.
- **Paso 6.** Propiedad invariante: **eléctrico < híbrido < diésel** para el mismo envío.

> **Impacto medible.** El Paso 3 evitó tres clases duplicadas (`DieselStrategy`, `ElectricStrategy`,
> `HybridStrategy`) y las sustituyó por
> [`EnergyMixEmissionStrategy`](../src/application/strategies/EnergyMixEmissionStrategy.ts), de 90
> líneas y válida para toda la flota presente y futura. El Paso 4 se convirtió en 8 pruebas de borde
> y el Paso 6 en la prueba *«ordena las tecnologías como cabe esperar»*.

---

## Prompt 3 — Fijar el contrato con ejemplos (*Few-shot*)

> **Técnica:** *few-shot* con pares entrada/salida, incluyendo **ejemplos negativos**. Describir un
> contrato en prosa deja margen; enseñarlo con cinco ejemplos lo cierra. Los casos de error son los
> que más información aportan: fijan códigos HTTP y forma del error antes de escribir el controlador.

```text
Antes de implementar, fija el CONTRATO de la API con estos ejemplos. Respeta
exactamente esta forma en todas las respuestas.

# Ejemplo 1 — envío normal
IN : { "vehicleType": "DIESEL", "distanceKm": 100, "loadTons": 10 }
OUT: 200 { "data": { "totalCo2eKg": 92.46,
                     "intensity": { "gCo2ePerKm": 924.6, "gCo2ePerTonneKm": 92.46 },
                     "breakdown": [ ... ] },
           "meta": { "calculatedAt": "...", "requestId": "..." } }

# Ejemplo 2 — retorno en vacío: emite, no es neutro
IN : { "vehicleType": "DIESEL", "distanceKm": 100, "loadTons": 0 }
OUT: 200 { "data": { "totalCo2eKg": 75.04,
                     "intensity": { "gCo2ePerKm": 750.4, "gCo2ePerTonneKm": null } } }

# Ejemplo 3 — vehículo no soportado: 422, NO 400, y ofrece alternativas
IN : { "vehicleType": "AVION", "distanceKm": 100, "loadTons": 10 }
OUT: 422 { "error": { "code": "UNSUPPORTED_VEHICLE_TYPE",
                      "message": "...",
                      "details": { "supportedVehicleTypes": ["DIESEL","ELECTRIC","HYBRID"] } },
           "requestId": "..." }

# Ejemplo 4 — dato mal tipado: 400
IN : { "vehicleType": "DIESEL", "distanceKm": "cien", "loadTons": 10 }
OUT: 400 { "error": { "code": "VALIDATION_ERROR", ... } }

# Ejemplo 5 — regla de negocio violada: 422, no 400
IN : { "vehicleType": "ELECTRIC", "distanceKm": 100, "loadTons": 30 }
OUT: 422 { "error": { "code": "PAYLOAD_EXCEEDED",
                      "details": { "maxPayloadTons": 20, "loadTons": 30 } } }

Deduce de estos ejemplos las reglas generales del contrato y enúncialas.
```

**Respuesta clave (síntesis).** El modelo indujo correctamente las tres reglas implícitas:

1. **400 vs 422.** 400 = el cuerpo es *sintácticamente* inválido; 422 = es válido pero **viola una
   regla de negocio**. La distinción importa: un cliente puede reintentar un 422 con otro vehículo,
   un 400 nunca.
2. **Todo error lleva `details` accionables.** Un 422 que no dice qué vehículos existen obliga al
   cliente a leer la documentación; uno que los enumera se resuelve solo.
3. **`null` ≠ `0`** en los indicadores de intensidad.

> **Materialización:** los cinco ejemplos son hoy pruebas de integración literales en
> [`tests/integration/api.test.ts`](../tests/integration/api.test.ts). El *few-shot* se convirtió en
> la suite de aceptación sin reescribir nada.

---

# Fase 2 · Implementación asistida

## Prompt 4 — Función principal de cálculo

```text
Modelo aprobado. Implementa AHORA el motor de cálculo, y sólo el motor: nada de
Express, nada de rutas.

Requisitos:
- Recibe un envío ya validado y el perfil del vehículo. Función pura y determinista.
- Devuelve el total, el desglose por vector energético y las intensidades.
- Ni un solo número mágico: cada coeficiente con nombre, unidad y comentario del PORQUÉ.
- Anota las unidades físicas en cada campo del tipo de retorno.
```

**Respuesta clave.** [`EnergyMixEmissionStrategy`](../src/application/strategies/EnergyMixEmissionStrategy.ts),
implementando la fórmula aprobada en la Fase 1.

### Iteración 4.1 — Refinamiento del manejo de errores (*Iterative Refinement*)

> **Técnica:** *refinamiento iterativo mediante ataque al propio código*. No se pide «mejora el
> manejo de errores» —instrucción demasiado vaga para producir nada concreto—; se pide **listar las
> entradas que rompen el código y demostrarlo**. La crítica dirigida rinde mucho más que la genérica.

```text
Ataca tu propia función. Enumera todas las entradas que la hacen devolver NaN,
Infinity o un resultado silenciosamente incorrecto. Para cada una: entrada
concreta, salida actual, salida correcta. Después corrígelas.
```

**Respuesta clave (síntesis).** El modelo encontró **cuatro defectos en su propio código**:

| # | Entrada | Salida entonces | Corrección |
|---|---|---|---|
| 1 | `efficiencyFactor: 0` | `Infinity` kg CO2e | Cero excluido del rango en la fábrica de envíos |
| 2 | `distanceKm: 0` | `sharePct: NaN` (0/0) | Guarda `total > 0` antes de dividir |
| 3 | `distanceKm: 0` | `gCo2ePerKm: Infinity` | `null` explícito («no procede») |
| 4 | `distanceKm: NaN` | `totalCo2eKg: NaN`, HTTP 200 | Exigir finitud: `typeof NaN === 'number'` no basta |

El defecto 4 es el más instructivo: `Number.isFinite` es imprescindible porque `NaN` **es** de tipo
`number` y una validación basada sólo en `typeof` lo deja pasar hasta la respuesta con un 200 OK.

### Iteración 4.2 — Dónde vive la validación

```text
Has puesto la validación en el esquema HTTP. Pregunta: si mañana este cálculo se
invoca desde un consumidor de RabbitMQ que no pasa por Express, ¿qué garantiza
las invariantes? Resuélvelo sin duplicar lógica de forma inconsistente.
```

**Respuesta clave (síntesis).** El modelo reconoció el hueco y propuso **defensa en profundidad con
responsabilidades distintas**, no duplicación:

- **Zod, en el borde HTTP** ([`schemas.ts`](../src/infrastructure/http/validation/schemas.ts)):
  forma y tipo del payload, con mensajes de error precisos por campo. Es un detalle del transporte.
- **`createShipment`, en el dominio** ([`ShipmentFactory.ts`](../src/domain/services/ShipmentFactory.ts)):
  las **invariantes de negocio**, se entre por HTTP, por cola o por CLI. Es el **único** camino para
  construir un `Shipment`, de modo que un envío existente es, por construcción, un envío válido.

> Además señaló que la carga máxima **no puede validarse en el esquema**: depende del vehículo
> (25 t en diésel, 20 t en eléctrico). Es una regla de negocio y pertenece al dominio.

---

## Prompt 5 — Modularización (*Chain-of-Thought* aplicado a la arquitectura)

```text
Propón la estructura de carpetas. Antes de listarla, justifica cada frontera
respondiendo a esta prueba: "¿qué tendría que cambiar si mañana sustituimos
Express por gRPC, o el catálogo en memoria por PostgreSQL?".
Si la respuesta toca el dominio, la frontera está mal puesta.
```

**Respuesta clave (síntesis).** El modelo aplicó la prueba y llegó a la estructura por capas
documentada en el [README](../README.md#arquitectura), con dos aportaciones propias:

- Los **puertos** (`VehicleProfileRepository`, `EmissionStrategy`) viven en el **dominio**, no en la
  infraestructura: es el dominio quien declara lo que necesita, y la infraestructura quien obedece.
  Es lo que invierte la dependencia.
- Un **composition root** único ([`container.ts`](../src/container.ts)) como el solo lugar del
  proyecto donde aparece la palabra `new` aplicada a una implementación concreta.

### Iteración 5.1 — El `switch` que no se escribió

```text
Tu primer borrador resolvía el tipo de vehículo con un switch de tres ramas.
Objeción: ¿qué archivos hay que tocar para añadir un camión de GNC? Enumera el
diff exacto. Si toca la función de cálculo, viola Abierto/Cerrado: reescríbelo.
```

**Respuesta clave (síntesis).** El modelo enumeró el diff del `switch` —tocaba la función de
cálculo, el `enum` y las pruebas del cálculo— y lo sustituyó por **estrategia dirigida por datos +
registro**:

- Añadir GNC = **añadir un objeto al catálogo**. Cero cambios en la lógica de cálculo.
- Un vehículo con física distinta (hidrógeno, con pérdidas no lineales de la pila) = **registrar su
  propia estrategia** en [`EmissionStrategyRegistry`](../src/application/strategies/EmissionStrategyRegistry.ts),
  sin tocar las existentes.

> Esto está **probado, no sólo afirmado**: la prueba *«permite añadir una tecnología nueva sin tocar
> el código existente (Abierto/Cerrado)»* registra un vehículo de hidrógeno ficticio y comprueba que
> las estrategias previas siguen intactas.

---

# Fase 3 · Calidad y pruebas

## Prompt 6 — Generación de la suite (*Persona* adversarial + *Chain-of-Thought*)

> **Técnica:** cambio de persona a **QA adversarial**. Pedir «genera pruebas unitarias» produce tres
> pruebas del camino feliz que no encuentran ningún fallo. Pedir «intenta romperlo» produce la tabla
> de casos degenerados que sí lo hacen.

```text
Cambia de rol: ahora eres un ingeniero de QA cuyo objetivo declarado es DEMOSTRAR
que este servicio calcula mal.

Antes de escribir pruebas, enumera en una tabla los casos que sospechas rotos,
ordenados por daño potencial para el negocio. Después escríbelas con Jest.

Cobertura obligatoria:
- Casos de borde: distancia 0, carga 0, carga negativa, carga exactamente igual al
  máximo, distancia máxima, factor de eficiencia 0 y negativo.
- Entradas no finitas: NaN, Infinity, "100" como cadena, null, {}, [], booleanos.
- Vehículos no soportados y mayúsculas/minúsculas/espacios.
- Propiedades físicas: linealidad en la distancia, monotonía en la carga,
  determinismo, y ausencia de mutación de los argumentos.
- Integración HTTP con Supertest: los 5 ejemplos del contrato, ruta inexistente,
  JSON malformado, cuerpo desmesurado y límite de peticiones.

Regla: cada prueba lleva un nombre que explique QUÉ REGLA DE NEGOCIO protege.
Prohibido "it('works')".
```

**Respuesta clave (síntesis).** El modelo priorizó por daño al negocio y situó arriba los fallos
**silenciosos**, no los ruidosos:

| Riesgo | Por qué encabeza la lista |
|---|---|
| `NaN` propagado con HTTP 200 | Contamina un informe de sostenibilidad **sin avisar a nadie** |
| Coeficientes intercambiados entre vehículos | El resultado sigue siendo plausible: nadie lo detecta a ojo |
| `sharePct` con 0/0 | Rompe el desglose justo en el caso del vehículo parado |
| Propiedad desconocida ignorada | `distancekm` mal escrito ⇒ se calcula con otra distancia y devuelve 200 |

Resultado ejecutado: **204 pruebas, 17 suites, 100 % de sentencias y 99,3 % de ramas**, por encima
del 90 % exigido.

```
Statements   : 100%  ( 367/367 )
Branches     : 99.3% ( 143/144 )
Functions    : 100%  ( 84/84 )
Lines        : 100%  ( 347/347 )
Test Suites: 17 passed, 17 total
Tests:       204 passed, 204 total
```

---

## Prompt 7 — Revisión de código en sesión limpia (*Persona* de auditor)

> **Técnica:** **sesión nueva sin memoria del contexto** y persona de auditor externo. Un LLM que
> acaba de escribir un código tiende a defenderlo; uno que lo ve por primera vez, y con el encargo
> de encontrar fallos, lo ataca. Es la diferencia entre autorrevisión y revisión.

```text
Eres un auditor de seguridad externo. Revisas este microservicio antes de su
salida a producción y NO conoces a quien lo escribió.

Busca, por este orden:
1. SEGURIDAD: denegación de servicio, fuga de información en errores, entradas no
   saneadas que acaben en logs o cabeceras, dependencias sin límite de recursos.
2. CORRECCIÓN: fallos silenciosos, errores de coma flotante, códigos HTTP mal elegidos.
3. RENDIMIENTO: fugas de memoria, trabajo innecesario por petición.

Para cada hallazgo: severidad, escenario de explotación CONCRETO y corrección
propuesta. Si algo está bien resuelto, dilo también: quiero saber qué no tocar.
```

**Respuesta clave — hallazgos y correcciones efectivamente aplicadas.**

| # | Sev. | Hallazgo | Corrección aplicada |
|---|---|---|---|
| 1 | **Alta** | Un cuerpo de 100 MB agotaba la memoria: `express.json()` sin límite | `limit: '32kb'` configurable ([`app.ts`](../src/app.ts)) |
| 2 | **Alta** | Cuerpo excesivo → **500**. El manejador sólo reconocía el `SyntaxError` del JSON ilegible; `entity.too.large` caía en el genérico y **acusaba al servidor de un fallo del cliente** | Mapeo por `type` de body-parser → **413**, **415** y **400** ([`errorHandler.ts`](../src/infrastructure/http/middlewares/errorHandler.ts)) |
| 3 | **Alta** | API pública sin límite de peticiones: un cliente satura el servicio | Limitador por IP con `Retry-After` y cabeceras de cupo |
| 4 | **Media** | `X-Request-Id` del cliente reflejado sin sanear: inyección de cabeceras y contaminación de logs | Lista blanca `^[A-Za-z0-9._-]{1,64}$`; si no encaja, se genera un UUID propio |
| 5 | **Media** | Riesgo de fuga: un `Error` inesperado podía llevar al cliente rutas o cadenas de conexión | Mensaje genérico al cliente; traza completa sólo en el log del servidor |
| 6 | **Media** | El limitador con `setInterval` **mantendría vivo el proceso** e impediría a Jest terminar | Poda **perezosa** de cubetas caducadas, sin temporizadores ([`rateLimiter.ts`](../src/infrastructure/http/middlewares/rateLimiter.ts)) |
| 7 | **Media** | Propiedades desconocidas ignoradas en silencio | `z.strictObject` en todos los esquemas |
| 8 | **Baja** | Redondeo IEEE-754: `roundTo(1.005, 2)` daba `1.00` | Corrección con `Number.EPSILON` y prueba específica |
| 9 | **Baja** | Un lote con un envío inválido devolvía 400 y **tiraba los 79 válidos** | Éxito parcial: cada elemento con su estado y el resumen sólo sobre los válidos |
| 10 | **Baja** | La comparativa silenciaba los errores de entrada y devolvía opciones vacías | Sólo se absorbe `PayloadExceededError`; el resto se propaga como 400 |

**Lo que el auditor marcó como correcto y no debía tocarse:** la ausencia de dependencias en el
dominio, el uso de `null` en lugar de `0` para las intensidades indefinidas, y la validación de la
configuración en el arranque (*fail fast*) frente a un factor de emisión corrupto.

### Refinamiento posterior a la revisión

```text
Hallazgo adicional propio: la validación de perfiles vive dentro del repositorio
en memoria, lo que la hace inalcanzable para las pruebas y la ata a un adaptador
concreto. ¿Es una regla de infraestructura o de dominio? Actúa en consecuencia.
```

**Respuesta y acción.** Es de **dominio**: «un vehículo reparte el 100 % de su distancia entre sus
fuentes y ningún coeficiente puede ser negativo» es una regla de negocio que debe cumplir *cualquier*
adaptador que cargue perfiles. Se extrajo a
[`VehicleProfileValidator.ts`](../src/domain/services/VehicleProfileValidator.ts). Efecto medible:
esa unidad pasó de **inalcanzable** a **100 % de cobertura en sentencias y ramas**, con 9 pruebas
que incluyen la tolerancia al error de coma flotante al sumar los repartos.

---

# Resumen de técnicas y su efecto medible

| Técnica | Dónde | Efecto verificable |
|---|---|---|
| **Persona** (dev senior en sostenibilidad) | Prompt 1 | Terminología y KPI correctos del sector (`gCo2ePerTonneKm`, GLEC) desde la primera iteración |
| **Constraint prompting** | Prompt 1 | Cero `any` en el proyecto; `tsc --noEmit` limpio en modo `strict` |
| **Regla de ambigüedad explícita** | Prompt 1 | 5 supuestos ocultos convertidos en decisiones documentadas |
| **Chain-of-Thought** | Prompts 2 y 5 | El reparto de distancia colapsó 3 clases en 1 estrategia de 90 líneas |
| **Few-shot con ejemplos negativos** | Prompt 3 | Contrato 400/422 fijado antes del primer controlador; 5 pruebas de aceptación literales |
| **Refinamiento iterativo por ataque** | Iteraciones 4.1, 4.2, 5.1 | 4 defectos numéricos y 1 hueco arquitectónico corregidos antes de las pruebas |
| **Persona adversarial de QA** | Prompt 6 | 204 pruebas priorizadas por daño al negocio; 99,3 % de ramas |
| **Revisión en sesión limpia** | Prompt 7 | 10 hallazgos, todos corregidos; 3 de severidad alta |

---

# Prompts que no funcionaron

Registrar los fallos importa tanto como registrar los aciertos.

| Prompt fallido | Qué produjo | Por qué falló | Cómo se corrigió |
|---|---|---|---|
| «Crea un microservicio de huella de carbono en Node» | Un `index.js` con la lógica dentro del `app.post`, factores de emisión inventados sin fuente y sin pruebas | Sin rol, sin restricciones y sin fase de diseño: el modelo devuelve la media de los tutoriales de Internet | Se sustituyó por los Prompts 1 + 2 (persona, restricciones y razonamiento previo) |
| «Mejora el manejo de errores» | Envolvió todo en `try/catch` y devolvió 500 para cualquier fallo, empeorando los códigos HTTP | Instrucción vaga: «mejor» no está definido, así que el modelo optimiza lo que le parece | Se sustituyó por «enumera las entradas que rompen tu función, con entrada, salida actual y salida correcta» (Iteración 4.1) |
| «Genera pruebas unitarias» | 3 pruebas del camino feliz, 100 % verdes, 0 defectos encontrados | El modelo prueba lo que el código hace, no lo que **debería** hacer | Persona adversarial de QA + lista obligatoria de casos de borde (Prompt 6) |
| «¿Está bien este código?» | «Sí, el código está bien estructurado y sigue buenas prácticas» | Pregunta cerrada y complaciente: invita a confirmar, no a auditar | Sesión limpia + auditor externo + exigencia de escenario de explotación concreto (Prompt 7) |

**Patrón común de los cuatro fallos:** el prompt vago delega la decisión en el modelo, y el modelo
la resuelve con lo estadísticamente más frecuente. El prompt eficaz **acota el espacio de respuestas
válidas** y exige justificación verificable.
