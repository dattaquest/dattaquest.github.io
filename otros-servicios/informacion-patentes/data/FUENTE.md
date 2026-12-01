# Fuentes de Información de patentes

La base abierta contiene **29.470 dominios únicos**, entre ellos **2.617 con formato de moto**. Los dos archivos originales conservan sus 15.790 dominios. El archivo adicional `vehiculos-regionales.json` aporta 2.013 dominios distintos. A esos 17.803 se sumaron 11.667 dominios distintos. Un dominio que aparece en varias fuentes se cuenta una sola vez en el total.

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
| Registro de Automotores, sitio privado | 1 | [Formulario público](https://registrodeautomotores.com/consultar-patente/). Consulta individual del 30/11/2026. |
| TodoAutopartes, sitio privado | 1 | [Buscador público de repuestos por patente](https://todoautopartes.com.ar/). El 30/11/2026 el formulario confirmó para CQK929 la misma marca, modelo y año que Registro de Automotores. |
| Municipalidad de Lanús, AMIP | 1 | [Formulario público](https://consultaweb.lanus.gob.ar/consultadeuda/). Consulta individual del 30/11/2026, contrastada con la [resolución de marzo de 2019, página 105](https://www.lanus.gob.ar/documentos-oficiales/813/resoluciones-marzo-2019/descargar#page=105). |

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
