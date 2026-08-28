# Modelo de cálculo de emisiones

Este documento fija la lógica del cálculo **antes** que el código, tal y como exigió el prompt de
*Chain-of-Thought* de la Fase 1 (véase [BITACORA-PROMPTS.md](BITACORA-PROMPTS.md), Prompt 2).

## 1. Formulación

Para cada fuente de energía *s* del vehículo (una en diésel y eléctrico, dos en híbrido):

```
distancia_s   = distancia_total × reparto_s                          [km]
consumo_s     = (base_s + coef_carga_s × toneladas) / eficiencia     [unidad/km]
energía_s     = consumo_s × distancia_s                              [unidad]
emisiones_s   = energía_s × factor_emisión_s                         [kg CO2e]

TOTAL         = Σ emisiones_s
```

donde `unidad` es **L** para el diésel y **kWh** para la electricidad.

### Por qué el consumo es una recta respecto a la carga

Un vehículo vacío ya consume: hay masa en vacío, rodadura y resistencia aerodinámica. Cada tonelada
añadida aporta un consumo marginal aproximadamente constante dentro del rango operativo del
vehículo. De ahí `base + coeficiente × toneladas`, la aproximación estándar en logística. Un modelo
puramente proporcional a la carga (`consumo ∝ toneladas`) daría el absurdo de **cero emisiones en un
retorno en vacío**, que es precisamente uno de los trayectos que EcoLogistics necesita medir.

### Por qué el factor de eficiencia divide

`efficiencyFactor = 1` es el consumo nominal del perfil. `1,2` significa «un 20 % más eficiente»
(conducción eficiente, mantenimiento al día, orografía favorable) y por tanto **divide** el consumo.
Su rango admitido es `(0, 2]`: el cero está excluido porque produciría una división por cero, y el
techo evita afirmaciones físicamente imposibles.

### Por qué el híbrido se modela como reparto de distancia

Un híbrido enchufable no mezcla vectores energéticos de forma continua: alterna modos. Se modela
como el **35 % de la distancia en modo eléctrico** (típicamente el tramo urbano) y el 65 % restante
en modo térmico. Esto permite tratar los tres vehículos con una única fórmula: un vehículo puro es
el caso particular de una sola fuente con reparto 1. El resultado es que **añadir un vehículo nuevo
al catálogo es añadir datos, no código**.

## 2. Parámetros del catálogo

| Vehículo | Carga útil | Fuente | Reparto | Base | Coef. carga | Factor de emisión |
|---|---|---|---|---|---|---|
| `DIESEL` | 25 t | Diésel | 100 % | 0,28 L/km | 0,0065 L/(km·t) | 2,68 kg/L |
| `ELECTRIC` | 20 t | Electricidad | 100 % | 0,95 kWh/km | 0,028 kWh/(km·t) | 0,19 kg/kWh |
| `HYBRID` | 22 t | Electricidad | 35 % | 0,85 kWh/km | 0,025 kWh/(km·t) | 0,19 kg/kWh |
| | | Diésel | 65 % | 0,26 L/km | 0,006 L/(km·t) | 2,68 kg/L |

**Contraste de magnitudes.** El diésel arroja 28 L/100 km en vacío y 44 L/100 km a plena carga, y el
eléctrico 0,95–1,51 kWh/km: ambos rangos coinciden con la literatura de camiones rígidos de reparto
regional. Los factores de emisión son configurables por entorno porque **no son constantes
universales**: el mix eléctrico va de ~0,02 kg/kWh en Noruega a ~0,65 kg/kWh en Polonia, y el
resultado del servicio cambia por completo según el país de operación.

## 3. Verificación con un caso de referencia

Envío de **10 t a 100 km** con eficiencia nominal:

| Vehículo | Cálculo | Total |
|---|---|---|
| `DIESEL` | (0,28 + 0,065) × 100 × 2,68 | **92,46 kg** |
| `ELECTRIC` | (0,95 + 0,28) × 100 × 0,19 | **23,37 kg** |
| `HYBRID` | 35 × 1,10 × 0,19 + 65 × 0,32 × 2,68 | **63,059 kg** |

El orden **eléctrico < híbrido < diésel** es la propiedad cualitativa que el modelo debe respetar
siempre; está fijada como prueba y protege frente a una regresión en los coeficientes.

## 4. Indicadores derivados

- `gCo2ePerKm` = emisiones × 1000 / distancia
- `gCo2ePerTonneKm` = emisiones × 1000 / (distancia × toneladas) — el KPI estándar del marco **GLEC**

Ambos devuelven **`null`, nunca `0` ni `Infinity`**, cuando su denominador es cero. En un informe de
sostenibilidad, «no procede» y «cero emisiones por tonelada-kilómetro» son afirmaciones distintas, y
confundirlas es exactamente el tipo de error que un auditor rechaza.

## 5. Alcance y limitaciones

El modelo es **tank-to-wheel** (emisiones del uso del vehículo). No cubre:

- el ciclo *well-to-tank* (extracción, refinado y distribución del combustible: ~+20 % en diésel);
- la huella embebida de la fabricación del vehículo y de las baterías;
- factores operativos reales como congestión, orografía, temperatura o antigüedad del vehículo,
  que aquí quedan agregados en el único `efficiencyFactor`.

Para uso en *reporting* regulatorio (ISO 14083, GLEC) los coeficientes deben sustituirse por
telemetría de la flota real; la arquitectura ya lo permite sin tocar el dominio, cambiando el
adaptador del puerto `VehicleProfileRepository`.
