/**
 * 10xteam Growth OS — B.2 Connected Business (Reusable SVG Ecosystem Hub)
 * Pure SVG + JS, zero dependencies, fully configurable via JSON data.
 * Visually differentiates Native, Pending-Validation External, and Custom/API connections.
 * Never presents pending-certification integrations as active.
 */

export const DEFAULT_CONNECTED_BUSINESS_DATA = {
  es: {
    eyebrow: "Connected Business · Ecosistema conectado",
    title: "10xteam en el centro de tus herramientas actuales.",
    filters: {
      all: "Todas",
      native: "Conexión nativa",
      pending: "Por validar",
      custom: "API y personalizadas",
    },
    legend: {
      native: "Conexión nativa / compatible",
      pending: "Sujeta a validación o país",
      custom: "Acción premium / API y Webhooks",
    },
    disclaimer:
      "Las herramientas externas se muestran únicamente como compatibilidad técnica. Toda conexión requiere cuenta propia, permisos y configuración; los nodos marcados «Por validar» permanecen sujetos a certificación o disponibilidad por país.",
    centerLabel: "10xteam",
    centerSub: "Growth OS",
    nodes: [
      {
        id: "gcal",
        label: "Google Calendar",
        short: "GCal",
        kind: "native",
        statusLabel: "Compatible · configuración",
        direction: "Bidireccional",
        exampleTitle: "Agenda sincronizada sin empalmes",
        flow: "Cita reservada en tu web → evento en Google Calendar → bloqueo automático de horarios ocupados.",
        note: "Conexión por usuario sujeta a cuenta Google y permisos de calendario."
      },
      {
        id: "zoom",
        label: "Zoom",
        short: "Zoom",
        kind: "native",
        statusLabel: "Compatible · configuración",
        direction: "10xteam → Zoom",
        exampleTitle: "Enlace de videollamada generado al reservar",
        flow: "Prospecto confirma cita → sala única de Zoom → enlace enviado en confirmación y recordatorios.",
        note: "Requiere cuenta Zoom propia; duración sujeta a tu plan en Zoom."
      },
      {
        id: "gmail",
        label: "Gmail / Outlook",
        short: "Mail",
        kind: "native",
        statusLabel: "Compatible · 1-a-1",
        direction: "Bidireccional",
        exampleTitle: "Hilos comerciales 1-a-1 dentro del CRM",
        flow: "Asesor responde desde Gmail u Outlook → conversación registrada automáticamente en la oportunidad.",
        note: "Para correo individual 1-a-1 (no sustituye correo masivo)."
      },
      {
        id: "whatsapp",
        label: "WhatsApp Business",
        short: "WA",
        kind: "native",
        statusLabel: "Habilitación fija incl.",
        direction: "Bidireccional",
        exampleTitle: "Bandeja unificada con seguimiento automático",
        flow: "Cliente escribe por WhatsApp → entra a bandeja compartida → asignación y recordatorios.",
        note: "Habilitación fija incluida en ambos planes; mensajes se cobran por consumo."
      },
      {
        id: "stripe",
        label: "Stripe",
        short: "Stripe",
        kind: "native",
        statusLabel: "Compatible · pasarela",
        direction: "Stripe ↔ 10xteam",
        exampleTitle: "Cobro confirmado que dispara bienvenida",
        flow: "Pago completado en enlace Stripe → actualización en CRM → envío automático de recibo y accesos.",
        note: "Requiere cuenta Stripe propia; comisiones del procesador aparte."
      },
      {
        id: "mpago",
        label: "Mercado Pago",
        short: "MP MX",
        kind: "pending",
        statusLabel: "Por validar MX",
        direction: "Pasarela local",
        exampleTitle: "Cobros locales en México (en validación)",
        flow: "Pago local confirmado → registro en ficha del cliente → activación de seguimiento posventa.",
        note: "Sujeto a validación de alcance en México, cuenta propia y comisiones."
      },
      {
        id: "accounting",
        label: "QuickBooks / Xero",
        short: "Contab.",
        kind: "pending",
        statusLabel: "Por validar",
        direction: "10xteam → Contabilidad",
        exampleTitle: "Sincronización de facturas internas compatibles",
        flow: "Factura interna emitida → referencia sincronizada con contabilidad sin recaptura manual.",
        note: "Por validar según país y versión; no sustituye timbrado CFDI en México."
      },
      {
        id: "extstore",
        label: "Tiendas externas",
        short: "Tienda",
        kind: "pending",
        statusLabel: "Commerce Hub · pendiente",
        direction: "Tienda → 10xteam",
        exampleTitle: "Catálogo y pedidos hacia el CRM (pendiente certificación)",
        flow: "Nuevo pedido en tienda compatible → perfil actualizado en CRM → secuencia poscompra.",
        note: "Conectores de Commerce Hub sujetos a certificación técnica."
      },
      {
        id: "slack_sheets",
        label: "Slack / Sheets",
        short: "Ops",
        kind: "custom",
        statusLabel: "Acción premium por uso",
        direction: "Workflow → Equipo",
        exampleTitle: "Avisos internos y bitácoras compartidas",
        flow: "Lead prioritario o cierre ganado → alerta en Slack y fila registrada en Google Sheets.",
        note: "Acciones premium medidas por ejecución (no consumo ilimitado)."
      },
      {
        id: "webhooks",
        label: "API y Webhooks",
        short: "API",
        kind: "custom",
        statusLabel: "Personalizada / premium",
        direction: "Bidireccional",
        exampleTitle: "Conexión con tu ERP o sistema propio",
        flow: "Evento en sistema propio → webhook entrante a 10xteam → encuesta o actualización CRM.",
        note: "Webhooks medidos como acción premium; desarrollo externo aparte."
      }
    ]
  },
  en: {
    eyebrow: "Connected Business · Connected ecosystem",
    title: "10xteam at the center of your existing business stack.",
    filters: {
      all: "All",
      native: "Native connection",
      pending: "Pending validation",
      custom: "API & custom",
    },
    legend: {
      native: "Native / compatible connection",
      pending: "Pending validation or country-dependent",
      custom: "Premium action / API & Webhooks",
    },
    disclaimer:
      "External tools are shown strictly to illustrate technical compatibility. Every integration requires your own account, permissions, and setup; nodes labeled 'Pending' remain subject to certification or country eligibility.",
    centerLabel: "10xteam",
    centerSub: "Growth OS",
    nodes: [
      {
        id: "gcal",
        label: "Google Calendar",
        short: "GCal",
        kind: "native",
        statusLabel: "Compatible · setup",
        direction: "Two-way",
        exampleTitle: "Overlap-free team scheduling",
        flow: "Website booking confirmed → event added in Google Calendar → busy slots auto-blocked.",
        note: "Per-user connection subject to Google account permissions."
      },
      {
        id: "zoom",
        label: "Zoom",
        short: "Zoom",
        kind: "native",
        statusLabel: "Compatible · setup",
        direction: "10xteam → Zoom",
        exampleTitle: "Automatic meeting link on booking",
        flow: "Prospect picks a time → unique Zoom link created → inserted into confirmations & reminders.",
        note: "Requires your own Zoom account; call length depends on your Zoom tier."
      },
      {
        id: "gmail",
        label: "Gmail / Outlook",
        short: "Mail",
        kind: "native",
        statusLabel: "Compatible · 1-to-1",
        direction: "Two-way",
        exampleTitle: "1-to-1 email threads logged on deals",
        flow: "Rep replies from Gmail or Outlook → full thread logs automatically inside the CRM record.",
        note: "Designed for 1-to-1 email (separate from bulk campaigns)."
      },
      {
        id: "whatsapp",
        label: "WhatsApp Business",
        short: "WA",
        kind: "native",
        statusLabel: "Fixed enablement incl.",
        direction: "Two-way",
        exampleTitle: "Unified team inbox with follow-up",
        flow: "Customer messages on WhatsApp → lands in shared inbox → routed with automated reminders.",
        note: "Fixed enablement included in both plans; message usage billed separately."
      },
      {
        id: "stripe",
        label: "Stripe",
        short: "Stripe",
        kind: "native",
        statusLabel: "Compatible · gateway",
        direction: "Stripe ↔ 10xteam",
        exampleTitle: "Confirmed payment triggers onboarding",
        flow: "Payment succeeds via Stripe link → CRM updates deal → receipt & welcome sequence sent.",
        note: "Requires your own Stripe account; processing fees separate."
      },
      {
        id: "mpago",
        label: "Mercado Pago",
        short: "MP MX",
        kind: "pending",
        statusLabel: "Pending MX validation",
        direction: "Local gateway",
        exampleTitle: "Local collections in Mexico (under validation)",
        flow: "Local payment confirmed → customer record updated → post-sale workflow triggered.",
        note: "Subject to Mexico scope validation, own account, and processor fees."
      },
      {
        id: "accounting",
        label: "QuickBooks / Xero",
        short: "Acctg.",
        kind: "pending",
        statusLabel: "Pending validation",
        direction: "10xteam → Accounting",
        exampleTitle: "Compatible internal invoice sync",
        flow: "Internal invoice created → synced to accounting workspace without duplicate data entry.",
        note: "Pending country/tier validation; does not replace local tax invoicing."
      },
      {
        id: "extstore",
        label: "External Stores",
        short: "Store",
        kind: "pending",
        statusLabel: "Commerce Hub · pending",
        direction: "Store → 10xteam",
        exampleTitle: "Catalog & order sync to CRM (pending certification)",
        flow: "Order placed on compatible external store → buyer logged in CRM → repeat-order sequence.",
        note: "Commerce Hub connectors subject to technical certification."
      },
      {
        id: "slack_sheets",
        label: "Slack / Sheets",
        short: "Ops",
        kind: "custom",
        statusLabel: "Per-execution action",
        direction: "Workflow → Team",
        exampleTitle: "Internal alerts & shared tracking sheets",
        flow: "High-intent lead or won deal → alert posted to Slack and row appended to Google Sheets.",
        note: "Premium workflow actions billed per execution (not unlimited)."
      },
      {
        id: "webhooks",
        label: "API & Webhooks",
        short: "API",
        kind: "custom",
        statusLabel: "Custom / premium",
        direction: "Two-way",
        exampleTitle: "Connect your ERP or proprietary app",
        flow: "External system fires event → inbound webhook hits 10xteam → CRM updated & survey sent.",
        note: "Webhooks count as premium actions; custom external development separate."
      }
    ]
  }
};

