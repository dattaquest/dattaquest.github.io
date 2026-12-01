# Información de patentes

DattaQuest identifica autos y motos por dominio desde el formulario público de DattaQuest. Los padrones, publicaciones históricas y consultas individuales reúnen 113.547 dominios distintos. La ficha muestra marca, modelo, versión y año cuando la fuente los distingue. Cada coincidencia conserva la fuente y la referencia temporal. La versión comercial puede figurar dentro del modelo. [Consultar una patente](https://dattaquest.github.io/otros-servicios/informacion-patentes/)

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

El [estado del servicio](https://dattaquest-consultacuit.sizedhatch64.chatgpt.site/api/informacion-patentes/status) informa el número de dominios únicos, las fuentes abiertas y los identificadores de proveedores nacionales configurados. El campo `fuentesEnLinea` enumera las consultas públicas habilitadas. La cuenta incluye conjuntos históricos, ediciones distintas de una misma institución y consultas individuales. Un proveedor configurado aún puede agotar el cupo o rechazar una patente.

## Resultados comprobados

| Dominio | Datos que devuelve DattaQuest | Procedencia |
|---|---|---|
| NTB460 | Toyota Etios XLS 1.5 M/T, 2014. La versión viene en la denominación. | Dos consultas individuales en TodoAutopartes y AutoCentral coinciden con la captura del formulario de Registro de Automotores. Herbo Express también identifica Etios 1.5 y año 2014. |
| CQK929 | Renault Megane RT DT BIC, 1999. | Registro de Automotores, TodoAutopartes y AutoCentral. |
| AA005JH | Ford Focus, 4P 2.0L N MT SE. Año sin informar. | Nómina histórica de ARBA. El detalle reproduce el texto de la denominación publicada. |
| AE351IV | Scania R 410 A4X2. La CNRT consigna 2020 como año modelo del chasis. | ENARGAS VPGN aporta el modelo de la unidad. La CNRT aporta una coincidencia adicional de chasis en línea. |

Para comparar los campos de cada organismo, la API incluye sus fichas en `coincidencias`. `meta.tipoAnio` distingue `fabricacion` y `modelo-chasis` cuando corresponde. En los padrones históricos de ARBA, `meta.tipoVersion: "denominacion"` indica que el detalle se desglosó del texto técnico original.

## Servicios nacionales investigados

| Servicio | Información por dominio | Acceso y situación en DattaQuest |
|---|---|---|
| [Clasificar v2](https://clasific.ar/docs/v2/vehicles) | Marca, modelo y año. El resultado puede incluir versión. Admite autos de patente anterior y Mercosur. | Conector incorporado. El [plan gratuito](https://clasific.ar/precios-api) anuncia 200 consultas mensuales. La clave propia se genera en [Cuenta → API Keys](https://clasific.ar/account/keys). Una consulta aceptada sin coincidencia consume cupo. |
| [ArgenAPI Patentes](https://www.argenapi.com/docs/patentes/consulta) | Marca, modelo y año con cobertura nacional declarada. Puede traer una denominación comercial extendida. | Conector incorporado. Usa la clave del producto Patentes y sólo la operación `detalles` (2 créditos cuando se obtiene). |
| [Chasis](https://www.chasis.com.ar/docs) | Marca, modelo con versión y año según disponibilidad. La consulta admite motos. | Conector incorporado. La clave se emite desde el panel. Usa la consulta básica por patente. El proveedor documenta reutilización de la misma patente durante 15 días. |
| [Verifik Argentina v3](https://docs.verifik.co/verifik-es/validacion-vehiculos/argentina/vehicle-v3/) | Marca, modelo y año. La v3 documenta la patente Mercosur de auto. También existe [v2](https://docs.verifik.co/vehicle-validation/argentina/). | Conector v3 incorporado, con token Bearer. Se conservan únicamente los campos técnicos solicitados. |
| [Motorstory, API para socios](https://www.motorstory.app/developers) | Marca, modelo y año de autos con historial de mantenimiento en Motorstory. Las respuestas `summary` y `badge` incluyen estos tres campos. | Conector opcional. El piloto anuncia USD 0,10 por coincidencia, repeticiones gratuitas durante 48 h con la misma clave y consultas sin historial gratuitas. Las credenciales se solicitan a hola@motorstory.app. |
| [Matrícula API / RegCheck](https://ar.matriculaapi.com/) | Marca y modelo. El campo estándar `RegistrationYear` corresponde a primera inscripción. | Prueba anunciada de 10 consultas mediante alta. [Operación CheckArgentina](https://www.regcheck.org.uk/api/reg.asmx?op=CheckArgentina). Conector opcional probado con respuestas de ejemplo. Devuelve marca y modelo extendido. El año modelo queda vacío. Requiere un usuario verificado en el proveedor. |
| [Patente.ar, producto DNRPA](https://patente.ar/api-vehicular) | Marca, modelo, año, valuación y registro seccional. | Acceso comercial con créditos. Responde `202` y entrega el resultado por webhook. Evaluado. Debe habilitarse el producto y asignarse el webhook antes de integrarlo. |
| [API.ar, Data Patente](https://api.ar/apis/data-patente/) | Marca, modelo y año en su esquema de ejemplo. Acepta lotes de hasta 8.000 entradas. | El proveedor habilita alcance y credenciales por cuenta. Evaluado. El esquema público ilustra el resultado con datos ficticios. |
| [Registro de Automotores, consulta por patente](https://registrodeautomotores.com/consultar-patente/) | Marca, modelo, versión y año desde el formulario gratuito. | DattaQuest incluye las fichas contrastadas individualmente de CQK929 y NTB460. El sitio declara protección contra uso automatizado. En su documentación pública revisada no se encontró un alta de clave para terceros. La página de DattaQuest conserva el enlace manual. |

La [DNRPA publica microdatos de inscripciones](https://github.com/datos-justicia-argentina/dnrpa-inscripciones-iniciales-autos) y [tablas de valuación](https://www.dnrpa.gov.ar/valuacion/valuaciones.php). Sirven para análisis y referencias por marca o modelo. Carecen de una clave de dominio público para resolver esta consulta de un vehículo particular. Los listados de [Rosario](https://datos.rosario.gob.ar/movilidad/taxis-y-remises) y [Santa Fe capital](https://santafeciudad.gov.ar/secretaria-de-gobierno-control-movilidad-seguridadciudadana/taxis-remises-escolares/) son otras fuentes municipales identificadas. Las planillas no pudieron verificarse en esta revisión y se excluyen del recuento.

## Configuración opcional de las claves

En el servidor de DattaQuest, configurar únicamente los proveedores para los que la cuenta dispone de acceso de producción. `PATENTES_PROVIDER` acepta sus identificadores separados por comas, en orden de consulta. Por defecto sólo selecciona `clasificar` y lo omite si falta su secreto. Los secretos de Clasificar, ArgenAPI, Chasis y Verifik son `CLASIFICAR_API_KEY`, `ARGENAPI_PATENTES_API_KEY`, `CHASIS_API_KEY` y `VERIFIK_TOKEN`. Para habilitar `motorstory`, el operador debe tener acceso para esta integración y configurar tanto `MOTORSTORY_API_KEY` (clave del socio) como `MOTORSTORY_GATEWAY_KEY` (clave pública de proyecto entregada por Motorstory). Para RegCheck se añade `regcheck` al orden y se configura `REGCHECK_USERNAME` con el usuario autorizado. Las claves del servidor se mantienen fuera de Git y de GitHub Pages. Las altas comerciales, la compra de crédito y las consultas de titularidad no forman parte del despliegue.

El servicio consulta los padrones locales primero. Una ficha incompleta o una patente ausente puede consultarse luego a los proveedores habilitados para su formato. Si la primera respuesta es parcial, sigue con los demás proveedores disponibles hasta obtener una ficha completa o llegar al tiempo máximo. Cada resultado conserva íntegra la fila de su fuente. El servidor aplica `PATENTES_DAILY_LIMIT`, de 1 a 6 consultas por proveedor y día argentino, con valor inicial de 6. Una reserva atómica en D1 evita duplicar el intento con el mismo identificador dentro del día. Si al terminar esas consultas aún falta una coincidencia con marca y modelo, DattaQuest consulta por dominio el buscador público del Tribunal Superior de Justicia de Córdoba. La consulta gratuita dispone de hasta cinco segundos dentro del plazo total. La CNRT aporta marca y año modelo del chasis para dominios argentinos de transporte de cargas. DattaQuest la consulta cuando aún falta identificar el vehículo o cuando ENARGAS lo identifica y falta el año. El conector dispone de hasta doce segundos dentro del plazo total y exige coincidencia exacta del dominio. Las dos consultas públicas y los padrones funcionan sin clave comercial. La presencia de datos o un año del padrón histórico no certifican vigencia, titularidad ni radicación.

El Worker alternativo que ya estaba en `backend-cloudflare/worker.mjs` conserva la ruta y la configuración de Clasificar que tenía. Las nuevas integraciones se ejecutan en el servidor público que ya aloja ConsultaCUIT y Radicación. La interfaz conserva el informe completo y los enlaces existentes.

[Detalle de las fuentes y sus fechas](../otros-servicios/informacion-patentes/data/FUENTE.md)

## Otras fuentes revisadas el 30 de noviembre de 2026

### Prueba con CQK929

| Consulta | Resultado y alcance |
| --- | --- |
| [Registro de Automotores](https://registrodeautomotores.com/consultar-patente/) | El formulario devolvió Renault, MEGANE RT DT BIC, 1999. Se conserva la denominación informada por la fuente. |
| [TodoAutopartes](https://todoautopartes.com.ar/) | Una segunda consulta por CQK929 devolvió RENAULT, MEGANE RT DT BIC, 1999. La fuente muestra la denominación completa del modelo y los repuestos compatibles. DattaQuest conserva la identificación como otra coincidencia, con su procedencia. |
| [ARBA, dominios municipalizados](https://consultas.arba.gov.ar/ConsultasGenerales/dominiosMunicipalizados.do) | El formulario devolvió «Municipalizado SI» y «032 - FLORENCIO VARELA». ARBA aclara que ese municipio corresponde al momento de la municipalización. La respuesta no incluye marca, modelo ni año. |
| [Ingresos Públicos de Florencio Varela](https://autogestion.florenciovarela.gob.ar/patentes/login.aspx?t=c) | El municipio pide patente y clave web para consultar. El [formulario de alta](https://autogestion.florenciovarela.gob.ar/patentes/altaradicacion.aspx) pide que el contribuyente ingrese marca y modelo. Ninguno aportó una segunda ficha para CQK929. |
| [CNRT, vehículos habilitados](https://consultapme.cnrt.gob.ar/vehiculos_habilitados) | El formulario de pasajeros respondió que no había registros y el de cargas exportó un CSV sin filas. La [guía oficial](https://www.argentina.gob.ar/node/40332) circunscribe estas consultas a habilitaciones de transporte. |
| [ASSAl, Santa Fe](https://www.assal.gov.ar/uta/) | Para CQK929 devolvió «No se han encontrado resultados». Se probaron dos positivos. Para OER743 y AG667RY, la columna «Marca» contenía una categoría de refrigeración y «Modelo» contenía el fabricante. El buscador tampoco mostró el año. Esta ficha sirve para consultar habilitaciones alimentarias. [Manual de la agencia con un caso de ejemplo](https://assal.gov.ar/documentos/habilitacion-uta-empresas-v2.pdf#page=15) |
| [Informe de Dominio, consulta gratuita](https://informededominio.com/consulta-de-patente/) | Publicita marca, modelo, año, tipo y origen. Al abrir la página con CQK929 se precargó el dominio. La consulta posterior requiere reCAPTCHA. |
| [Lanús, AMIP](https://consultaweb.lanus.gob.ar/consultadeuda/) | CQK929 figura como cuenta inexistente o dada de baja en Lanús. La consulta de control KAY815 sí identificó un Renault Kangoo, año 2011. Se incorporó su ficha y se contrastó con la [resolución municipal de marzo de 2019, página 105](https://www.lanus.gob.ar/documentos-oficiales/813/resoluciones-marzo-2019/descargar#page=105). |
| [Clasificar](https://clasific.ar/) | La búsqueda de CQK929 solicitó una verificación de seguridad antes de mostrar la ficha. |
| [Nuevos Neumáticos](https://nuevosneumaticos.com.ar/) | Se ingresó CQK929 en el buscador de repuestos. El comercio informó que la consulta por patente no estaba disponible y ofreció seleccionar marca y modelo. |

### Servicios comerciales con datos técnicos

| Proveedor | Qué ofrece y cómo se accede |
| --- | --- |
| DATACAR | Publica un ejemplo JSON con marca, modelo descriptivo y año. La documentación anuncia autenticación mediante clave o token. La demo admite un conjunto de dominios de prueba y el alta comercial requiere suscripción. Para conectar producción falta confirmar la URL y el contrato entregados al cliente. [Documentación](https://www.datacarapi.com/documentacion/) · [Demo](https://demo.datacarapi.com/) · [Suscripción](https://www.datacar.com.ar/suscribir-api-datacar) |
| deConcesionarias | Documenta una respuesta con patente, marca, modelo, versión y año. Declara 25 millones de vehículos y un 95 % de cobertura. Publica la ruta relativa `GET /v1/vehiculo/{patente}` y ofrece acceso comercial con API key. Quedan por obtener el host de producción, el encabezado de autenticación y las condiciones de acceso. [Ficha de integración](https://deconcesionarias.com.ar/api-patentes.html) |

### Servicios oficiales y catálogos complementarios

| Fuente | Uso que admite |
| --- | --- |
| DNRPA, servicios web por convenio | El organismo ofrece distintos servicios según el convenio de la entidad solicitante. Publica el contacto webservices@dnrpa.gov.ar. El acceso y los campos se confirman con la DNRPA. [Servicios web](https://www.dnrpa.gov.ar/portal_dnrpa/web_services/web_services.html) |
| DNRPA, estimador de costos y consulta de radicación | El estimador calcula aranceles de inscripción o transferencia y pide verificación en la búsqueda. La consulta de radicación informa el registro seccional y también pide un verificador. La revisión de ambos formularios no proporcionó otra ficha técnica para CQK929. [Estimador](https://www2.jus.gov.ar/dnrpa-site/) · [Radicación](https://www.dnrpa.gov.ar/portal_dnrpa/radicacion2.php) |
| ENARGAS, obleas GNC | El formulario por dominio informa el estado de la oblea de un vehículo convertido a GNC y requiere reCAPTCHA. [Consulta por dominio](https://www.enargas.gob.ar/secciones/gas-natural-comprimido/consulta-dominio.php) |
| DNRPA, tablas de valuación | Se publican por marca, modelo, versión y año. Sirven para contrastar denominaciones una vez identificado el auto. Transferidos documenta cómo procesa y compara las vigencias sucesivas. [Tablas oficiales](https://www.dnrpa.gov.ar/portal_dnrpa/valuaciones2.php) · [Método de Transferidos](https://transferidos.ar/datos/) |
| PanDaaS AutoBase y ArgAutos | Ofrecen catálogos de marcas y modelos. ArgAutos también documenta versiones y valuaciones por año. Se consultan por texto o identificador de catálogo. Una coincidencia de catálogo por sí sola no acredita la versión equipada en una patente determinada. [AutoBase](https://api.pandaas.com.ar/) · [ArgAutos](https://argautos.com/docs/api) |

[Investigación de automotrices, concesionarios, portales de infracciones y repuestos](FUENTES_PATENTES_ARGENTINA.md)
