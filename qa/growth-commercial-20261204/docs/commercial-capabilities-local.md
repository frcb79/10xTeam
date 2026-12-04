# Matriz de capacidades — 03 dic 2026
Fuente: Comparador aprobado V8 en PR #20, head `0ac2d3487b38a035b6cbe5d9cc754a39dfcc2589`, `growth.10xteam.com/commercial-views/comparador.html`, blob `95de2ab1b40fd9889cd0670053949b5649c236fa`. Se extrajeron 220 IDs únicos, familia, y estado original de Growth y Scale. Fingerprint FNV-1a sobre filas ordenadas `id|family|growth|scale` separadas por LF: `cc170cbe`, coincide con cálculo local. El fingerprint es control de transcripción, no firma criptográfica. El HTML conserva nombres, definiciones, condiciones, ejemplos y traducciones; este índice no sustituye el catálogo ni modifica la página.

`src/lib/trial/commercial-capabilities.mjs`: clasificador comercial, workstream candidato, revisión sin ejecución. `evidence/catalog-220.json`: matriz completa por ID. `workstream` es clasificación interna provisional, no permiso de HighLevel. No se han identificado IDs reales de permisos; `permissionId:null`, `entitlementVerified:false`, `activation:blocked` en todas las filas. No se permite usar una palomita, un plan declarado, un scope OAuth o una operación de lectura para activar módulos. Beta/próximamente quedan no certificados en ambos planes. Tiendas y AI Workforce Growth se someten a cotización/consentimiento, Scale sigue condicionado a configuración y certificación. No ejecutar complementos ni servicios medidos automáticamente. No inferir autorización de `Elegible*`. No se intenta administrar Agents ni crear agente propio.

## Inventario de operaciones descritas por el conector HighLevel
Metadatos consultados el 03 dic 2026. No se ejecutó ninguna operación de proveedor; no prueba scopes concedidos, accesibilidad real, identidad de location ni escritura.

| Operación | Método | Scope requerido | Ruta |
|---|---|---|---|
| get-pipelines | GET | opportunities.readonly | /opportunities/pipelines |
| get-forms | GET | forms.readonly | /forms/ |
| get-calendars | GET | calendars.readonly | /calendars/ |
| search-workflows | POST (lectura) | workflows.readonly | /workflows/search |
| get-custom-values | GET | locations/customValues.readonly | /locations/{locationId}/customValues |
| search-users | GET | users.readonly | /users/search |
| list-managed-agents | GET | managed-agents.readonly | /agent-studio/managed-agents |
| get-store-settings | GET | store/setting.readonly | /store/store-setting |

No hay demostración de que estas operaciones permitan controlar accesos. Buscar los identificadores reales de permisos y verificar denegación directa de Tiendas y Agente Gestionado con sesión nueva (no sólo ocultar menús). Comparar subcuenta de agencia y comercial ordinaria para Prospecting/Marketing. Conservar bloqueo si token insuficiente, si permiso no es granular, o si proveedor no permite operación. No ampliar scopes ni activar Labs. Para inventario real, localizar DEMO exacta autorizada, describir operación, comprobar scope y leer únicamente activos sintéticos/necesarios, sin mutaciones. Vincular evidencia a tenant, plan, versión y location. La auditoría histórica del PR #1 corresponde a Consultoría LAB, no a todas las subcuentas.

## QA
`node --test tests/*.test.mjs` en Node v22.16.0: 273/273 (234 anteriores + 39 nuevas). Pruebas de integridad de 220 IDs, familias, clasificación y bloqueo en ambos planes. El motor estratégico anterior sigue utilizando shim de Zod. No hay build Next, QA navegador, prueba real de HighLevel, PostgreSQL ni Supabase.
