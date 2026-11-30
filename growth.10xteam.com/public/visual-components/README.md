# 10xteam Growth OS — Componentes Visuales Interactivos Reutilizables

Tres módulos ES independientes, sin dependencias externas pesadas ni llamadas de red, diseñados en el sistema visual **10xteam Light** (`#7B5CFF`, `#5238D6`, `#3DDC97`, `#077A4E`, fondos luminosos `#FFFFFF` / `#F5F7FA`).

> **Importante:** Estos componentes son exclusivamente recursos visuales/demostrativos reutilizables. No ejecutan agentes de IA reales, no realizan llamadas a APIs externas, no consumen créditos y no están incrustados todavía en la landing principal ni en `/pricing-canon`.

## Archivos incluidos

| Archivo | Propósito |
|---|---|
| `tokens.css` | Variables de marca 10xteam Light, estilos compartidos, responsive y soporte `@media (prefers-reduced-motion: reduce)` |
| `ai-network.js` | **B.1 AI Network** — Esfera 3D proyectada en Canvas2D con 44 nodos geodésicos, respuesta al cursor y arrastre táctil, selección por teclado/clic de 6 categorías (Ventas, Atención, Marketing, Operaciones, Análisis, Automatización) y fallback SVG estático |
| `connected-business.js` | **B.2 Connected Business** — Hub SVG interactivo con `10xteam Growth OS` al centro, pulsos animados, filtros por tipo y diferenciación visual entre conexiones **nativas** (línea sólida), **por validar** (línea discontinua, sin pulsos activos) y **API / acciones premium** (línea punteada) |
| `intelligent-workflow.js` | **B.3 Intelligent Workflow** — Pipeline visual configurable por datos (incluye 3 procesos listos para alternar: *Comercial principal*, *Agenda y asistencia*, *Onboarding y retención*), controles Play/Pause/Siguiente y navegación con flechas |
| `demo.html` | Página única de demostración local (`/visual-components/demo.html`) con selector ES/EN y vista previa de movimiento reducido |

## Vista previa local

Con `npm run dev` en `growth.10xteam.com`:
- ES: `http://localhost:3000/visual-components/demo.html`
- EN: `http://localhost:3000/visual-components/demo.html?lang=en`

## Integración en HTML estático, Next.js o Astro

```html
<link rel="stylesheet" href="/visual-components/tokens.css" />
<div id="mount-ai"></div>
<script type="module">
  import { createAINetwork, DEFAULT_AI_NETWORK_DATA } from "/visual-components/ai-network.js";

  const instance = createAINetwork(document.getElementById("mount-ai"), {
    lang: "es", // "es" | "en"
    initialNode: "ventas",
    data: DEFAULT_AI_NETWORK_DATA, // opcional: pasa tu propio objeto JSON editable
  });

  // API de control en tiempo real:
  // instance.setLang("en");
  // instance.setReducedMotion(true);
  // instance.destroy(); // limpia observers y timers al desmontar (React useEffect cleanup)
</script>
```

En React / Next.js (`"use client"`), invoca `createAINetwork`, `createConnectedBusiness` o `createIntelligentWorkflow` dentro de un `useEffect` sobre un `ref.current` y devuelve `() => instance.destroy()`.

## Garantías de rendimiento y accesibilidad

- **Pausa automática fuera de pantalla:** cada componente usa `IntersectionObserver` y `visibilitychange` para detener `requestAnimationFrame` / `setInterval` cuando no es visible.
- **`prefers-reduced-motion`:** respeta la preferencia del sistema operativo y ofrece `setReducedMotion(true)` para congelar el movimiento conservando la interactividad completa.
- **Teclado, mouse y táctil:** controles `role="tablist"` / `role="button"` con `ArrowLeft`/`ArrowRight`, `Enter`/`Space`, y gestos de arrastre táctil sin bloquear el scroll vertical (`touch-action: pan-y`).
