# HANDOFF-V11 — Entrega Técnica Consolidada (10xteam Growth OS)

**Fecha:** 30 de noviembre de 2026  
**Repositorio:** `frcb79/10xTeam`  
**Rama:** `feat/growth-sales-content-antigravity-20261127`  
**PR (borrador):** https://github.com/frcb79/10xTeam/pull/16

---

## 1. Commit base y estado de sincronización

Verificado mediante `git fetch origin`:

- `main` / `origin/main`: `e9935f0` (*Growth: fix mobile problem cards and align calculator controls*)
- Commit base previo de la rama remota `origin/feat/growth-sales-content-antigravity-20261127`: `53b7311` (*Add full Growth sales content bank V7 for Antigravity review*)
- Commits remotos faltantes al iniciar: **0** (`0 behind` respecto a `origin/main` y `0 behind` respecto a `origin/feat/growth-sales-content-antigravity-20261127`).
- Estado de PR #16: **OPEN · Draft (`isDraft: true`)**. Sin force push, sin reset destructivo, sin merge y sin modificación de archivos históricos versionados.

---

## 2. Inventario de archivos definitivos incluidos en esta entrega

### A. Fuente única de verdad y generadores V11
| Archivo | Propósito |
|---|---|
| `growth.10xteam.com/data/pricing-v11/catalog.json` | Catálogo canónico único editable (200 capacidades con IDs estables `V11-F001`..`V11-F200`, 8 familias, 59 módulos, 41 integraciones indexadas, política comercial, banco de 50 casos ES/EN, metodología de referencias y mapeo completo V10.2 → V11 + 113 candidatos) |
| `growth.10xteam.com/data/pricing-v11/editorial-copy.json` | Copy editorial editable ES/EN de la página de precios (hero, planes, 6 paneles de plataforma, expansión, integraciones, correo/consumos, 5 verticales, 7 servicios externos, 6 escenarios, FAQ y cierre) |
| `growth.10xteam.com/scripts/pricing-v11/generate-pricing.mjs` | Generador de `public/propuesta-editorial-v11-{es,en}.html` desde `catalog.json` + `editorial-copy.json` |
| `growth.10xteam.com/scripts/pricing-v11/generate-comparator.mjs` | Generador de `public/propuesta-comparador-v11-{es,en}.html` desde `catalog.json` |
| `growth.10xteam.com/scripts/pricing-v11/audit-v11.mjs` | Validador automático de esquema, unicidad ES/EN, 0 nombres de proveedor/competidores, 0 fondos negros y 0 jerga interna |
| `growth.10xteam.com/scripts/pricing-v11/generate.mjs` | Orquestador de generación + auditoría (`npm run pricing:v11:build`) |
| `growth.10xteam.com/package.json` | Añade scripts `pricing:v11:build` y `pricing:v11:audit` (sin añadir dependencias externas) |

### B. Páginas HTML finales V11 y rutas canónicas
| Archivo | Ruta servida |
|---|---|
| `growth.10xteam.com/public/propuesta-editorial-v11-es.html` | `/pricing-canon` |
| `growth.10xteam.com/public/propuesta-editorial-v11-en.html` | `/pricing-canon?lang=en` |
| `growth.10xteam.com/public/propuesta-comparador-v11-es.html` | `/pricing-canon/comparar` |
| `growth.10xteam.com/public/propuesta-comparador-v11-en.html` | `/pricing-canon/comparar?lang=en` |
| `growth.10xteam.com/src/app/pricing-canon/route.ts` | Sirve Precios V11 ES/EN inyectando modal Early Access compartido |
| `growth.10xteam.com/src/app/pricing-canon/comparar/route.ts` | Sirve Comparador V11 ES/EN inyectando modal Early Access compartido |

### C. Selección de planes, Early Access y Wizard
| Archivo | Cambio realizado |
|---|---|
| `growth.10xteam.com/src/app/growth-site/early-access.ts` | Contador honesto (elimina estimación simulada), soporte neutral vs plan explícito (`growth`, `scale`, `multi`), limpieza de `sessionStorage` cuando se abre desde CTA neutral y píldora «Por definir» |
| `growth.10xteam.com/src/app/api/waitlist/route.ts` | Persiste `plan_intent` (`neutral`, `growth`, `scale`, `multi`) y `selected_plan` cuando es explícito; devuelve `nextUrl` hacia `/wizard/step/1` |
| `growth.10xteam.com/src/types/wizard.types.ts` | Tipado de `SelectedPlan` en `WizardState` |
| `growth.10xteam.com/src/hooks/useWizard.tsx` | Hidrata plan desde URL o `sessionStorage` y respeta llegada neutral fresca (`?early_access=1` sin `plan`) sin resucitar selecciones anteriores |
| `growth.10xteam.com/src/components/wizard/WizardShell.tsx` | Muestra badge del plan elegido cuando existe selección explícita y conserva el query `?plan=` al avanzar de paso |

