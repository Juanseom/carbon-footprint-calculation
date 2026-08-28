# Reflexión crítica

## Ventajas observadas

La ventaja no fue la velocidad de tecleo, sino **el momento en que aparecieron las preguntas
difíciles**. El prompt de *Chain-of-Thought* obligó al modelo a exponer el modelo físico antes de
escribir una línea, y ahí salió a la luz que un cálculo proporcional a la carga daría **cero
emisiones en un retorno en vacío** —justo el trayecto que EcoLogistics quiere optimizar—. Corregir
eso en la fase de diseño costó un párrafo; descubierto en producción, habría invalidado meses de
informes de sostenibilidad. Algo parecido ocurrió con la modularización: al preguntar *«¿qué archivos
hay que tocar para añadir un camión de GNC?»*, el `switch` de tres ramas se reveló como una violación
de Abierto/Cerrado y se convirtió en una estrategia dirigida por datos que cubre toda la flota
presente y futura con 90 líneas. La otra ventaja clara fue **la exhaustividad en lo tedioso**: la
persona adversarial de QA generó una matriz de casos degenerados —`NaN`, `Infinity`, `"100"` como
cadena, carga exactamente igual al máximo, división 0/0 en los porcentajes— con una constancia que
un humano no sostiene a las seis de la tarde. Cuatro de esos casos rompían el código en ese momento.

## Riesgos comprobados

El riesgo dominante no es que el LLM escriba código roto: es que escriba **código plausible y
equivocado**. En la primera iteración el modelo propuso factores de emisión con aire de autoridad y
sin fuente; sólo al exigirle contrastarlos con magnitudes conocidas del sector aclaró que eran
**valores de referencia, no telemetría de EcoLogistics**. Un número que parece correcto y no lo es
sobrevive a la revisión mucho mejor que un error de compilación. El segundo riesgo es la **falsa
seguridad de las pruebas verdes**: «genera pruebas unitarias» produjo tres pruebas del camino feliz,
100 % en verde y cero defectos encontrados; el modelo prueba lo que el código *hace*, no lo que
*debería* hacer, de modo que un cálculo mal formulado se autocertifica. El tercero es la
**complacencia**: preguntar *«¿está bien este código?»* devolvió un elogio. Sólo una sesión limpia
con persona de auditor externo produjo los diez hallazgos reales, tres de ellos de severidad alta
—entre ellos que un cuerpo de petición desmesurado devolvía un **500**, culpando al servidor de un
error del cliente—. Y hay un riesgo más difuso: el LLM propone estructuras plausibles con tanta
fluidez que **invita a aceptar sin entender**. Cada decisión de este repositorio se sostiene porque
se pidió su justificación explícita, no porque la respuesta sonara bien.

## Conclusión

El LLM fue un multiplicador excelente **de un criterio que tenía que existir antes**. Los prompts
productivos no fueron los que pedían código, sino los que imponían restricciones verificables
(«enumera el diff exacto», «demuestra con qué entrada se rompe», «contrasta ese coeficiente»), y los
cuatro prompts fallidos registrados en la bitácora comparten el mismo defecto: delegar en el modelo
una decisión que era del desarrollador. La división de trabajo que funcionó es simple —**el LLM
propone, el desarrollador verifica y decide**— y su garantía práctica es que ninguna cifra de esta
entrega procede de una afirmación del modelo: todas salen de ejecutar el código. En un servicio cuyo
producto son informes auditables por terceros, esa distinción entre lo afirmado y lo comprobado no
es un detalle metodológico: es el entregable.
