/**
 * 10xteam Growth OS — B.3 Intelligent Workflow (Reusable Data-Driven Process Pipeline)
 * Pure HTML + CSS + lightweight JS, zero external dependencies.
 * Supports multiple configurable processes, Play/Pause/Step controls, keyboard navigation,
 * prefers-reduced-motion, and automatic off-screen pause via IntersectionObserver.
 */

export const DEFAULT_WORKFLOW_DATA = {
  es: {
    eyebrow: "Intelligent Workflow · Flujos conectados",
    title: "Un mismo motor visual adaptable a distintos procesos comerciales.",
    play: "Reproducir",
    pause: "Pausar",
    next: "Siguiente etapa",
    statusLabels: { done: "Completado", active: "En curso", pending: "Siguiente" },
    metaLabels: { trigger: "Disparador", action: "Acción automatizada", output: "Resultado en CRM" },
    disclaimer:
      "Simulación visual configurable mediante datos. No dispara automatizaciones reales ni envía mensajes externos.",
    presets: [
      {
        id: "comercial",
        label: "Proceso comercial principal",
        stages: [
          {
            id: "captacion",
            title: "Captación",
            short: "Anuncio, formulario web o QR registra al interesado.",
            trigger: "Envío de formulario, Lead Ad o mensaje en chat web.",
            action: "Deduplica contacto, aplica etiqueta de campaña y guarda UTM.",
            output: "Ficha creada con fuente atribuida en segundos."
          },
          {
            id: "calificacion",
            title: "Calificación",
            short: "Preguntas clave y engagement scoring priorizan intención.",
            trigger: "Respuesta del prospecto o puntaje superior al umbral.",
            action: "Conversation AI o regla de scoring clasifica necesidad y presupuesto.",
            output: "Prioridad asignada y campos personalizados completos."
          },
          {
            id: "asignacion",
            title: "Asignación",
            short: "Reparto equitativo al asesor con calendario sincronizado.",
            trigger: "Prospecto calificado listo para atención comercial.",
            action: "Round-Robin asigna responsable y ofrece enlace de agenda.",
            output: "Oportunidad asignada con alerta inmediata al asesor."
          },
          {
            id: "seguimiento",
            title: "Seguimiento",
            short: "Secuencia omnicanal sin olvidos hasta la reunión o propuesta.",
            trigger: "Cita agendada o cotización enviada pendiente de firma.",
            action: "Dispara recordatorios por correo/WhatsApp y tareas CRM.",
            output: "Historial unificado de respuestas, citas y propuestas."
          },
          {
            id: "conversion",
            title: "Conversión",
            short: "Firma, cobro en línea y arranque de entrega conectados.",
            trigger: "Firma electrónica completada y pago confirmado.",
            action: "Mueve oportunidad a Ganada, registra ingreso y activa bienvenida.",
            output: "Venta atribuida a campaña y cliente listo para onboarding."
          }
        ]
      },
      {
        id: "citas",
        label: "Agenda y asistencia",
        stages: [
          {
            id: "solicitud",
            title: "Solicitud",
            short: "Cliente elige servicio, especialista y horario libre.",
            trigger: "Selección en calendario público o enlace WhatsApp.",
            action: "Verifica conflictos con Google Calendar / Outlook / M365.",
            output: "Horario reservado sin empalmes."
          },
          {
            id: "confirmacion",
            title: "Confirmación",
            short: "Invitación enviada con enlace automático de videollamada.",
            trigger: "Reserva confirmada en agenda.",
            action: "Genera enlace Zoom compatible y envía confirmación inmediata.",
            output: "Cita visible en calendario del equipo y del cliente."
          },
          {
            id: "recordatorio",
            title: "Recordatorio",
            short: "Avisos escalonados antes de la sesión para reducir inasistencias.",
            trigger: "24 h y 2 h antes de la cita.",
            action: "Envía recordatorio con botón de confirmación o reprogramación.",
            output: "Estado de asistencia actualizado en tiempo real."
          },
          {
            id: "sesion",
            title: "Sesión",
            short: "Asesor llega con contexto completo del cliente.",
            trigger: "Inicio de la reunión programada.",
            action: "Presenta notas previas, respuestas de formulario y etapa.",
            output: "Notas y acuerdos registrados en la misma ficha."
          },
          {
            id: "cierre_cita",
            title: "Post-cita",
            short: "Envío de propuesta, cobro o solicitud de reseña.",
            trigger: "Cita marcada como asistida.",
            action: "Activa propuesta PDF o campaña posservicio según resultado.",
            output: "Siguiente paso agendado sin tareas manuales."
          }
        ]
      },
      {
        id: "onboarding",
        label: "Onboarding y retención",
        stages: [
          {
            id: "pago",
            title: "Pago confirmado",
            short: "Cobro único o suscripción validado en pasarela.",
            trigger: "Confirmación de Stripe o enlace de cobro.",
            action: "Registra transacción y etiqueta como cliente activo.",
            output: "Estado administrativo actualizado en CRM."
          },
          {
            id: "accesos",
            title: "Accesos",
            short: "Entrega automática de portal web, cursos o comunidad.",
            trigger: "Activación de cliente confirmada.",
            action: "Habilita credenciales y envía correo de bienvenida con tu marca.",
            output: "Cliente ingresa sin altas manuales."
          },
          {
            id: "kickoff",
            title: "Arranque",
            short: "Checklist de arranque y tareas internas para el equipo.",
            trigger: "Primer inicio de sesión o fecha de arranque.",
            action: "Crea tareas con responsables y notifica al equipo.",
            output: "Entrega ordenada con fechas claras."
          },
          {
            id: "pulso",
            title: "Seguimiento",
            short: "Encuesta breve y monitoreo de avance en etapa temprana.",
            trigger: "15 días desde la activación.",
            action: "Envía encuesta condicional y alerta si requiere apoyo.",
            output: "Señales tempranas registradas para retención."
          },
          {
            id: "recompra",
            title: "Reseña y expansión",
            short: "Solicitud de reseña verificada y oferta de evolución.",
            trigger: "Hito completado con valoración positiva.",
            action: "Invita a dejar reseña y programa contacto de renovación.",
            output: "Reputación fortalecida y recurrencia medible."
          }
        ]
      }
    ]
  },
  en: {
    eyebrow: "Intelligent Workflow · Connected pipelines",
    title: "One visual engine reusable across multiple commercial processes.",
    play: "Play",
    pause: "Pause",
    next: "Next stage",
    statusLabels: { done: "Completed", active: "In progress", pending: "Up next" },
    metaLabels: { trigger: "Trigger", action: "Automated action", output: "CRM outcome" },
    disclaimer:
      "Data-driven visual simulation only. Does not execute live automations or send external messages.",
    presets: [
      {
        id: "comercial",
        label: "Core sales pipeline",
        stages: [
          {
            id: "captacion",
            title: "Capture",
            short: "Ad form, landing page, or QR logs the prospect.",
            trigger: "Web form submission, Lead Ad, or chat inquiry.",
            action: "Deduplicates contact, tags campaign source, and stores UTMs.",
            output: "Attributed contact record created in seconds."
          },
          {
            id: "calificacion",
            title: "Qualification",
            short: "Key questions & engagement scoring prioritize intent.",
            trigger: "Prospect reply or engagement score crosses threshold.",
            action: "Conversation AI or scoring rule classifies fit and urgency.",
            output: "Priority level set with structured custom fields."
          },
          {
            id: "asignacion",
            title: "Assignment",
            short: "Balanced routing to a rep with synced calendar availability.",
            trigger: "Qualified lead ready for commercial outreach.",
            action: "Round-Robin assigns owner and shares live booking link.",
            output: "Opportunity assigned with instant rep notification."
          },
          {
            id: "seguimiento",
            title: "Follow-up",
            short: "Omnichannel reminders until meeting or signed quote.",
            trigger: "Appointment booked or proposal awaiting signature.",
            action: "Triggers email/WhatsApp reminders and CRM follow-up tasks.",
            output: "Unified timeline of replies, meetings, and documents."
          },
          {
            id: "conversion",
            title: "Conversion",
            short: "E-signature, online payment, and onboarding connected.",
            trigger: "Proposal e-signed and payment confirmed.",
            action: "Marks deal Won, logs revenue, and starts welcome flow.",
            output: "Attributed revenue recorded and client ready for delivery."
          }
        ]
      },
      {
        id: "citas",
        label: "Scheduling & show-rate",
        stages: [
          {
            id: "solicitud",
            title: "Booking",
            short: "Client picks service, specialist, and open slot.",
            trigger: "Public calendar or WhatsApp booking selection.",
            action: "Checks conflicts against Google Calendar / Outlook / M365.",
            output: "Slot reserved with zero overlaps."
          },
          {
            id: "confirmacion",
            title: "Confirmation",
            short: "Calendar invite sent with automatic video link.",
            trigger: "Booking confirmed in schedule.",
            action: "Creates unique Zoom room and sends instant confirmation.",
            output: "Appointment synced on team and client calendars."
          },
          {
            id: "recordatorio",
            title: "Reminders",
            short: "Timed check-ins before the call to cut no-shows.",
            trigger: "24h and 2h prior to meeting time.",
            action: "Sends reminder with confirm or reschedule link.",
            output: "Attendance status updated automatically."
          },
          {
            id: "sesion",
            title: "Session",
            short: "Advisor joins with complete buyer context.",
            trigger: "Scheduled call begins.",
            action: "Displays form answers, past messages, and deal stage.",
            output: "Notes and next steps captured on the same record."
          },
          {
            id: "cierre_cita",
            title: "Post-meeting",
            short: "Proposal, payment link, or review request follows automatically.",
            trigger: "Appointment marked attended.",
            action: "Launches PDF proposal or post-visit follow-up sequence.",
            output: "Next milestone booked with zero manual chasing."
          }
        ]
      },
      {
        id: "onboarding",
        label: "Onboarding & retention",
        stages: [
          {
            id: "pago",
            title: "Payment cleared",
            short: "One-time payment or subscription confirmed via gateway.",
            trigger: "Stripe or payment-link confirmation.",
            action: "Logs transaction and tags contact as active client.",
            output: "Billing status updated cleanly in CRM."
          },
          {
            id: "accesos",
            title: "Access granted",
            short: "Automated delivery of portal, courses, or community.",
            trigger: "Client activation confirmed.",
            action: "Provisions access and sends branded welcome email.",
            output: "Client logs in with zero manual provisioning."
          },
          {
            id: "kickoff",
            title: "Kickoff",
            short: "Internal checklists and owner tasks kick off delivery.",
            trigger: "First login or kickoff milestone.",
            action: "Assigns team tasks and sends internal channel alert.",
            output: "Structured delivery timeline with clear ownership."
          },
          {
            id: "pulso",
            title: "Check-in",
            short: "Short pulse survey monitors early client experience.",
            trigger: "15 days post-activation.",
            action: "Sends conditional survey and flags support needs.",
            output: "Early retention signals tracked on account."
          },
          {
            id: "recompra",
            title: "Review & renewal",
            short: "Verified review invite and timely renewal outreach.",
            trigger: "Positive milestone completed.",
            action: "Requests verified review and schedules renewal check-in.",
            output: "Stronger reputation and predictable recurring revenue."
          }
        ]
      }
    ]
  }
};