### D. Componentes visuales interactivos reutilizables (independientes, no incrustados aún)
| Archivo | Descripción |
|---|---|
| `growth.10xteam.com/public/visual-components/tokens.css` | Tokens Light de marca 10xteam (`#7B5CFF`, `#5238D6`, `#3DDC97`, `#077A4E`) y reglas responsive / `prefers-reduced-motion` |
| `growth.10xteam.com/public/visual-components/ai-network.js` | **B.1 AI Network:** esfera geodésica 3D en Canvas2D con 44 nodos, interacción cursor/táctil/teclado, 6 categorías y fallback SVG estático |
| `growth.10xteam.com/public/visual-components/connected-business.js` | **B.2 Connected Business:** hub SVG editable con diferenciación visual entre conexiones nativas, pendientes de validación y API/acciones premium |
| `growth.10xteam.com/public/visual-components/intelligent-workflow.js` | **B.3 Intelligent Workflow:** pipeline configurable por datos con 3 flujos prearmados, controles Play/Pause/Siguiente y navegación por teclado |
| `growth.10xteam.com/public/visual-components/demo.html` | Página única de demostración local (`/visual-components/demo.html`) con cambio de idioma ES/EN y vista previa de movimiento reducido |
| `growth.10xteam.com/public/visual-components/README.md` | Guía de integración, API de datos, accesibilidad y rendimiento |

---

## 3. Arquitectura del catálogo único y cómo regenerar las páginas

Cada entrada en `data/pricing-v11/catalog.json` separa explícitamente:

- `id`: identificador canónico estable (`V11-F001`..`V11-F200`).
- `commercial_availability`: disponibilidad comercial independiente para `growth` y `scale` usando los 6 estados (`incluido`, `consumo`, `opcional`, `beta`, `pendiente`, `no_incluido`) y etiquetas ES/EN.
- `certification_status`: estado de evidencia técnica interno (`certificado`, `prueba en demo`, `documentación`, `integración propia pendiente`).
- `limits_and_quotas`: condiciones y límites ES/EN.
- `usage_billing`: indicador booleano y categoría de consumo (`whatsapp_and_sms`, `email_volume`, `ai_credits`, `voice_telephony_and_ai`, `premium_workflow_action`, `email_validation`).
- `addons`: bandera de complemento vertical o módulo de expansión (`AI Workforce`, `Commerce Hub`).
- `external_licenses`: separa servicios externos con cotización independiente (`requires_external_quote`) de integraciones con cuenta de terceros (`requires_third_party_account`).
- `integrations`: pertenencia al índice transversal de integraciones (`is_integration`, `group`) sin duplicar filas.
- `content.es` / `content.en`: `name`, `what`, `allows`, `benefit`, `example`, `conditions` y `generic_market_reference`.
- `traceability`: metadatos internos de origen V10.2, candidatos V11 y URLs oficiales (nunca renderizados en HTML público).

### Cómo modificar y regenerar

1. Edita `growth.10xteam.com/data/pricing-v11/catalog.json` (capacidades, estados, traducciones, límites, certificaciones) y/o `growth.10xteam.com/data/pricing-v11/editorial-copy.json` (copy editorial de precios).
2. Ejecuta desde `growth.10xteam.com/`:
   ```bash
   npm run pricing:v11:build
   ```
3. El comando regenera automáticamente los 4 HTML en `public/propuesta-*-v11-{es,en}.html` y corre `scripts/pricing-v11/audit-v11.mjs`. Si aparece un término prohibido, un fondo negro o un duplicado, el proceso falla con exit code `1`.

---

## 4. Qué funciona realmente vs qué es demostración

### Funcionalidad real implementada
- **Rutas canónicas locales:** `/pricing-canon`, `/pricing-canon?lang=en`, `/pricing-canon/comparar`, `/pricing-canon/comparar?lang=en` servidas por Next.js; `/pricing-canon/v10` eliminada (`404`).
- **Generación y auditoría reproducible:** `npm run pricing:v11:build` y `npm run pricing:v11:audit`.
- **Flujo Early Access → `/api/waitlist` → `/wizard/step/1`:**
  - Validación real en servidor (`POST /api/waitlist` devuelve `400` con email inválido antes de escribir en Supabase).
  - Conteo real desde Supabase (`GET /api/waitlist`) con texto honesto cuando el total es `0` (`1,000 lugares disponibles · etapa abierta`).
  - Persistencia de intención neutral (`plan_intent: "neutral"`) o selección explícita (`growth`, `scale`, `multi`) y continuidad real hacia `/wizard/step/1`.
- **Interactividad real en UI:** pestañas de plataforma con teclado, búsqueda sin acentos ES/EN en comparador, filtros de 6 estados, filtro de diferencias, índice transversal de 41 integraciones con salto a fila y paneles `(i)` en cada familia y fila.

### Demostraciones visuales / alcances no ejecutivos
- **Componentes visuales (`public/visual-components/*`):** son estrictamente recursos visuales interactivos reutilizables. **No** ejecutan agentes de IA reales, **no** se conectan a APIs externas ni consumen créditos, y **no** están incrustados en la landing ni en `/pricing-canon`.
- **Pruebas E2E en QA:** durante QA se interceptó `POST /api/waitlist` por CDP para validar la persistencia de payload y redirección al Wizard **sin insertar registros de prueba en Supabase ni enviar correos reales**.
- **Capacidades pendientes de certificación ASTRA:** permanecen marcadas con estado `pendiente` / `beta` / `opcional` en el catálogo y nunca se muestran como certificadas en Founder (`certificado: 0`).

