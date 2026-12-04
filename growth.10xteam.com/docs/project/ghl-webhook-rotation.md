# Rotación de firmas de Marketplace · diciembre de 2026

## Antes del 20 de diciembre

1. En Marketplace Developer, comprobar la versión activa, las suscripciones, su URL por evento y las últimas entregas. Identificar por separado cualquier workflow personalizado. Este receptor procesa eventos de Marketplace en POST /api/ghl/webhook. Los callbacks OAuth conservan su propio flujo.
2. Confirmar empresa, ID de la app y subcuentas autorizadas de cada entorno. Para el receptor, configurar GHL_COMPANY_ID, GHL_WEBHOOK_APP_ID y GHL_WEBHOOK_LOCATION_IDS (lista separada por comas). Las ubicaciones deben pertenecer a esa empresa. Mantener separados los destinos y las listas de LAB y producción.
3. Revisar y aplicar la migración 14_ghl_marketplace_webhook.sql en el destino aprobado antes de activar el receptor. La función registra el recibo y cualquier actualización en una transacción. La recepción requiere Supabase de servidor. No se infieren vínculos para diagnósticos históricos. Los estados sólo avanzan si el ID de diagnóstico, la empresa y la subcuenta coinciden. Un evento estándar sin ID de diagnóstico conserva el recibo.
4. Repetir las pruebas con Node 24. Desde growth.10xteam.com ejecutar npm ci, node --test tests/*.test.mjs y npm run build. Desde qa/ghl-marketplace-webhook ejecutar npm ci y npm test para probar PostgreSQL local y los permisos. Desde qa/growth-commercial-20261204 ejecutar node --test tests/*.test.mjs.
5. En LAB, confirmar que un evento oficial está dirigido a este candidato y que su entrega no modificará datos reales ni disparará acciones externas. Correlacionar la entrega en Marketplace con el estado HTTP, un solo recibo y la generación de clave en los logs. Para producción se requiere autorización específica de configuración, migración y despliegue.

## Eventos y reintentos

AppointmentCreate y las instalaciones de ubicación pueden avanzar un diagnóstico vinculado. ContactCreate, OpportunityCreate y UNINSTALL de ubicación sólo registran recepción y actualizan el heartbeat de una sesión coincidente. Las instalaciones de agencia y tipos no procesados se reconocen sin escritura. Confirmar que cada suscripción que requiera un efecto esté soportada antes de liberar.

Un 204 confirma persistencia o un evento deliberadamente ignorado. Un 401 indica firma ausente o inválida, un 403 indica una cuenta o app fuera del ámbito permitido, un 400 indica formato inválido y un 413 indica más de 100 000 bytes. Un 503 en un evento procesable indica que falta configuración o que no se pudo confirmar la transacción. Revisar el destino y los errores antes de reintentar. HighLevel reintenta respuestas distintas de 2xx hasta 12 veces después del intento original. Con webhookId se deduplica por empresa, ubicación, tipo e ID. En su ausencia sólo se reconoce como duplicado una repetición con los mismos bytes.

## Corte y retirada

1. El 21 de diciembre a las 07:30 UTC (01:30 en CDMX), cotejar el aviso oficial y observar una entrega posterior al corte con 2xx y el registro «ghl.webhook.accepted 2026-12». Los eventos ignorados no generan este registro. Si falta tráfico, mantener la retirada pendiente de confirmación del proveedor o de una entrega segura en LAB.
2. En un PR independiente quitar la entrada «previous» de signingKeys. Repetir la prueba de retirada con claves locales, comprobar que la lista de producción contiene únicamente la nueva clave oficial y validar una entrega oficial con ella. Revisar y desplegar con autorización.
3. Correlacionar las tasas de 401/403/503 y los recibos en Marketplace y Vercel. Si hay una regresión, contener el procesamiento y conservar la verificación Ed25519. Después del corte, usar una revisión segura que confíe sólo en la clave nueva. Evitar volver al código previo al endurecimiento o restablecer automáticamente confianza en la clave retirada.
4. Al integrar otras ramas que toquen esta ruta, conservar las verificaciones de rotación, autorización, aislamiento e idempotencia y volver a ejecutar las suites.

[Guía oficial de HighLevel](https://marketplace.gohighlevel.com/docs/webhook/WebhookIntegrationGuide/)
