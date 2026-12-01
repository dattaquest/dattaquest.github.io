# Fuentes de Información de patentes

La base abierta contiene **113.547 dominios únicos**, entre ellos **5.279 con formato de moto**. Se incorporaron **77.809** a los 35.738 de la edición anterior. De ese total, 76.872 corresponden a nóminas históricas de ARBA, 936 a ENARGAS después de cruzar ambos padrones y uno a la patente NTB460. Cada dominio se cuenta una vez. Para 13.801 dominios hay al menos una fuente que publica marca, modelo y año juntos. Ese recuento incluye años de fabricación identificados como tales.

| Fuente | Registros válidos | Referencia |
|---|---:|---|
| CABA, transporte escolar | 1.639 | Descarga 30/11/2026 |
| Córdoba, taxis | 3.949 | Archivo histórico de enero de 2019 |
| Córdoba, remises | 2.807 | Archivo histórico de enero de 2019 |
| CABA, transporte escolar histórico | 4.288 | Archivo acumulado descargado el 30/11/2026 (Argentina); fecha individual no informada |
| AMT Salta, taxis y remises | 2.816 | Padrón del 05/10/2026 |
| CABA, colectivos RUTAP | 1.928 | Ocho archivos de febrero a septiembre de 2026 |
| Mendoza, Boletín Oficial | 1.385 | [Edición del 28/08/2024](https://boe.mendoza.gov.ar/default/public/publico/verpdf/32178). Listas históricas de rodados. |
| Venado Tuerto, Santa Fe | 380 | [Planilla municipal de 2025, publicada en junio de 2026](https://venadotuerto.gob.ar/wp-content/uploads/2026/06/FINAL-Compactacion-2025.xlsx-Hoja1-1.pdf). Autos y motos. |
| Bariloche, flota municipal | 166 | [Inventario 2026](https://bariloche.ar/datos-publicos/flota-municipal-2026/). Se usa la columna «Modelo Año». |
| Bariloche, transporte escolar | 36 | [Transporte del municipio](https://bariloche.ar/datos-publicos/transito-y-transporte-2026/). Archivo ODT de septiembre de 2022. |
| Bariloche, transporte adaptado | 11 | [Transporte del municipio](https://bariloche.ar/datos-publicos/transito-y-transporte-2026/). Archivo ODT de septiembre de 2022. |
| Provincia de Buenos Aires, Bahía Ambiental SAPEM | 35 | [Datos Bahía](https://datos.bahia.gob.ar/dataset/bahia-ambiental-sapem-flota). Recurso fechado el 31/08/2020, licencia CC BY 4.0. |
| Provincia de Buenos Aires, ARBA | 2.655 | [Listado público](https://www.arba.gov.ar/DominiosRetenidos/DominiosRetenidos.asp?apartado=AUTO). 2.385 dominios del corte 27/11/2026 y 270 adicionales de 16/10/2026. |
| Entre Ríos, Contaduría General | 3.838 | [Cuenta 2024](https://www.entrerios.gov.ar/contaduria/anio2024/Anexo/Vehiculos/AnexoVehiculos.pdf) y [cuenta 2023](https://www.entrerios.gov.ar/contaduria/anio2023/Anexo/Vehiculos/AnexoVehiculo.pdf). 3.806 dominios del ejercicio 2024 y 32 adicionales de 2023. |
| Ministerio de Seguridad, plan de 2021 | 5.176 | [Disposición 2/2021](https://www.argentina.gob.ar/normativa/nacional/disposici%C3%B3n-2-2021-349082/texto). Cuatro anexos históricos. Gendarmería 2.530, Policía Federal 1.880, Prefectura 321, Policía de Seguridad Aeroportuaria 446. Un dominio aparece en dos anexos. |
| Registro de Automotores, sitio privado | 2 | [Formulario público](https://registrodeautomotores.com/consultar-patente/). Consulta de CQK929 y captura del resultado de NTB460 aportada por el usuario. |
| TodoAutopartes, sitio privado | 2 | [Buscador público de repuestos por patente](https://todoautopartes.com.ar/). El 30/11/2026 el formulario confirmó para CQK929 y NTB460 la misma marca, modelo y año que Registro de Automotores. |
| AutoCentral | 3 | [Búsqueda de autopartes por patente](https://www.autocentral.ar/). Consultas individuales de CQK929, NTB460 y AA127TE, ya presentes en otras fuentes. |
| Municipalidad de Lanús, AMIP | 1 | [Formulario público](https://consultaweb.lanus.gob.ar/consultadeuda/). Consulta individual del 30/11/2026, contrastada con la [resolución de marzo de 2019, página 105](https://www.lanus.gob.ar/documentos-oficiales/813/resoluciones-marzo-2019/descargar#page=105). |

## Nuevas fuentes de identificación

| Fuente | Fichas incorporadas | Alcance técnico |
|---|---:|---|
| ARBA, 25 archivos históricos de 2015 a 2026 | 76.946 | Marca y modelo. En 57.996 de los 76.872 dominios nuevos hay también un detalle literal de versión, motor, transmisión, carrocería o equipamiento. Los archivos carecen de año modelo. [Listado oficial](https://www.arba.gov.ar/DominiosRetenidos/DominiosRetenidos.asp?apartado=AUTO) |
| ENARGAS, vehículos pesados a gas natural | 1.097 | Marca y modelo por dominio. Edición del 18/03/2026. [Nómina nacional VPGN](https://www.enargas.gov.ar/secciones/gas-natural-comprimido/listado_vpgn_habilitados.pdf) |
| Herbo Express | 1 | Identifica NTB460 como Toyota Etios 1.5 16V MT de 2014. [Formulario de baterías](https://express.herbobaterias.com/buscador) |
| CNRT, transporte de cargas | Consulta en línea | Marca y año modelo del chasis según el padrón de transporte. El formulario se consulta por un dominio exacto. [Consulta pública de vehículos habilitados](https://consultapme.cnrt.gob.ar/vehiculos_habilitados) |

Los 25 CSV de ARBA contienen 155.425 filas antes de deduplicar. Setenta y cuatro fichas históricas corroboran un dominio de la base anterior. Cada dominio conserva la edición más reciente con su descripción. Veinticuatro ediciones aportan al menos una fila tras la deduplicación. La restante participa del contraste. Se excluyeron las discrepancias de descripción entre cortes y se conservó sólo el texto técnico. Cinco archivos de 2015 a 2017 se reproducen desde copias fechadas de las publicaciones oficiales en Internet Archive. El importador fija los 25 originales por SHA-256.

La nómina de ENARGAS y la consulta de la CNRT tienen coberturas distintas. Por ejemplo, ENARGAS identifica al Scania R 410 A4X2 con dominio AE351IV. Una consulta exacta a la CNRT permite mostrar además el año modelo del chasis que ese organismo informa. Cada campo conserva su fuente.

```sh
python herramientas/importar_arba_historico.py --archivos /tmp/dq-arba
python herramientas/importar_patentes_vpgn.py --salida otros-servicios/informacion-patentes/data/vehiculos-vpgn.json
```

El segundo comando requiere Poppler. El primero genera diez archivos de índice por última cifra del bloque numérico del dominio. El navegador sólo necesita el segmento correspondiente para la búsqueda de respaldo.

## Procedencia y atribución

- [Buenos Aires Data, transportes autorizados de pasajeros](https://data.buenosaires.gob.ar/dataset/transportes-autorizados-pasajeros), licencia [CC-BY-2.5-AR](https://creativecommons.org/licenses/by/2.5/ar/). CSV de transporte escolar actual e histórico acumulado. En el histórico no hay marca y el campo modelo contiene año.
- [Municipalidad de Córdoba, datos abiertos](https://gobiernoabierto.cordoba.gob.ar/). CSV originales históricos `lista-taxis.csv` y `lista-remises.csv`, archivados en el [repositorio de análisis de datos abiertos](https://github.com/felixlapalma/datos_abiertos/tree/c3ecd33307ae58c6feb936bf5cd09a35ce8cc90d/remises_taxis_cba/data). Los archivos actuales originales no estaban accesibles; se conservan solamente hechos técnicos del archivo histórico.
- [Autoridad Metropolitana de Transporte de Salta, padrón público de licencias](https://amtsalta.gob.ar/padron/). Datos técnicos de los registros publicados en su archivo de datos público.
- [Gobierno de CABA, Parque Móvil](https://buenosaires.gob.ar/gcaba_historico/parque-movil). Ocho planillas mensuales, de febrero a septiembre de 2026; para cada dominio se toma el último registro disponible. Marca y modelo corresponden al chasis, no necesariamente a la carrocería ni a la versión comercial.

Se normalizan los dominios y se excluyen filas inválidas y conflictos internos de cada fuente. No se publican ni conservan nombres, CUIT, DNI, números de licencia, chasis, motor, teléfonos, direcciones ni demás datos de personas. No se infiere la versión ni el modelo a partir del año. Al coincidir varias fuentes se presenta una fila técnica completa y las coincidencias adicionales, señalando diferencias sin fusionar campos incompatibles. Los datos históricos no certifican vigencia de habilitación, propiedad ni radicación actual. Las publicaciones de Mendoza y Venado Tuerto incorporan particulares y motos. La cobertura general es parcial.

Fuentes no incorporadas: Santa Fe ciudad (HTTP 403 en los listados) y Rosario (tiempo de espera agotado). No se intentó sortear sus restricciones. Se conserva el conector nacional opcional, sin contratar ni habilitar un proveedor de pago.


## Reproducción de los seis padrones adicionales

`python herramientas/importar_patentes_regionales.py` descarga las publicaciones, verifica el SHA-256 de cada archivo y genera el JSON regional. Requiere Python, `pdftotext` (Poppler), `openpyxl` y `tableauhyperapi`. El parámetro `--archivos` permite reutilizar las descargas. Un cambio en la publicación detiene la importación para revisar la estructura y la fecha.

Se conservan únicamente los dominios válidos con datos técnicos identificables. Los años corresponden a la columna técnica indicada por la fuente cuando existe. Las fechas de actas y de ingreso al patrimonio se excluyen. Los números que Venado Tuerto ubica en «Modelo» se muestran tal como figuran. Ninguna de estas seis fuentes presenta una columna que identifique la versión por separado.

## Incorporaciones de ARBA, Entre Ríos y las nóminas federales

ARBA publica una descripción técnica combinada. En 2.077 fichas se separó el nombre del modelo y el detalle de versión con prefijos reconocidos. Al unir marca, modelo y versión se recupera la denominación original. El año queda vacío. El importador verifica los dos CSV por SHA-256 y los dominios repetidos entre cortes conservan la referencia más reciente.

Entre Ríos publica el año de patentamiento. DattaQuest conserva marca y denominación comercial y deja vacío el año modelo. En el ejercicio 2024 el detalle lleva la fecha 31/12/2023. Se omitieron cinco dominios con identificaciones discrepantes.

Las cuatro nóminas federales corresponden al plan de compactación de 2021. Son observaciones históricas de vehículos relevados en Argentina. Los anexos carecen de una columna uniforme de nacionalidad. Se aplican filtros de identificación, origen y ambigüedad de patente y se excluyen discrepancias. Una coincidencia identifica lo que consignaba el anexo en esa fecha.

Para reproducir las tres extracciones desde los archivos oficiales:

```sh
python herramientas/importar_patentes_arba.py --salida otros-servicios/informacion-patentes/data/vehiculos-arba.json
python herramientas/importar_inventario_entre_rios.py /tmp/dq-entre-rios otros-servicios/informacion-patentes/data/vehiculos-entrerrianos.json
python herramientas/importar_patentes_federales.py
```

Los PDF de Entre Ríos requieren Poppler. Los anexos federales también requieren PyMuPDF. En ambos casos los importadores fijan los archivos originales por SHA-256. Las fichas individuales conservan una referencia a su formulario de origen en `vehiculos-consultados.json`.

## Ampliación anterior de 36 publicaciones

Se agregaron 6.268 patentes distintas a las 29.470 anteriores. En las filas parciales se conserva cada campo comprobado. Los avisos de remate identifican las unidades en la fecha publicada. Una mención histórica no establece propiedad, venta, infracción ni situación vigente.

| Publicación | Fichas | Fecha |
|---|---:|---|
| [Provincia del Chaco — Boletín Oficial 11.366](https://chaco.gov.ar/uploads/boletines/20-03-26-11366-69bd4b1380f57545784997.pdf) | 36 | 20/03/2026 |
| [Municipalidad de Salta — Boletín Oficial 2.698](https://municipalidadsalta.gob.ar/wp-content/uploads/2025/05/BOLETIN-No-2.698-Fecha-de-Edicion-Martes-06-Mayo-2025-EDICION-ESPECIAL-CON-FIRMA-DIGITAL.pdf) | 152 | 06/05/2025 |
| [Municipalidad de General Pueyrredón — Boletín Oficial bonaerense](https://boletinoficial.gba.gob.ar/secciones/4287/ver) | 572 | 28/04/2014 |
| [Municipalidad de San Antonio de Areco — Boletín Oficial 417](https://areco.ar/wp-content/uploads/2023/05/Boletin-Oficial-N%C2%B0417-2023.pdf) | 22 | Mayo de 2023 |
| [CABA — Inventario de la flota administrativa](https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MHFGC-MHFGC-622-25-ANX-2.pdf) | 2.013 | 31/01/2025 · año de fabricación |
| [Buenos Aires — Municipalidad de Lomas de Zamora](https://formularios.lomasdezamora.gov.ar/VehiculosComp.aspx) | 1.694 | Nóminas 2021–2026 |
| [Entre Ríos — Contaduría General, cuenta 2025](https://www.entrerios.gov.ar/contaduria/anio2025/Anexo/Vehiculos/AnexoVehiculos.pdf) | 149 | 31/12/2025 |
| [Entre Ríos — Contaduría General, cuenta 2022](https://www.entrerios.gov.ar/contaduria/anio2022/Anexo/Vehiculos/AnexoVehiculo.pdf) | 69 | 31/12/2022 |
| [Entre Ríos — Contaduría General, cuenta 2021](https://www.entrerios.gov.ar/contaduria/anio2021/Anexo/Vehiculos/AnexoVehiculo.pdf) | 213 | 31/12/2021 |
| [Entre Ríos — Contaduría General, cuenta 2020](https://www.entrerios.gov.ar/contaduria/anio2020/Anexo/Vehiculos/AnexoVehiculo.pdf) | 33 | 31/12/2020 |
| [Entre Ríos — Contaduría General, cuenta 2019](https://www.entrerios.gov.ar/contaduria/anio2019/Anexo/Vehiculos/AnexoVehiculo.pdf) | 23 | 31/12/2019 |
| [Misiones — Boletín Oficial 15832](https://www.boletindigital.misiones.gov.ar/boletines/15832%20SUP%20%282%29.pdf) | 115 | 14/03/2023 |
| [Misiones — Boletín Oficial 15471](https://www.boletindigital.misiones.gov.ar/boletines/15471.pdf) | 111 | 14/09/2021 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/recursos/boletines/30-03-2010avisospriv.htm) | 83 | 30/03/2010 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=12-06-2017avisospriv.html) | 111 | 12/06/2017 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=29-01-2018avisos.html) | 97 | 29/01/2018 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/recursos/boletines/05-03-2018avisospriv.html) | 89 | 05/03/2018 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/recursos/boletines/13-06-2018avisospriv.html) | 140 | 13/06/2018 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/recursos/boletines/27-07-2018avisospriv.html) | 122 | 27/07/2018 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=01-10-2018avisospriv.html) | 49 | 01/10/2018 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=2019/2019-02-15avisospriv.html) | 37 | 15/02/2019 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=2019/2019-05-13avisospriv.html) | 108 | 13/05/2019 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=2019/01-07-2019avisospriv.html) | 10 | 01/07/2019 |
| [Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial](https://www.santafe.gov.ar/boletinoficial/ver.php?seccion=2022/2022-08-26avisospriv.html) | 155 | 26/08/2022 |
| [Tandil — Ordenanza 19.281/2026](https://sibom.slyt.gba.gob.ar/bulletins/15019/contents/2392091) | 15 | 14/05/2026 |
| [Boletín Oficial de la República Argentina — edición 34.124, pág. 62](https://otslist.boletinoficial.gob.ar/ots/download/d794c005764ab0e41612e22cccd30ef2daa94d9b1da8d20506336e85fe00b4ec/0/#page=62) | 8 | 29/05/2019 |
| [Boletín Oficial de la República Argentina — edición 34.520, pág. 56](https://otslist.boletinoficial.gob.ar/ots/download/142b8fcb127767f193f875e8e402e0050992bf0d7f4dab1faba8f735d14d7135/0/#page=56) | 13 | 12/11/2020 |
| [Boletín Oficial de la República Argentina — edición 34.644, pág. 64](https://otslist.boletinoficial.gob.ar/ots/download/87709c41c02151666a602826f1d949d0b3187f53e7e629885b7f430176540434/0/#page=64) | 2 | 30/04/2021 |
| [Boletín Oficial de la República Argentina — edición 34.717, pág. 55](https://otslist.boletinoficial.gob.ar/ots/download/f5b0e4daceeffd296385d4eafcfbff7feed32983d1fc934ed50f56be4279d663/0/#page=55) | 1 | 05/08/2021 |
| [Boletín Oficial de la República Argentina — edición 35.614, pág. 53](https://otslist.boletinoficial.gob.ar/ots/download/19bf813543f679eb9978b732a1b762252bc41a2647d0291ffbee43ddaa5088d5/0/#page=53) | 9 | 20/02/2025 |
| [Boletín Oficial de la República Argentina — edición 35.801, pág. 75](https://otslist.boletinoficial.gob.ar/ots/download/556ee44653641edcb2c4ff0bfaaca6500d63b11f657ac6e59f2441f57bda2f1c/0/#page=75) | 1 | 01/12/2025 |
| [Boletín Oficial de la República Argentina — edición 35.850, pág. 57](https://otslist.boletinoficial.gob.ar/ots/download/455d36a20829bacd0ff226611380843d206ce548f4ef06e0143721756de5e7d7/0/#page=57) | 4 | 11/02/2026 |
| [Boletín Oficial de la República Argentina — edición 35.856, pág. 44](https://otslist.boletinoficial.gob.ar/ots/download/14870895b4996af0b43d9dbae41dd2b1ed136ba0a6ca9c529432e9fd94b6a32e/0/#page=44) | 3 | 23/02/2026 |
| [Boletín Oficial de la República Argentina — edición 35.895, pág. 82](https://otslist.boletinoficial.gob.ar/ots/download/73cd796fe3996d3d73df0ffd2e15c9ae761c3b66ab2cb261d9431bccad5f68a2/0/#page=82) | 8 | 23/04/2026 |
| [Boletín Oficial de la República Argentina — edición 35.915, pág. 80](https://otslist.boletinoficial.gob.ar/ots/download/b554b62375b6f50886cedcd63d2767252e685bbbcf6b4db768fa2ff8fea7cc25/0/#page=80) | 8 | 22/05/2026 |
| [Boletín Oficial de la República Argentina — edición 36.026, pág. 70](https://otslist.boletinoficial.gob.ar/ots/download/710ff6b5e5d3f064555f33f7121ba708e8cdb6f9871a66f610b2f64c49baaa63/0/#page=70) | 4 | 03/11/2026 |

En las 2.013 fichas del inventario administrativo de CABA, el año corresponde a fabricación. En los registros entrerrianos se omite el año de patentamiento. Los edictos históricos de Santa Fe sólo aportan marca. La nómina de Tandil y los avisos nacionales de remates conservan la denominación comercial completa. Los tres portales consultados individualmente para CQK929 coinciden en marca, modelo y año. No se pudo determinar si comparten proveedor.

Para reconstruir la ampliación se utilizan Python, PyMuPDF y Poppler:

```sh
python herramientas/importar_publicaciones_patentes.py --archivos /tmp/dq-publicaciones
```

El importador valida los archivos PDF por huella digital, contrasta las filas técnicas de los boletines HTML e incorpora cada publicación con su procedencia. Conserva los archivos iniciales de DattaQuest como referencia para deduplicar los nuevos inventarios de Entre Ríos y Misiones.