---

## 5. Resultados de pruebas y QA

| Validación | Resultado |
|---|---|
| `npm run pricing:v11:build` (generación + auditoría) | **PASS** — 200 capacidades únicas, 8 familias, 41 integraciones, 4 HTML limpios (0 términos prohibidos, 0 fondos oscuros, 0 cadenas internas visibles) |
| `npx next typegen` & `npx tsc --noEmit` | **PASS** — Exit code `0`, 0 errores TypeScript |
| `npm run build` | **PASS** — Exit code `0`, 31/31 rutas generadas |
| Responsive (360, 390, 430, 768, 1024, 1440 px) | **PASS** — 0 desbordamiento horizontal en `/pricing-canon` ES/EN, `/pricing-canon/comparar` ES/EN y `/visual-components/demo.html` |
| Contraste WCAG AA (estilos computados reales) | **PASS** — Ratios entre **4.92:1** y **19.43:1**; los 6 estados del comparador entre **6.01:1** y **7.70:1**; 0 fondos negros |
| E2E Early Access → Wizard (aislado con mock CDP) | **PASS** — Growth (`badge="growth"`), Scale (`badge="scale"`), Neutral tras Scale (`badge=null`, `plan="neutral"`), servidor `400` con email inválido |
| Regresión Landing Principal (`/` y `/?lang=en`) | **PASS** — 11/11 imágenes cargadas (`0` rotas), calculadora, contador honesto, independientes y responsive 360/390/1440 px intactos; `0` errores de consola |
| Componentes visuales (`/visual-components/demo.html`) | **PASS** — Canvas 3D activo, selección de nodos, estados pendientes honestos en Connected Business, cambio de proceso en Intelligent Workflow, cambio ES/EN, toggle `prefers-reduced-motion` y 0 errores de consola |

---

## 6. Problemas conocidos y pendientes reales

1. **Certificación técnica en Founder (ASTRA):** 0 capacidades marcadas como `certificado`; 104 validadas en DEMO Growth, 94 documentadas y 2 (`AI Connect`) con integración propia pendiente. Cuando ASTRA emita certificación, basta actualizar `certification_status` y `commercial_availability` en `data/pricing-v11/catalog.json` y ejecutar `npm run pricing:v11:build`.
2. **Reglas operativas de cambio de plan (Growth ↔ Scale):** prorrateo y continuidad promocional pendientes de formalización comercial (aclarado en FAQ).
3. **Slots de video en precios:** existen contenedores `data-video-slot` ocultos (`hidden`) listos para demos reales; actualmente 0 botones de reproducción visibles.
4. **Incrustación de componentes visuales:** los 3 recursos de `public/visual-components/` están listos para adopción futura en las páginas que el equipo decida desde GitHub.
5. **Landing principal (`growth.10xteam_website.html`) y provisional (`10x_pricing.html`):** intactas; la migración visual a Light de la landing principal corresponde a una fase posterior.

---

## 7. Archivos descartados de esta entrega (mantenidos localmente fuera del commit)

Los siguientes archivos iterativos/temporales **NO** se incluyen en el commit de PR #16:

- `growth.10xteam.com/public/propuesta-editorial-v9.html` y `propuesta-comparador-v9.html`
- `growth.10xteam.com/public/propuesta-editorial-v10.html`, `propuesta-editorial-v10-en.html`, `propuesta-comparador-v10.html`, `propuesta-comparador-v10-en.html`
- `growth.10xteam.com/public/propuesta-editorial-v10-2-es.html`, `propuesta-editorial-v10-2-en.html`, `propuesta-comparador-v10-2-es.html`, `propuesta-comparador-v10-2-en.html`
- `growth.10xteam.com/public/propuesta-visual-3-secciones.html` y `public/visual-proposal/`
- Cachés `.next/`, capturas temporales de QA y scripts intermedios de iteración en el directorio privado de Antigravity.

---

## 8. Diferencias respecto de `main`

- **Proyectos NO tocados:** `10xteam.com/` (corporativa), `dev.10xteam.com/` (DEV), `ai-team-os/`, `growth.10xteam.com/growth.10xteam_website.html` (landing aprobada) y `growth.10xteam.com/10x_pricing.html` (provisional original).
- **Cambios exclusivos sobre `growth.10xteam.com/`:** catálogo y generadores V11 (`data/pricing-v11/`, `scripts/pricing-v11/`, `package.json`), 4 HTML V11 (`public/propuesta-*-v11-{es,en}.html`), rutas `/pricing-canon` y `/pricing-canon/comparar`, handoff neutral/explícito en Early Access + `/api/waitlist` + Wizard, componentes visuales reutilizables (`public/visual-components/`), y este documento `HANDOFF-V11.md` (más el commit previo `53b7311` ya existente en la rama del banco V7).
