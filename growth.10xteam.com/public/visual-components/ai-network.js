/**
 * 10xteam Growth OS — B.1 AI Network (Reusable Luminous 3D Neural Sphere)
 * Zero external dependencies. Canvas2D 3D perspective sphere + accessible keyboard/button controls + static SVG fallback.
 * Respects prefers-reduced-motion and pauses automatically off-screen via IntersectionObserver.
 */

export const DEFAULT_AI_NETWORK_DATA = {
  es: {
    eyebrow: "AI Network · Red de inteligencia operativa",
    title: "Agentes especializados conectados sobre tus datos comerciales.",
    hint: "Mueve el cursor, arrastra o selecciona una categoría",
    hintReduced: "Vista estática (movimiento reducido activo) · selecciona una categoría",
    disclaimer:
      "Demostración visual interactiva. No ejecuta agentes reales, no envía datos externos ni consume créditos de IA. Las capacidades de AI Workforce y módulos avanzados están sujetas a configuración y certificación.",
    nodes: [
      {
        id: "ventas",
        label: "Ventas",
        color: "#5238D6",
        role: "Calificación y avance de oportunidades",
        summary: "Analiza consultas entrantes, valida criterios de calificación y sugiere el siguiente paso comercial dentro del CRM.",
        points: [
          "Resume historial de conversaciones antes de cada llamada",
          "Clasifica intención de compra y actualiza campos del contacto",
          "Escala oportunidades prioritarias al asesor asignado"
        ],
        guardrail: "Control humano: el equipo aprueba propuestas y cambios críticos de cierre."
      },
      {
        id: "atencion",
        label: "Atención",
        color: "#077A4E",
        role: "Respuestas 24/7 basadas en tu conocimiento",
        summary: "Atiende preguntas frecuentes por chat o voz utilizando únicamente la base de conocimiento autorizada por tu negocio.",
        points: [
          "Responde horarios, cobertura y requisitos al instante",
          "Agenda o reprograma citas respetando tu calendario",
          "Transfiere a una persona ante consultas sensibles o urgentes"
        ],
        guardrail: "Consumo medido de IA; sin respuestas inventadas fuera de tu documentación."
      },
      {
        id: "marketing",
        label: "Marketing",
        color: "#6D4AFF",
        role: "Segmentación y borradores con tu tono de marca",
        summary: "Acelera la creación de variantes de correos, publicaciones y respuestas a reseñas manteniendo revisión humana.",
        points: [
          "Propone variantes de asunto para pruebas A/B de correo",
          "Genera borradores de contenido alineados a tu marca",
          "Asiste en respuestas oportunas a reseñas verificadas"
        ],
        guardrail: "Revisión humana previa antes de publicar o enviar campañas."
      },
      {
        id: "operaciones",
        label: "Operaciones",
        color: "#0F766E",
        role: "Coordinación entre ventas y entrega",
        summary: "Conecta cierres comerciales con tareas internas, documentación y seguimiento posventa sin recapturas.",
        points: [
          "Crea checklists y tareas de bienvenida al confirmarse un pago",
          "Envía alertas internas estructuradas a tu equipo",
          "Centraliza bitácora de acciones y estados por cliente"
        ],
        guardrail: "Permisos acotados por rol y bitácora consultable."
      },
      {
        id: "analisis",
        label: "Análisis",
        color: "#3730A3",
        role: "Lectura clara de embudos y señales",
        summary: "Ayuda a detectar cuellos de botella por etapa, velocidad de respuesta y rendimiento por canal de captación.",
        points: [
          "Destaca oportunidades estancadas para seguimiento oportuno",
          "Agrupa señales de interacción (engagement scoring)",
          "Complementa tableros nativos de atribución y conversión"
        ],
        guardrail: "Basado exclusivamente en datos reales registrados en tu espacio."
      },
      {
        id: "automatizacion",
        label: "Automatización",
        color: "#047857",
        role: "Orquestación con workflows y reglas claras",
        summary: "Combina flujos deterministas (disparadores, esperas y condiciones) con pasos asistidos por IA donde aportan valor.",
        points: [
          "Modo de prueba controlado antes de activar con clientes",
          "Disparadores por fechas clave, formularios o eventos CRM",
          "Conexión con webhooks y acciones autorizadas"
        ],
        guardrail: "Límites de consumo transparentes y apagado inmediato sin afectar contactos."
      }
    ]
  },
  en: {
    eyebrow: "AI Network · Operational intelligence mesh",
    title: "Specialized AI agents connected over your commercial data.",
    hint: "Move pointer, drag, or pick a category",
    hintReduced: "Static view (reduced motion active) · pick a category",
    disclaimer:
      "Interactive visual demonstration only. Runs zero live agents, sends no external data, and consumes no AI credits. AI Workforce and advanced modules remain subject to setup and certification.",
    nodes: [
      {
        id: "ventas",
        label: "Sales",
        color: "#5238D6",
        role: "Lead qualification & pipeline momentum",
        summary: "Reviews inbound inquiries, checks qualification criteria, and recommends the next commercial action inside your CRM.",
        points: [
          "Summarizes conversation history ahead of discovery calls",
          "Tags buying intent and updates structured contact fields",
          "Escalates high-priority opportunities to the assigned rep"
        ],
        guardrail: "Human-in-the-loop: reps approve proposals and critical stage changes."
      },
      {
        id: "atencion",
        label: "Support",
        color: "#077A4E",
        role: "24/7 answers grounded in your knowledge base",
        summary: "Handles routine chat and voice questions strictly from documentation approved by your business.",
        points: [
          "Answers hours, service scope, and FAQs immediately",
          "Books or reschedules meetings against live calendar availability",
          "Hands off sensitive or urgent cases to a human specialist"
        ],
        guardrail: "Metered AI usage; stays grounded in authorized business sources."
      },
      {
        id: "marketing",
        label: "Marketing",
        color: "#6D4AFF",
        role: "Segmentation & on-brand copy drafts",
        summary: "Speeds up email variants, social drafts, and review responses while preserving human review.",
        points: [
          "Suggests subject-line variants for email A/B testing",
          "Drafts campaign copy aligned with your brand tone",
          "Assists with timely replies to verified customer reviews"
        ],
        guardrail: "Human review before publishing or sending campaigns."
      },
      {
        id: "operaciones",
        label: "Operations",
        color: "#0F766E",
        role: "Handoff from closed deal to delivery",
        summary: "Connects confirmed sales to onboarding tasks, documentation, and post-sale follow-up without re-entry.",
        points: [
          "Creates onboarding checklists and tasks once payment clears",
          "Posts structured internal alerts to your delivery team",
          "Maintains an auditable log of actions per customer"
        ],
        guardrail: "Role-scoped permissions and inspectable execution logs."
      },
      {
        id: "analisis",
        label: "Analytics",
        color: "#3730A3",
        role: "Clear visibility into funnels & signals",
        summary: "Surfaces stage bottlenecks, response-speed trends, and acquisition performance across channels.",
        points: [
          "Flags stalled opportunities for timely rep outreach",
          "Combines transparent engagement-scoring signals",
          "Complements native attribution and conversion dashboards"
        ],
        guardrail: "Grounded strictly in actual records inside your workspace."
      },
      {
        id: "automatizacion",
        label: "Automation",
        color: "#047857",
        role: "Workflow orchestration with clear guardrails",
        summary: "Pairs reliable rule-based workflows (triggers, waits, branches) with targeted AI steps where they add value.",
        points: [
          "Controlled test mode before going live with customers",
          "Triggers on key dates, forms, or CRM stage updates",
          "Connects with authorized webhooks and ecosystem actions"
        ],
        guardrail: "Transparent usage caps and instant pause without harming contacts."
      }
    ]
  }
};

