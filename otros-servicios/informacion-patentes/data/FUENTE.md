# Fuentes de Información de patentes

La base abierta contiene **15.790 dominios únicos**. Mantiene el archivo inicial `transporte-escolar.json` y agrega `vehiculos-ampliados.json`. Las cantidades por fuente incluyen dominios repetidos entre ellas.

| Fuente | Registros válidos | Referencia |
|---|---:|---|
| CABA, transporte escolar | 1.639 | Descarga 30/11/2026 |
| Córdoba, taxis | 3.949 | Archivo histórico de enero de 2019 |
| Córdoba, remises | 2.807 | Archivo histórico de enero de 2019 |
| CABA, transporte escolar histórico | 4.288 | Archivo acumulado descargado el 30/11/2026 (Argentina); fecha individual no informada |
| AMT Salta, taxis y remises | 2.816 | Padrón del 05/10/2026 |
| CABA, colectivos RUTAP | 1.928 | Ocho archivos de febrero a septiembre de 2026 |

## Procedencia y atribución

- [Buenos Aires Data, transportes autorizados de pasajeros](https://data.buenosaires.gob.ar/dataset/transportes-autorizados-pasajeros), licencia [CC-BY-2.5-AR](https://creativecommons.org/licenses/by/2.5/ar/). CSV de transporte escolar actual e histórico acumulado. En el histórico no hay marca y el campo modelo contiene año.
- [Municipalidad de Córdoba, datos abiertos](https://gobiernoabierto.cordoba.gob.ar/). CSV originales históricos `lista-taxis.csv` y `lista-remises.csv`, archivados en el [repositorio de análisis de datos abiertos](https://github.com/felixlapalma/datos_abiertos/tree/c3ecd33307ae58c6feb936bf5cd09a35ce8cc90d/remises_taxis_cba/data). Los archivos actuales originales no estaban accesibles; se conservan solamente hechos técnicos del archivo histórico.
- [Autoridad Metropolitana de Transporte de Salta, padrón público de licencias](https://amtsalta.gob.ar/padron/). Datos técnicos de los registros publicados en su archivo de datos público.
- [Gobierno de CABA, Parque Móvil](https://buenosaires.gob.ar/gcaba_historico/parque-movil). Ocho planillas mensuales, de febrero a septiembre de 2026; para cada dominio se toma el último registro disponible. Marca y modelo corresponden al chasis, no necesariamente a la carrocería ni a la versión comercial.

Se normalizan los dominios y se excluyen filas inválidas y conflictos internos de cada fuente. No se publican ni conservan nombres, CUIT, DNI, números de licencia, chasis, motor, teléfonos, direcciones ni demás datos de personas. No se infiere la versión ni el modelo a partir del año. Al coincidir varias fuentes se presenta una fila técnica completa y las coincidencias adicionales, señalando diferencias sin fusionar campos incompatibles. Los datos históricos no certifican vigencia de habilitación, propiedad ni radicación actual. No hay cobertura de todos los vehículos particulares ni de motos.

Fuentes no incorporadas: Santa Fe ciudad (HTTP 403 en los listados) y Rosario (tiempo de espera agotado). No se intentó sortear sus restricciones. Se conserva el conector nacional opcional, sin contratar ni habilitar un proveedor de pago.