function esc(s = "") {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const KIND_STYLE = {
  native: { stroke: "#5238D6", dash: "", fill: "#F1EEFF", badge: "is-native", dot: "#5238D6" },
  pending: { stroke: "#B45309", dash: "6 5", fill: "#FEF6E6", badge: "is-pending", dot: "#B45309" },
  custom: { stroke: "#3730A3", dash: "2 5", fill: "#EEF2FF", badge: "is-custom", dot: "#3730A3" },
};

export function createConnectedBusiness(container, options = {}) {
  const state = {
    lang: options.lang === "en" ? "en" : "es",
    data: options.data || DEFAULT_CONNECTED_BUSINESS_DATA,
    selectedId: options.initialNode || "gcal",
    filter: "all",
    forceReducedMotion: Boolean(options.reducedMotion),
    inView: true,
    rafId: null,
    t: 0,
  };

  const mediaReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const isReduced = () => state.forceReducedMotion || Boolean(mediaReduced && mediaReduced.matches);
  let observer = null;
  let pulseElements = [];

  function currentCopy() {
    return state.data[state.lang] || state.data.es;
  }

  function render() {
    const c = currentCopy();
    const activeNode = c.nodes.find((n) => n.id === state.selectedId) || c.nodes[0];
    const cx = 260;
    const cy = 200;
    const rx = 188;
    const ry = 148;

    const coords = c.nodes.map((n, i) => {
      const angle = (i / c.nodes.length) * Math.PI * 2 - Math.PI / 2;
      return {
        node: n,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        mx: cx + Math.cos(angle) * (rx * 0.52),
        my: cy + Math.sin(angle) * (ry * 0.52) + (i % 2 === 0 ? -14 : 14),
      };
    });

    const linesSvg = coords
      .map((pt, i) => {
        const st = KIND_STYLE[pt.node.kind] || KIND_STYLE.native;
        const dimmed = state.filter !== "all" && pt.node.kind !== state.filter;
        const isSel = pt.node.id === activeNode.id;
        return `
          <path d="M ${cx} ${cy} Q ${pt.mx.toFixed(1)} ${pt.my.toFixed(1)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}"
            fill="none"
            stroke="${st.stroke}"
            stroke-width="${isSel ? 2.8 : 1.5}"
            stroke-dasharray="${st.dash}"
            opacity="${dimmed ? 0.16 : isSel ? 0.95 : 0.45}" />
          ${
            !dimmed && pt.node.kind !== "pending"
              ? `<circle class="tx-cb-pulse" data-pulse-idx="${i}" data-sx="${cx}" data-sy="${cy}" data-mx="${pt.mx.toFixed(1)}" data-my="${pt.my.toFixed(1)}" data-ex="${pt.x.toFixed(1)}" data-ey="${pt.y.toFixed(1)}" r="${isSel ? 4.2 : 3}" fill="${st.dot}" opacity="0.85" />`
              : ""
          }
        `;
      })
      .join("");

    const nodesSvg = coords
      .map((pt) => {
        const st = KIND_STYLE[pt.node.kind] || KIND_STYLE.native;
        const dimmed = state.filter !== "all" && pt.node.kind !== state.filter;
        const isSel = pt.node.id === activeNode.id;
        return `
          <g class="tx-cb-node" tabindex="0" role="button" aria-label="${esc(pt.node.label)} (${esc(pt.node.statusLabel)})" aria-pressed="${isSel ? "true" : "false"}" data-cb-node="${esc(pt.node.id)}" opacity="${dimmed ? 0.3 : 1}">
            <rect x="${(pt.x - 46).toFixed(1)}" y="${(pt.y - 20).toFixed(1)}" width="92" height="40" rx="12"
              fill="${isSel ? st.fill : "#FFFFFF"}"
              stroke="${isSel ? st.stroke : "#CBD3E1"}"
              stroke-width="${isSel ? 2.2 : 1.3}" />
            <circle cx="${(pt.x - 32).toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.5" fill="${st.dot}" />
            <text x="${(pt.x - 21).toFixed(1)}" y="${(pt.y - 2).toFixed(1)}" font-family="Inter, sans-serif" font-size="10.5" font-weight="700" fill="#0B0D12">${esc(pt.node.short)}</text>
            <text x="${(pt.x - 21).toFixed(1)}" y="${(pt.y + 11).toFixed(1)}" font-family="Inter, sans-serif" font-size="8.6" font-weight="600" fill="#525D73">${esc(pt.node.kind === "pending" ? (state.lang === "en" ? "Pending" : "Por validar") : pt.node.kind === "custom" ? "API / Ops" : (state.lang === "en" ? "Native" : "Nativa"))}</text>
          </g>
        `;
      })
      .join("");

    const stActive = KIND_STYLE[activeNode.kind] || KIND_STYLE.native;

    container.innerHTML = `
      <div class="tx-vc-shell">
        <div class="tx-cb-top">
          <div>
            <div class="tx-vc-eyebrow">${esc(c.eyebrow)}</div>
            <h3 style="font-size:clamp(21px,2.4vw,26px);line-height:1.18;">${esc(c.title)}</h3>
          </div>
          <div class="tx-cb-filters" role="group" aria-label="${esc(c.eyebrow)}">
            ${Object.entries(c.filters)
              .map(
                ([k, lbl]) => `
                <button type="button" class="tx-vc-pill" aria-pressed="${state.filter === k ? "true" : "false"}" data-cb-filter="${k}">${esc(lbl)}</button>`
              )
              .join("")}
          </div>
        </div>

        <div class="tx-cb-layout">
          <div class="tx-cb-diagram">
            <svg class="tx-cb-svg" viewBox="0 0 520 400" role="img" aria-label="${esc(c.title)}">
              <circle cx="${cx}" cy="${cy}" r="148" fill="none" stroke="#E8ECF5" stroke-width="1" stroke-dasharray="4 6" />
              <circle cx="${cx}" cy="${cy}" r="94" fill="none" stroke="#EAE6FF" stroke-width="1" />
              ${linesSvg}
              <!-- Central 10xteam Hub -->
              <circle cx="${cx}" cy="${cy}" r="54" fill="#F1EEFF" stroke="#D4C8FF" stroke-width="1.5" />
              <circle cx="${cx}" cy="${cy}" r="44" fill="#FFFFFF" stroke="#5238D6" stroke-width="2.4" />
              <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="16" font-weight="700" fill="#0B0D12">${esc(c.centerLabel)}</text>
              <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="700" fill="#077A4E">${esc(c.centerSub)}</text>
              ${nodesSvg}
            </svg>
            <div class="tx-cb-legend">
              <span class="tx-cb-legend-item"><span class="tx-cb-line-swatch" style="border-top-style:solid;border-top-color:#5238D6;"></span>${esc(c.legend.native)}</span>
              <span class="tx-cb-legend-item"><span class="tx-cb-line-swatch" style="border-top-style:dashed;border-top-color:#B45309;"></span>${esc(c.legend.pending)}</span>
              <span class="tx-cb-legend-item"><span class="tx-cb-line-swatch" style="border-top-style:dotted;border-top-color:#3730A3;"></span>${esc(c.legend.custom)}</span>
            </div>
          </div>

          <div class="tx-cb-detail">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span class="tx-vc-badge ${stActive.badge}">${esc(activeNode.statusLabel)}</span>
              <span style="font-size:12px;font-weight:600;color:var(--tx-muted);">${esc(activeNode.direction)}</span>
            </div>
            <h4 style="font-size:21px;">${esc(activeNode.label)}</h4>
            <p style="font-size:14.5px;font-weight:600;color:var(--tx-ink);">${esc(activeNode.exampleTitle)}</p>
            <div class="tx-cb-flow">${esc(activeNode.flow)}</div>
            <p style="font-size:13px;color:var(--tx-muted);">${esc(activeNode.note)}</p>
          </div>
        </div>

        <div class="tx-vc-disclaimer">${esc(c.disclaimer)}</div>
      </div>
    `;

    pulseElements = Array.from(container.querySelectorAll(".tx-cb-pulse"));
    updatePulses(0.5);

    container.querySelectorAll("[data-cb-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.getAttribute("data-cb-filter") || "all";
        render();
        startLoop();
      });
    });

    container.querySelectorAll("[data-cb-node]").forEach((el) => {
      const pick = () => {
        state.selectedId = el.getAttribute("data-cb-node");
        render();
        startLoop();
      };
      el.addEventListener("click", pick);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick();
        }
      });
    });
  }

  function updatePulses(tVal) {
    for (let i = 0; i < pulseElements.length; i++) {
      const el = pulseElements[i];
      const sx = Number(el.getAttribute("data-sx"));
      const sy = Number(el.getAttribute("data-sy"));
      const mx = Number(el.getAttribute("data-mx"));
      const my = Number(el.getAttribute("data-my"));
      const ex = Number(el.getAttribute("data-ex"));
      const ey = Number(el.getAttribute("data-ey"));
      const u = isReduced() ? 0.55 : (tVal + i * 0.13) % 1;
      const inv = 1 - u;
      const x = inv * inv * sx + 2 * inv * u * mx + u * u * ex;
      const y = inv * inv * sy + 2 * inv * u * my + u * u * ey;
      el.setAttribute("cx", x.toFixed(1));
      el.setAttribute("cy", y.toFixed(1));
    }
  }

  function tick() {
    if (!state.inView || document.hidden || isReduced()) {
      state.rafId = null;
      return;
    }
    state.t = (state.t + 0.005) % 1;
    updatePulses(state.t);
    state.rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (isReduced()) {
      updatePulses(0.55);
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

  render();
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
      render();
      startLoop();
    },
    setReducedMotion(flag) {
      state.forceReducedMotion = Boolean(flag);
      if (isReduced()) {
        stopLoop();
        updatePulses(0.55);
      } else {
        startLoop();
      }
    },
    setData(newData) {
      state.data = newData;
      render();
      startLoop();
    },
    destroy() {
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibility);
      if (observer) observer.disconnect();
    },
  };
}