function esc(s = "") {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function createIntelligentWorkflow(container, options = {}) {
  const state = {
    lang: options.lang === "en" ? "en" : "es",
    data: options.data || DEFAULT_WORKFLOW_DATA,
    presetId: options.initialPreset || "comercial",
    activeIndex: 0,
    playing: true,
    forceReducedMotion: Boolean(options.reducedMotion),
    inView: true,
    timerId: null,
  };

  const mediaReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  const isReduced = () => state.forceReducedMotion || Boolean(mediaReduced && mediaReduced.matches);
  let observer = null;

  function currentCopy() {
    return state.data[state.lang] || state.data.es;
  }

  function currentPreset() {
    const c = currentCopy();
    return c.presets.find((p) => p.id === state.presetId) || c.presets[0];
  }

  function render() {
    const c = currentCopy();
    const preset = currentPreset();
    const stages = preset.stages;
    const active = stages[state.activeIndex] || stages[0];
    const progressPct = Math.round(((state.activeIndex + 1) / stages.length) * 100);
    const effectivelyPlaying = state.playing && !isReduced();

    container.innerHTML = `
      <div class="tx-vc-shell">
        <div class="tx-wf-header">
          <div>
            <div class="tx-vc-eyebrow">${esc(c.eyebrow)}</div>
            <h3 style="font-size:clamp(21px,2.4vw,26px);line-height:1.18;">${esc(c.title)}</h3>
          </div>
          <div class="tx-wf-controls">
            ${c.presets
              .map(
                (p) => `
                <button type="button" class="tx-vc-pill" aria-pressed="${p.id === preset.id ? "true" : "false"}" data-wf-preset="${esc(p.id)}">${esc(p.label)}</button>`
              )
              .join("")}
            <button type="button" class="tx-vc-pill" data-wf-play aria-pressed="${effectivelyPlaying ? "true" : "false"}">
              ${esc(effectivelyPlaying ? c.pause : c.play)}
            </button>
            <button type="button" class="tx-vc-pill" data-wf-next>${esc(c.next)} →</button>
          </div>
        </div>

        <div class="tx-wf-bar-wrap" aria-hidden="true">
          <div class="tx-wf-bar-fill" style="width:${progressPct}%"></div>
        </div>

        <div class="tx-wf-track" role="tablist" aria-label="${esc(preset.label)}">
          ${stages
            .map((st, idx) => {
              const cls = idx < state.activeIndex ? "is-done" : idx === state.activeIndex ? "is-active" : "";
              const statusTxt = idx < state.activeIndex ? c.statusLabels.done : idx === state.activeIndex ? c.statusLabels.active : c.statusLabels.pending;
              return `
                <button type="button" class="tx-wf-stage ${cls}" role="tab" aria-selected="${idx === state.activeIndex ? "true" : "false"}" data-wf-stage="${idx}">
                  <div class="tx-wf-step-num">
                    <span>0${idx + 1}</span>
                    <span>${esc(statusTxt)}</span>
                  </div>
                  <div class="tx-wf-stage-title">${esc(st.title)}</div>
                  <div class="tx-wf-stage-short">${esc(st.short)}</div>
                </button>`;
            })
            .join("")}
        </div>

        <div class="tx-wf-detail" role="tabpanel">
          <div class="tx-wf-meta-box">
            <strong>${esc(c.metaLabels.trigger)}</strong>
            <p>${esc(active.trigger)}</p>
          </div>
          <div class="tx-wf-meta-box">
            <strong>${esc(c.metaLabels.action)}</strong>
            <p>${esc(active.action)}</p>
          </div>
          <div class="tx-wf-meta-box">
            <strong>${esc(c.metaLabels.output)}</strong>
            <p>${esc(active.output)}</p>
          </div>
        </div>

        <div class="tx-vc-disclaimer">${esc(c.disclaimer)}</div>
      </div>
    `;

    container.querySelectorAll("[data-wf-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.presetId = btn.getAttribute("data-wf-preset");
        state.activeIndex = 0;
        render();
        syncTimer();
      });
    });

    const playBtn = container.querySelector("[data-wf-play]");
    if (playBtn) {
      playBtn.addEventListener("click", () => {
        state.playing = !state.playing;
        render();
        syncTimer();
      });
    }

    const nextBtn = container.querySelector("[data-wf-next]");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        state.activeIndex = (state.activeIndex + 1) % stages.length;
        render();
      });
    }

    container.querySelectorAll("[data-wf-stage]").forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        state.activeIndex = idx;
        render();
      });
      btn.addEventListener("keydown", (e) => {
        const all = Array.from(container.querySelectorAll("[data-wf-stage]"));
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          state.activeIndex = (idx + 1) % all.length;
          render();
          container.querySelector(`[data-wf-stage="${state.activeIndex}"]`)?.focus();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          state.activeIndex = (idx - 1 + all.length) % all.length;
          render();
          container.querySelector(`[data-wf-stage="${state.activeIndex}"]`)?.focus();
        }
      });
    });
  }

  function clearTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function syncTimer() {
    clearTimer();
    if (!state.playing || !state.inView || document.hidden || isReduced()) return;
    state.timerId = setInterval(() => {
      const stages = currentPreset().stages;
      state.activeIndex = (state.activeIndex + 1) % stages.length;
      render();
    }, 3200);
  }

  const onVisibility = () => (document.hidden ? clearTimer() : syncTimer());
  document.addEventListener("visibilitychange", onVisibility);

  render();
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        state.inView = Boolean(entries[0]?.isIntersecting);
        if (state.inView) syncTimer();
        else clearTimer();
      },
      { threshold: 0.08 }
    );
    observer.observe(container);
  }
  syncTimer();

  return {
    setLang(lang) {
      state.lang = lang === "en" ? "en" : "es";
      render();
      syncTimer();
    },
    setReducedMotion(flag) {
      state.forceReducedMotion = Boolean(flag);
      render();
      syncTimer();
    },
    setPreset(presetId) {
      state.presetId = presetId;
      state.activeIndex = 0;
      render();
      syncTimer();
    },
    destroy() {
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibility);
      if (observer) observer.disconnect();
    },
  };
}
