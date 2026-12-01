# Información de patentes

Página: `otros-servicios/informacion-patentes/index.html`.

La consulta funciona con los archivos locales descritos en [Fuentes de Información de patentes](../otros-servicios/informacion-patentes/data/FUENTE.md). La cobertura abierta es parcial y no necesita cuenta ni clave. Opcionalmente, el Worker utiliza el contrato documentado de [Clasificar API V2](https://clasific.ar/docs/v2/vehicles) para identificación básica. El plan Free documenta 200 consultas al mes; se limita el uso en el Worker a un máximo de seis al día. El proveedor no garantiza cobertura de todas las patentes ni una búsqueda nueva en el plan gratuito. Los formatos de motos no están documentados por esa API; la interfaz informa el límite y ofrece la consulta externa manual de referencia. No se usan endpoints privados, CAPTCHA ni mecanismos de evasión.

## Activación (pendiente de credenciales y despliegue)

1. Crear una cuenta con plan Free y generar una API key de producción autorizada para el uso de DattaQuest. No utilizar Sandbox, que devuelve información sintética.
2. Configurar el secreto CLASIFICAR_API_KEY en el Worker con `npx wrangler secret put CLASIFICAR_API_KEY`. No guardarlo en GitHub Pages ni en el repositorio.
3. En `backend-cloudflare/wrangler.toml`, mantener PATENTES_PROVIDER = "clasificar" y fijar PATENTES_DAILY_LIMIT entre 1 y 6. Verificar el cupo del proveedor, compartido con otros usos de la cuenta. Desplegar con la infraestructura de cuota y rate limit ya existente. No alterar ni activar otros servicios.
4. Comprobar `/api/status`, después realizar una consulta autorizada y verificar coincidencia del dominio y datos. La presencia de configuración no acredita una consulta exitosa.
5. En `otros-servicios/informacion-patentes/js/config.js` configurar la URL HTTPS pública del Worker terminada en `/api/informacion-patentes`.

El Worker devuelve únicamente patente, marca, modelo, versión (si es informada por separado) y año. Las consultas sin datos, límites y errores se presentan como tales. No se deduce el año ni se divide el modelo para inventar una versión. Hasta completar estos pasos, el formulario consulta exclusivamente la base abierta local; cuando no hay coincidencias, informa que no hay datos en las fuentes disponibles. El botón Pedir informe completo lleva a la página propia patentes.html.
