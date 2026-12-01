# Información de patentes

DattaQuest identifica autos y motos por dominio desde [el formulario público](https://dattaquest.github.io/otros-servicios/informacion-patentes/). Los doce padrones publicados contienen 17.803 patentes argentinas únicas. La ficha muestra marca, modelo, versión y año cuando la fuente los distingue. Cada coincidencia conserva la fuente y la referencia temporal. La versión comercial puede figurar dentro del modelo.

## API de DattaQuest

La ruta de producción comparte los datos y el algoritmo de selección de la página. La página también conserva sus copias locales si el servidor tarda o falla. La consulta sobre los padrones es gratuita y no requiere cuenta.

```sh
curl -sS https://dattaquest-consultacuit.sizedhatch64.chatgpt.site/api/informacion-patentes \
  -H 'Content-Type: application/json' -d '{"patente":"AA071XM"}'
```

El dominio del ejemplo pertenece al inventario público municipal de Bariloche. La planilla identifica un Renault Kangoo PH3 Confort 1.6 DCI 5A, año modelo 2016. El campo de versión separada queda vacío. También se aceptan dominios con espacios o guiones y las dos series de motos.

| Respuesta | Significado |
|---|---|
| `200` | Los cuatro campos técnicos, la patente y su procedencia. `coincidencias` conserva las fichas individuales y los campos desconocidos pueden valer `null`. |
| `400` | Formato inválido. |
| `404 patente_sin_datos` | No hubo coincidencias en las fuentes consultadas. |
| `429` | Límite de frecuencia o de cupo alcanzado. |
| `502 / 503` | Respuesta inconclusa o fuente temporalmente indisponible. Una coincidencia local sigue disponible. |

El [estado del servicio](https://dattaquest-consultacuit.sizedhatch64.chatgpt.site/api/informacion-patentes/status) informa el número de dominios únicos, las fuentes abiertas y los identificadores de proveedores nacionales configurados. Un proveedor configurado aún puede agotar el cupo o rechazar una patente.

## Servicios nacionales investigados

| Servicio | Información por dominio | Acceso y situación en DattaQuest |
|---|---|---|
| [Clasificar v2](https://clasific.ar/docs/v2/vehicles) | Marca, modelo y año. El resultado puede incluir versión. Admite autos de patente anterior y Mercosur. | Conector incorporado. El [plan gratuito](https://clasific.ar/precios-api) anuncia 200 consultas mensuales. La clave propia se genera en [Cuenta → API Keys](https://clasific.ar/account/keys). Una consulta aceptada sin coincidencia consume cupo. |
| [ArgenAPI Patentes](https://www.argenapi.com/docs/patentes/consulta) | Marca, modelo y año con cobertura nacional declarada. Puede traer una denominación comercial extendida. | Conector incorporado. Usa la clave del producto Patentes y sólo la operación `detalles` (2 créditos cuando se obtiene). |
| [Chasis](https://www.chasis.com.ar/docs) | Marca, modelo con versión y año según disponibilidad. La consulta admite motos. | Conector incorporado. La clave se emite desde el panel. Usa la consulta básica por patente. El proveedor documenta reutilización de la misma patente durante 15 días. |
| [Verifik Argentina v3](https://docs.verifik.co/verifik-es/validacion-vehiculos/argentina/vehicle-v3/) | Marca, modelo y año. La v3 documenta la patente Mercosur de auto. También existe [v2](https://docs.verifik.co/vehicle-validation/argentina/). | Conector v3 incorporado, con token Bearer. Se conservan únicamente los campos técnicos solicitados. |
| [Matrícula API / RegCheck](https://ar.matriculaapi.com/) | Marca y modelo. El campo estándar `RegistrationYear` corresponde a primera inscripción. | Prueba anunciada de 10 consultas mediante alta. [Operación CheckArgentina](https://www.regcheck.org.uk/api/reg.asmx?op=CheckArgentina). Evaluado. La equivalencia con año modelo y la identificación devuelta requieren comprobarse con una cuenta. |
| [Patente.ar, producto DNRPA](https://patente.ar/api-vehicular) | Marca, modelo, año, valuación y registro seccional. | Acceso comercial con créditos. Responde `202` y entrega el resultado por webhook. Evaluado. Debe habilitarse el producto y asignarse el webhook antes de integrarlo. |
| [API.ar, Data Patente](https://api.ar/apis/data-patente/) | Marca, modelo y año en su esquema de ejemplo. Acepta lotes de hasta 8.000 entradas. | El proveedor habilita alcance y credenciales por cuenta. Evaluado. El esquema público ilustra el resultado con datos ficticios. |
| [Registro de Automotores, consulta por patente](https://registrodeautomotores.com/consultar-patente/) | Marca, modelo, versión y año desde el formulario gratuito. | El sitio declara protección contra uso automatizado. En su documentación pública revisada no se encontró un alta de clave para terceros. La página de DattaQuest conserva el enlace manual. |

La [DNRPA publica microdatos de inscripciones](https://github.com/datos-justicia-argentina/dnrpa-inscripciones-iniciales-autos) y [tablas de valuación](https://www.dnrpa.gov.ar/valuacion/valuaciones.php). Sirven para análisis y referencias por marca o modelo. Carecen de una clave de dominio público para resolver esta consulta de un vehículo particular. Los listados de [Rosario](https://datos.rosario.gob.ar/movilidad/taxis-y-remises) y [Santa Fe capital](https://santafeciudad.gov.ar/secretaria-de-gobierno-control-movilidad-seguridadciudadana/taxis-remises-escolares/) son otras fuentes municipales identificadas. Las planillas no pudieron verificarse en esta revisión y se excluyen del recuento.

## Configuración opcional de las claves

En el servidor de DattaQuest, configurar únicamente los proveedores para los que la cuenta dispone de acceso de producción. `PATENTES_PROVIDER` acepta sus identificadores separados por comas, en orden de consulta. Por defecto sólo selecciona `clasificar` y lo omite si falta su secreto. Los cuatro nombres de secreto son `CLASIFICAR_API_KEY`, `ARGENAPI_PATENTES_API_KEY`, `CHASIS_API_KEY` y `VERIFIK_TOKEN`. Las claves del servidor se mantienen fuera de Git y de GitHub Pages. Las altas comerciales, la compra de crédito y las consultas de titularidad no forman parte del despliegue.

El servicio consulta los padrones locales primero. Una ficha incompleta o una patente ausente puede consultarse luego a los proveedores habilitados para su formato. El servidor aplica `PATENTES_DAILY_LIMIT`, de 1 a 6 consultas por proveedor y día argentino, con valor inicial de 6. Una reserva atómica en D1 evita duplicar el intento con el mismo identificador dentro del día. Con los proveedores deshabilitados se sirven los doce padrones sin consumir créditos. La presencia de datos o un año del padrón histórico no certifican vigencia, titularidad ni radicación.

El Worker alternativo que ya estaba en `backend-cloudflare/worker.mjs` conserva la ruta y la configuración de Clasificar que tenía. Las nuevas integraciones se ejecutan en el servidor público que ya aloja ConsultaCUIT y Radicación. La interfaz conserva el informe completo y los enlaces existentes.

[Detalle de los doce padrones y sus fechas](../otros-servicios/informacion-patentes/data/FUENTE.md)