function esc(s = "") {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildFibonacciSphere(totalCount) {
  const pts = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < totalCount; i++) {
    const y = 1 - (i / (totalCount - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      primaryIndex: -1,
    });
  }
  return pts;
}

export function createAINetwork(container, options = {}) {
  const state = {
    lang: options.lang === "en" ? "en" : "es",
    data: options.data || DEFAULT_AI_NETWORK_DATA,
    selectedId: options.initialNode || "ventas",
    forceReducedMotion: Boolean(options.reducedMotion),
    rotX: 0.22,
    rotY: 0.35,
    targetRotX: null,
    targetRotY: null,
    velX: 0.0007,
    velY: 0.0032,
    pointerX: 0,
    pointerY: 0,
    dragging: false,
    lastDragX: 0,
    lastDragY: 0,
    inView: true,
    rafId: null,
    projectedPrimaries: [],
  };

  const mediaReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const isReduced = () => state.forceReducedMotion || Boolean(mediaReduced && mediaReduced.matches);

  // Build 38 ambient lattice points + 6 primary feature nodes evenly spaced on the sphere
  const spherePts = buildFibonacciSphere(44);
  const primaryIndices = [4, 11, 18, 25, 32, 39];
  primaryIndices.forEach((ptIdx, i) => {
    spherePts[ptIdx].primaryIndex = i;
  });

  // Precompute neighbor edges (clean geodesic mesh)
  const edges = [];
  for (let i = 0; i < spherePts.length; i++) {
    for (let j = i + 1; j < spherePts.length; j++) {
      const dx = spherePts[i].x - spherePts[j].x;
      const dy = spherePts[i].y - spherePts[j].y;
      const dz = spherePts[i].z - spherePts[j].z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.72) {
        edges.push({ a: i, b: j, phase: (i * 0.37 + j * 0.19) % 1 });
      }
    }
  }

  let canvas = null;
  let ctx = null;
  let observer = null;

  function currentCopy() {
    return state.data[state.lang] || state.data.es;
  }

  function focusNodeOnSphere(nodeIndex) {
    const pt = spherePts[primaryIndices[nodeIndex]];
    if (!pt) return;
    // Rotate sphere gently so selected primary node faces the viewer (+Z)
    state.targetRotY = -Math.atan2(pt.x, pt.z);
    state.targetRotX = Math.asin(Math.max(-0.85, Math.min(0.85, pt.y))) * 0.7;
  }

  function renderDom() {
    const c = currentCopy();
    const activeNode = c.nodes.find((n) => n.id === state.selectedId) || c.nodes[0];

    container.innerHTML = `
      <div class="tx-vc-shell">
        <div class="tx-ainet-grid">
          <div class="tx-ainet-stage" data-ainet-stage>
            <canvas class="tx-ainet-canvas" aria-label="${esc(c.title)}"></canvas>
            <span class="tx-ainet-hint" data-ainet-hint>${esc(isReduced() ? c.hintReduced : c.hint)}</span>
          </div>
          <div class="tx-ainet-side">
            <div>
              <div class="tx-vc-eyebrow">${esc(c.eyebrow)}</div>
              <h3 style="font-size:clamp(21px,2.4vw,26px);line-height:1.18;">${esc(c.title)}</h3>
            </div>
            <div class="tx-ainet-pills" role="tablist" aria-label="${esc(c.eyebrow)}">
              ${c.nodes
                .map(
                  (n) => `
                  <button type="button" class="tx-vc-pill" role="tab" aria-selected="${n.id === activeNode.id ? "true" : "false"}" data-ainet-node="${esc(n.id)}">
                    <span style="width:8px;height:8px;border-radius:99px;background:${esc(n.color)};display:inline-block;"></span>
                    ${esc(n.label)}
                  </button>`
                )
                .join("")}
            </div>
            <div class="tx-ainet-card" role="tabpanel" data-ainet-panel>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span class="tx-vc-badge is-native">${esc(activeNode.label)}</span>
                <span style="font-size:12px;font-weight:600;color:var(--tx-muted);">${esc(activeNode.role)}</span>
              </div>
              <h4>${esc(activeNode.role)}</h4>
              <p style="font-size:14px;">${esc(activeNode.summary)}</p>
              <ul class="tx-ainet-list">
                ${activeNode.points.map((p) => `<li>${esc(p)}</li>`).join("")}
              </ul>
              <p style="font-size:12.5px;font-weight:600;color:var(--tx-green-cta);margin-top:4px;">${esc(activeNode.guardrail)}</p>
            </div>
          </div>
        </div>
        <div class="tx-vc-disclaimer">${esc(c.disclaimer)}</div>
      </div>
    `;

    canvas = container.querySelector(".tx-ainet-canvas");
    ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;

    if (!ctx) {
      // Static accessible SVG fallback when Canvas2D is unavailable
      const stage = container.querySelector("[data-ainet-stage]");
      stage.innerHTML = `<svg viewBox="0 0 360 360" width="100%" height="100%" role="img" aria-label="${esc(c.title)}">
        <circle cx="180" cy="180" r="126" fill="#F8F7FF" stroke="#D4C8FF" stroke-width="1.5"/>
        <ellipse cx="180" cy="180" rx="126" ry="52" fill="none" stroke="#D4C8FF" stroke-width="1.2"/>
        <ellipse cx="180" cy="180" rx="52" ry="126" fill="none" stroke="#B2E6CE" stroke-width="1.2"/>
        <circle cx="180" cy="180" r="10" fill="#5238D6"/>
      </svg>`;
    } else {
      bindCanvasEvents();
      resizeCanvas();
      drawFrame(performance.now());
    }

    container.querySelectorAll("[data-ainet-node]").forEach((btn, idx) => {
      btn.addEventListener("click", () => selectNode(btn.getAttribute("data-ainet-node"), idx));
      btn.addEventListener("keydown", (e) => {
        const all = Array.from(container.querySelectorAll("[data-ainet-node]"));
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          const next = all[(idx + 1) % all.length];
          next.focus();
          selectNode(next.getAttribute("data-ainet-node"), (idx + 1) % all.length);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          const prev = all[(idx - 1 + all.length) % all.length];
          prev.focus();
          selectNode(prev.getAttribute("data-ainet-node"), (idx - 1 + all.length) % all.length);
        }
      });
    });
  }

  function selectNode(id, idx) {
    state.selectedId = id;
    const c = currentCopy();
    const activeNode = c.nodes.find((n) => n.id === id) || c.nodes[0];
    const resolvedIdx = typeof idx === "number" ? idx : c.nodes.findIndex((n) => n.id === activeNode.id);
    focusNodeOnSphere(resolvedIdx);

    container.querySelectorAll("[data-ainet-node]").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.getAttribute("data-ainet-node") === activeNode.id ? "true" : "false");
    });
    const panel = container.querySelector("[data-ainet-panel]");
    if (panel) {
      panel.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <span class="tx-vc-badge is-native">${esc(activeNode.label)}</span>
          <span style="font-size:12px;font-weight:600;color:var(--tx-muted);">${esc(activeNode.role)}</span>
        </div>
        <h4>${esc(activeNode.role)}</h4>
        <p style="font-size:14px;">${esc(activeNode.summary)}</p>
        <ul class="tx-ainet-list">
          ${activeNode.points.map((p) => `<li>${esc(p)}</li>`).join("")}
        </ul>
        <p style="font-size:12.5px;font-weight:600;color:var(--tx-green-cta);margin-top:4px;">${esc(activeNode.guardrail)}</p>
      `;
    }
    if (isReduced() && ctx) {
      if (state.targetRotY !== null) state.rotY = state.targetRotY;
      if (state.targetRotX !== null) state.rotX = state.targetRotX;
      drawFrame(performance.now());
    }
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
  }

  function bindCanvasEvents() {
    if (!canvas) return;
    const onPointerDown = (e) => {
      state.dragging = true;
      state.targetRotX = null;
      state.targetRotY = null;
      state.lastDragX = e.clientX;
      state.lastDragY = e.clientY;
    };
    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      state.pointerX = nx;
      state.pointerY = ny;
      if (state.dragging) {
        const dx = e.clientX - state.lastDragX;
        const dy = e.clientY - state.lastDragY;
        state.rotY += dx * 0.009;
        state.rotX = Math.max(-1.2, Math.min(1.2, state.rotX + dy * 0.009));
        state.lastDragX = e.clientX;
        state.lastDragY = e.clientY;
        if (isReduced()) drawFrame(performance.now());
      }
    };
    const onPointerUp = (e) => {
      const wasClick = state.dragging && Math.hypot(e.clientX - state.lastDragX, e.clientY - state.lastDragY) < 6;
      state.dragging = false;
      if (wasClick) {
        const rect = canvas.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        for (const p of state.projectedPrimaries) {
          if (Math.hypot(cx - p.sx, cy - p.sy) < 26) {
            selectNode(p.node.id, p.idx);
            break;
          }
        }
      }
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", () => {
      state.pointerX = 0;
      state.pointerY = 0;
    });
  }

  function drawFrame(now) {
    if (!ctx || !canvas) return;
    resizeCanvas();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.36;
    const c = currentCopy();

    // Soft luminous orbital rings
    ctx.save();
    const halo = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius * 1.28);
    halo.addColorStop(0, "rgba(123, 92, 255, 0.12)");
    halo.addColorStop(0.58, "rgba(61, 220, 151, 0.07)");
    halo.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(123, 92, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.07, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Project 3D coordinates
    const cosY = Math.cos(state.rotY);
    const sinY = Math.sin(state.rotY);
    const cosX = Math.cos(state.rotX);
    const sinX = Math.sin(state.rotX);

    const proj = spherePts.map((pt, i) => {
      const x1 = pt.x * cosY - pt.z * sinY;
      const z1 = pt.x * sinY + pt.z * cosY;
      const y2 = pt.y * cosX - z1 * sinX;
      const z2 = pt.y * sinX + z1 * cosX;
      const scale = 2.6 / (2.6 - z2);
      return {
        i,
        sx: cx + x1 * radius * scale * 0.74,
        sy: cy + y2 * radius * scale * 0.74,
        z: z2,
        scale,
        primaryIndex: pt.primaryIndex,
      };
    });

    // Draw geodesic filaments + travelling light pulses
    const t = (now || 0) * 0.00045;
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k];
      const a = proj[e.a];
      const b = proj[e.b];
      const depth = (a.z + b.z) * 0.5;
      const alpha = Math.max(0.06, Math.min(0.42, (depth + 1.2) * 0.19));
      const isHighlight = a.primaryIndex >= 0 || b.primaryIndex >= 0;
      ctx.strokeStyle = isHighlight
        ? `rgba(82, 56, 214, ${(alpha * 1.35).toFixed(3)})`
        : `rgba(123, 92, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = isHighlight ? 1.25 : 0.85;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();

      // Subtle travelling data pulse on selected edges (when motion enabled)
      if (!isReduced() && k % 4 === 0 && depth > -0.2) {
        const p = (t + e.phase) % 1;
        const px = a.sx + (b.sx - a.sx) * p;
        const py = a.sy + (b.sy - a.sy) * p;
        ctx.fillStyle = k % 8 === 0 ? "rgba(7, 122, 78, 0.72)" : "rgba(82, 56, 214, 0.72)";
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Depth-sort nodes back-to-front
    const sorted = [...proj].sort((a, b) => a.z - b.z);
    const primaries = [];

    for (const p of sorted) {
      const depthNorm = (p.z + 1) * 0.5;
      if (p.primaryIndex >= 0) {
        const node = c.nodes[p.primaryIndex];
        const isSelected = node && node.id === state.selectedId;
        const r = (isSelected ? 10.5 : 7.5) * (0.78 + depthNorm * 0.35);

        // Soft outer ring
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r + (isSelected ? 7 : 4), 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "rgba(82, 56, 214, 0.18)" : "rgba(61, 220, 151, 0.18)";
        ctx.fill();

        // Crisp core node
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#5238D6" : node ? node.color : "#077A4E";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();

        // Crisp floating label pill for front-facing or selected primary nodes
        if (node && (p.z > -0.15 || isSelected)) {
          ctx.font = `${isSelected ? "700" : "600"} 12px Inter, sans-serif`;
          const textW = ctx.measureText(node.label).width;
          const padX = 8;
          const boxW = textW + padX * 2;
          const boxH = 22;
          const lx = Math.max(8, Math.min(w - boxW - 8, p.sx - boxW / 2));
          const ly = Math.max(8, p.sy - r - boxH - 6);
          ctx.fillStyle = isSelected ? "#5238D6" : "rgba(255, 255, 255, 0.94)";
          ctx.strokeStyle = isSelected ? "#5238D6" : "#D4C8FF";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(lx, ly, boxW, boxH, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isSelected ? "#FFFFFF" : "#0B0D12";
          ctx.textBaseline = "middle";
          ctx.fillText(node.label, lx + padX, ly + boxH / 2 + 0.5);
        }
        primaries.push({ sx: p.sx, sy: p.sy, node, idx: p.primaryIndex });
      } else {
        const r = 2.1 + depthNorm * 2.2;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = p.i % 3 === 0
          ? `rgba(7, 122, 78, ${(0.22 + depthNorm * 0.55).toFixed(2)})`
          : `rgba(123, 92, 255, ${(0.22 + depthNorm * 0.58).toFixed(2)})`;
        ctx.fill();
      }
    }

    state.projectedPrimaries = primaries;
  }

  function tick(now) {
    if (!state.inView || document.hidden || isReduced()) {
      state.rafId = null;
      return;
    }
    if (!state.dragging) {
      if (state.targetRotY !== null && state.targetRotX !== null) {
        const dy = state.targetRotY - state.rotY;
        const dx = state.targetRotX - state.rotX;
        state.rotY += dy * 0.08;
        state.rotX += dx * 0.08;
        if (Math.abs(dy) < 0.015 && Math.abs(dx) < 0.015) {
          state.targetRotY = null;
          state.targetRotX = null;
        }
      } else {
        state.rotY += state.velY + state.pointerX * 0.008;
        state.rotX = Math.max(-0.9, Math.min(0.9, state.rotX + state.pointerY * 0.004 + (0.22 - state.rotX) * 0.01));
      }
    }
    drawFrame(now);
    state.rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (isReduced()) {
      drawFrame(performance.now());
      return;
    }
    if (!state.rafId && state.inView && !document.hidden) {
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  const onVisibility = () => (document.hidden ? stopLoop() : startLoop());
  document.addEventListener("visibilitychange", onVisibility);

  renderDom();
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        state.inView = Boolean(entries[0]?.isIntersecting);
        if (state.inView) startLoop();
        else stopLoop();
      },
      { threshold: 0.08 }
    );
    observer.observe(container);
  }
  startLoop();

  return {
    setLang(lang) {
      state.lang = lang === "en" ? "en" : "es";
      renderDom();
      startLoop();
    },
    setReducedMotion(flag) {
      state.forceReducedMotion = Boolean(flag);
      const hint = container.querySelector("[data-ainet-hint]");
      if (hint) hint.textContent = isReduced() ? currentCopy().hintReduced : currentCopy().hint;
      if (isReduced()) {
        stopLoop();
        drawFrame(performance.now());
      } else {
        startLoop();
      }
    },
    selectNode,
    destroy() {
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibility);
      if (observer) observer.disconnect();
    },
  };
}
