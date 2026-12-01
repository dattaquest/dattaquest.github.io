# Información de patentes

Página: `otros-servicios/informacion-patentes/index.html`.

La consulta utiliza exclusivamente el contrato documentado de [Clasificar API V2](https://clasific.ar/docs/v2/vehicles) para identificación básica. El plan Free documenta 200 consultas al mes; se limita el uso en el Worker a un máximo de seis al día. El proveedor no garantiza cobertura de todas las patentes ni una búsqueda nueva en el plan gratuito. Los formatos de motos no están documentados por esa API; la interfaz informa el límite y ofrece la consulta externa manual de referencia. No se usan endpoints privados, CAPTCHA ni mecanismos de evasión.

## Activación (pendiente de credenciales y despliegue)

1. Crear una cuenta con plan Free y generar una API key de producción autorizada para el uso de DattaQuest. No utilizar Sandbox, que devuelve información sintética.
2. Configurar el secreto CLASIFICAR_API_KEY en el Worker con `npx wrangler secret put CLASIFICAR_API_KEY`. No guardarlo en GitHub Pages ni en el repositorio.
3. En `backend-cloudflare/wrangler.toml`, mantener PATENTES_PROVIDER = "clasificar" y fijar PATENTES_DAILY_LIMIT entre 1 y 6. Verificar el cupo del proveedor, compartido con otros usos de la cuenta. Desplegar con la infraestructura de cuota y rate limit ya existente. No alterar ni activar otros servicios.
4. Comprobar `/api/status`, después realizar una consulta autorizada y verificar coincidencia del dominio y datos. La presencia de configuración no acredita una consulta exitosa.
5. En `otros-servicios/informacion-patentes/js/config.js` configurar la URL HTTPS pública del Worker terminada en `/api/informacion-patentes`.

El Worker devuelve únicamente patente, marca, modelo, versión (si es informada por separado) y año. Las consultas sin datos, límites y errores se presentan como tales. No se deduce el año ni se divide el modelo para inventar una versión. Hasta completar estos pasos, el formulario informa que la fuente no está habilitada y el usuario puede abrir la herramienta externa manualmente. El botón Pedir informe completo lleva a la página propia patentes.html.

## Importación asistida de DNRPA

El modo automático continúa sin activar. El formulario de Identificación del Vehículo de DNRPA muestra marca, modelo y año antes de completar un informe, pero su reCAPTCHA no admite el dominio de DattaQuest y no hay autorización para reutilizar esa conexión desde otra web. La vía de acceso masivo RESO55_2019 no es una API abierta: ver la [Disposición 136/2019 actualizada](https://www.argentina.gob.ar/normativa/nacional/norma-322639/actualizacion).

El modo asistido permite que el visitante, después de una consulta que esté autorizado a efectuar en el portal oficial, copie únicamente «Detalles del Vehículo» e importe marca, modelo, versión si figura explícitamente y año en la página. No automatiza la consulta oficial, no obtiene tokens, no envía ni almacena el texto, rechaza las etiquetas de información personal identificadas y no afirma que los datos importados hayan sido verificados por DattaQuest. Si el texto incluye dominio, se exige coincidencia con el dominio ingresado; en todos los casos se requiere confirmación del visitante. La prueba de formato se basa en el [instructivo de Fondo de Crédito Misiones, pág. 3](https://fondocreditomisiones.gob.ar/wp-content/uploads/2025/02/Como-solicitar-Informe-de-Dominio-por-Internet.pdf#page=3), no en una consulta nueva de producción. Se conserva el botón del informe completo y no se modifica Radicación.
