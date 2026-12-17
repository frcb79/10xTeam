// Pure UX specification projection aligned with MATRIZ-ALTA-Y-COBROS.md (14 dic 2026).
// Zero credentials, passwords, OAuth codes, provider OTPs, card inputs, DNS secrets, or remote execution.

const tr = (locale, es, en) => (locale === 'en' ? en : es);

// Proposed UX state taxonomy from MATRIZ-ALTA-Y-COBROS.md (not an approved DB schema).
export const PREPARATION_MODULE_STATES = Object.freeze([
  'not_selected',
  'proposed',
  'needs_customer_action',
  'awaiting_provider',
  'ready_to_test',
  'verified',
  'active_authorized',
  'blocked',
]);

// Core & conditional module definitions derived directly from MATRIZ-ALTA-Y-COBROS.md §1.
const MODULE_CATALOG = Object.freeze([
  {
    id: 'business_identity',
    tier: 'core',
    optional: false,
    label: ['Identidad de negocio', 'Business identity'],
    draftPrep: [
      'Reusar nombre, oferta, responsable, contacto verificado, idioma y perfil ya capturados en el Wizard.',
      'Reuse business name, offer, owner, verified contact, language, and profile already captured in the Wizard.',
    ],
    customerAction: [
      'Confirmar país, moneda y zona horaria IANA; aportar domicilio/datos fiscales sólo cuando el proveedor o la facturación lo requieran.',
      'Confirm country, currency, and IANA timezone; provide address/tax details only when required by provider or invoicing.',
    ],
    gate: [
      'Identidad/tenant correcto, plan confirmado y titular verificado.',
      'Correct identity/tenant, confirmed plan, and verified owner.',
    ],
  },
  {
    id: 'subaccount',
    tier: 'core',
    optional: false,
    label: ['Subcuenta Growth OS', 'Growth OS Sub-Account'],
    draftPrep: [
      'Preparar snapshot candidato, custom values y módulos inactivos; crear o vincular por un único mecanismo autorizado.',
      'Prepare candidate snapshot, custom values, and inactive modules; create or link through a single authorized mechanism.',
    ],
    customerAction: [
      'Confirmar negocio, administrador y activos existentes a conservar (sin doble alta).',
      'Confirm business name, administrator, and existing assets to preserve (no duplicate provisioning).',
    ],
    gate: [
      'Token de agencia/subcuenta y scopes verificados, deduplicación y recuperación sin doble alta.',
      'Agency/location token and scopes verified, deduplication and recovery without double provisioning.',
    ],
  },
  {
    id: 'crm',
    tier: 'core',
    optional: false,
    label: ['CRM, embudos y tareas', 'CRM, pipelines & tasks'],
    draftPrep: [
      'Pipelines propuestos, etiquetas, campos, reglas de asignación, formularios y tareas internas en borrador.',
      'Proposed pipelines, tags, custom fields, assignment rules, forms, and internal tasks in draft mode.',
    ],
    customerAction: [
      'Confirmar etapas, usuarios, responsables y permisos; sin importar contactos reales sin autorización.',
      'Confirm stages, users, owners, and permissions; no real contact import without explicit authorization.',
    ],
    gate: [
      'Prueba con contacto sintético único, asignación y siguiente acción verificada.',
      'Single synthetic contact test, assignment, and verified next action.',
    ],
  },
  {
    id: 'billing_10xteam',
    tier: 'core',
    optional: false,
    label: ['Condiciones comerciales y facturación 10xteam', '10xteam commercial terms & billing'],
    draftPrep: [
      'Presentar condiciones canónicas de Growth o Scale y redirigir a proveedor seguro cuando el flujo esté certificado.',
      'Present canonical Growth or Scale terms and redirect to a secure provider once the flow is certified.',
    ],
    customerAction: [
      'Aceptar precio/IVA/periodo/consumos y autorizar método de pago únicamente en checkout seguro externo (nunca en el Wizard).',
      'Accept price/tax/period/usage terms and authorize payment method only via external secure checkout (never inside the Wizard).',
    ],
    gate: [
      'Método autorizado según flujo certificado y asociación unívoca; el trial de 14 días (336 h) inicia sólo tras Functional Ready y llamada de arranque.',
      'Authorized payment method under certified flow; 14-day (336 h) trial starts only after Functional Ready and kickoff call.',
    ],
  },
  {
    id: 'calendar',
    tier: 'conditional',
    optional: true,
    label: ['Agenda y reservas', 'Calendar & bookings'],
    draftPrep: [
      'Calendarios, formularios de reserva y recordatorios en borrador (sin notificaciones externas).',
      'Calendars, booking forms, and reminders in draft mode (no external notifications).',
    ],
    customerAction: [
      'Confirmar quién atiende, horarios, duración, descansos y zona horaria; autorizar OAuth nativo Google/Microsoft si sincroniza.',
      'Confirm hosts, availability, duration, buffers, and timezone; authorize native Google/Microsoft OAuth if syncing.',
    ],
    gate: [
      'Prueba controlada de reserva, conflicto, reprogramación y cancelación sin envíos reales.',
      'Controlled booking, conflict, reschedule, and cancellation test without real notifications.',
    ],
  },
  {
    id: 'web_landing',
    tier: 'conditional',
    optional: true,
    label: ['Web / páginas de captación', 'Web / landing pages'],
    draftPrep: [
      'Borrador de plantilla, copy, branding, CTAs y formularios sin reemplazar tu sitio actual.',
      'Draft template, copy, branding, CTAs, and forms without replacing your existing website.',
    ],
    customerAction: [
      'Aprobar logo, imágenes y afirmaciones; coordinar dominio o acceso delegado con tu equipo si se publica (no pedir credenciales DNS en formulario).',
      'Approve logo, imagery, and claims; coordinate domain or delegated access with your team if publishing (never submit DNS credentials in a form).',
    ],
    gate: [
      'DNS/SSL, captura en formulario y consentimiento verificados sin alterar el sitio existente.',
      'DNS/SSL, form capture, and consent verified without disrupting your existing site.',
    ],
  },
  {
    id: 'email_marketing',
    tier: 'conditional',
    optional: true,
    label: ['Email marketing (LC Email)', 'Email marketing (LC Email)'],
    draftPrep: [
      'Plantillas, flujos en borrador y remitente propuesto sin envíos automáticos.',
      'Draft templates, flows, and proposed sender address with zero automatic sending.',
    ],
    customerAction: [
      'Confirmar remitente From/Reply-to, subdominio y base con consentimiento; autorizar registros DNS con tu proveedor de dominio.',
      'Confirm From/Reply-to address, subdomain, and permissioned contact base; authorize DNS records with your domain provider.',
    ],
    gate: [
      'Autenticación DNS verificada, entrega de prueba controlada, enlace de baja y costos aprobados.',
      'Verified DNS authentication, controlled test delivery, unsubscribe flow, and approved usage terms.',
    ],
  },
  {
    id: 'personal_inbox',
    tier: 'conditional',
    optional: true,
    label: ['Buzón personal (Gmail / Outlook)', 'Personal inbox (Gmail / Outlook)'],
    draftPrep: [
      'Propuesta de integración y firma para seguimiento 1 a 1.',
      'Proposed integration and signature setup for 1-to-1 follow-up.',
    ],
    customerAction: [
      'El titular autoriza OAuth nativo directamente con Google/Microsoft (nunca entregar contraseña).',
      'Account owner authorizes native OAuth directly with Google/Microsoft (never share passwords).',
    ],
    gate: [
      'Buzón correcto, permisos mínimos y prueba de recepción/respuesta aprobada.',
      'Correct mailbox, least-privilege permissions, and verified send/receive test.',
    ],
  },
  {
    id: 'whatsapp',
    tier: 'conditional',
    optional: true,
    label: ['WhatsApp Business', 'WhatsApp Business'],
    draftPrep: [
      'Propuesta de plantillas revisables y flujos en borrador usando integración nativa.',
      'Reviewable template proposals and draft flows via native integration.',
    ],
    customerAction: [
      'Elegir coexistencia, migración o número nuevo; el administrador autoriza directamente en Meta y confirma consentimientos (sin migrar número por defecto).',
      'Choose coexistence, migration, or new number; admin authorizes directly in Meta and confirms opt-in consent (never migrate number by default).',
    ],
    gate: [
      'Estado conectado, plantillas aprobadas cuando corresponda, cargos y permisos de envío confirmados.',
      'Connected status, approved templates where required, messaging fees and send permissions confirmed.',
    ],
  },
  {
    id: 'social',
    tier: 'conditional',
    optional: true,
    label: ['Redes sociales', 'Social media'],
    draftPrep: [
      'Calendario editorial y borradores; preparar enlace nativo Social Connect Invite cuando esté disponible.',
      'Editorial calendar and drafts; prepare native Social Connect Invite link where available.',
    ],
    customerAction: [
      'Seleccionar perfiles y autorizar OAuth como administrador; confirmar si la identidad es compartida y destino de leads.',
      'Select profiles and authorize OAuth as admin; confirm whether brand identity is shared and lead routing destination.',
    ],
    gate: [
      'Cuenta conectada, permisos por función y publicación únicamente bajo aprobación.',
      'Connected account, scoped permissions, and publishing strictly upon approval.',
    ],
  },
  {
    id: 'google_business',
    tier: 'conditional',
    optional: true,
    label: ['Google Business Profile y reseñas', 'Google Business Profile & reviews'],
    draftPrep: [
      'Seguimiento de reseñas y respuestas sugeridas en borrador.',
      'Review monitoring and suggested reply drafts.',
    ],
    customerAction: [
      'El titular autoriza el perfil elegible y ubicación correcta vía flujo oficial de Google.',
      'Owner authorizes eligible profile and location via official Google flow.',
    ],
    gate: [
      'Identidad/ubicación y permisos confirmados; prueba sin publicación real.',
      'Identity/location and permissions confirmed; test without live posting.',
    ],
  },
  {
    id: 'conversation_ai',
    tier: 'conditional',
    optional: true,
    label: ['Bot Conversation AI', 'Conversation AI Bot'],
    draftPrep: [
      'Borrador de base de conocimiento, objetivos, tono, preguntas frecuentes y reglas de escalamiento a humano.',
      'Draft knowledge base, goals, tone, FAQs, and human handoff escalation rules.',
    ],
    customerAction: [
      'Confirmar horarios, productos/precios, políticas, destinatario humano y casos prohibidos.',
      'Confirm hours, products/prices, policies, human handoff recipient, and prohibited topics.',
    ],
    gate: [
      'Pruebas controladas de respuestas, casos fuera de alcance, traspaso humano y límite de consumo (inicia desactivado o en sugerencias).',
      'Controlled reply tests, out-of-scope handling, human handoff, and spend limit (starts disabled or suggest-only).',
    ],
  },
  {
    id: 'automations',
    tier: 'conditional',
    optional: true,
    label: ['Automatizaciones y flujos', 'Automations & workflows'],
    draftPrep: [
      'Copiar workflows candidatos y preparar reglas en estado inactivo.',
      'Copy candidate workflows and stage rules in inactive state.',
    ],
    customerAction: [
      'Confirmar disparadores, destinatarios, frecuencia, mensajes y excepciones.',
      'Confirm triggers, recipients, cadence, messages, and exceptions.',
    ],
    gate: [
      'Verificar estado inactivo tras snapshot (nunca asumirlo), probar sin salidas reales y obtener autorización antes de publicar.',
      'Verify inactive status after snapshot (never assume), test without external sends, and obtain publish approval.',
    ],
  },
  {
    id: 'ecommerce_payments',
    tier: 'conditional',
    optional: true,
    label: ['Ecommerce / pagos del negocio (complemento por validar)', 'Business ecommerce / payments (add-on to verify)'],
    draftPrep: [
      'Preparar catálogo, producto y checkout borrador sólo si el plan y oferta vigente lo contemplan.',
      'Prepare draft catalog, product, and checkout only if current plan and commercial offer include it.',
    ],
    customerAction: [
      'Confirmar productos, precios, impuestos/envíos y conectar tu propia pasarela KYC (nunca usar merchant de 10xteam).',
      'Confirm products, pricing, taxes/shipping, and connect your own KYC payment gateway (never use 10xteam merchant).',
    ],
    gate: [
      'Pasarela propia del cliente verificada con prueba de compra, reembolso y entrega.',
      'Customer-owned gateway verified via test purchase, refund, and fulfillment.',
    ],
  },
  {
    id: 'team_reports',
    tier: 'conditional',
    optional: true,
    label: ['Equipo, roles y reportes', 'Team, roles & reporting'],
    draftPrep: [
      'Proponer roles mínimos, tableros y KPIs de seguimiento sin inventar línea base.',
      'Propose least-privilege roles, dashboards, and tracking KPIs without inventing baselines.',
    ],
    customerAction: [
      'Confirmar usuarios, responsables y permisos de visibilidad.',
      'Confirm team users, owners, and visibility permissions.',
    ],
    gate: [
      'Aislamiento de cuenta, permisos mínimos y reporte medible verificado.',
      'Account isolation, least-privilege roles, and verifiable reporting.',
    ],
  },
]);

export const OPTIONAL_PREPARATION_MODULE_IDS = Object.freeze(
  MODULE_CATALOG.filter((m) => m.optional).map((m) => m.id)
);

const CAPABILITY_TO_MODULES = {
  'V11-F010': ['web_landing'],
  'V11-F015': ['web_landing'],
  'V11-F016': ['web_landing'],
  'V11-F033': ['calendar'],
  'V11-F034': ['calendar'],
  'V11-F039': ['calendar'],
  'V11-F042': ['calendar'],
  'V11-F044': ['calendar'],
  'V11-F060': ['whatsapp', 'email_marketing', 'personal_inbox'],
  'V11-F062': ['whatsapp', 'personal_inbox'],
  'V11-F064': ['email_marketing'],
  'V11-F065': ['email_marketing'],
  'V11-F070': ['email_marketing'],
  'V11-F073': ['email_marketing'],
  'V11-F088': ['google_business'],
  'V11-F098': ['automations'],
  'V11-F099': ['automations'],
  'V11-F100': ['automations'],
  'V11-F105': ['conversation_ai'],
  'V11-F106': ['conversation_ai'],
  'V11-F107': ['conversation_ai'],
  'V11-F129': ['web_landing', 'calendar'],
  'V11-F140': ['ecommerce_payments'],
  'V11-F141': ['ecommerce_payments'],
  'V11-F142': ['ecommerce_payments'],
  'V11-F146': ['ecommerce_payments'],
  'V11-F147': ['ecommerce_payments'],
  'V11-F149': ['ecommerce_payments'],
  'V11-F150': ['team_reports'],
  'V11-F152': ['team_reports'],
};

const STRATEGY_CHANNEL_TO_MODULES = {
  calendar: ['calendar'],
  email: ['email_marketing', 'personal_inbox'],
  whatsapp: ['whatsapp'],
  social: ['social'],
  payments: ['ecommerce_payments'],
  ai: ['conversation_ai'],
};

export function buildPreparationModules({
  locale = 'es',
  capabilityIds = [],
  requiredChannels = [],
  deferredModules = [],
  goal = 'unknown',
  sharedSocialIdentity = false,
  confirmedChannels = [],
} = {}) {
  const loc = locale === 'en' ? 'en' : 'es';
  const deferredSet = new Set(
    Array.isArray(deferredModules)
      ? deferredModules.filter((id) => OPTIONAL_PREPARATION_MODULE_IDS.includes(id))
      : []
  );

  const triggered = new Set(['business_identity', 'subaccount', 'crm', 'billing_10xteam']);
  const reasons = new Map();
  const addReason = (modId, text) => {
    triggered.add(modId);
    if (!reasons.has(modId)) reasons.set(modId, []);
    if (!reasons.get(modId).includes(text)) reasons.get(modId).push(text);
  };

  for (const capId of capabilityIds || []) {
    const mods = CAPABILITY_TO_MODULES[capId] || [];
    for (const m of mods) {
      addReason(
        m,
        tr(loc, `Asociado a prioridad elegida (${capId} pendiente)`, `Linked to chosen priority (${capId} pending)`)
      );
    }
  }

  for (const ch of requiredChannels || []) {
    const mods = STRATEGY_CHANNEL_TO_MODULES[ch] || [];
    for (const m of mods) {
      addReason(
        m,
        tr(loc, 'Marcado para revisión en estrategia', 'Selected for review in strategy')
      );
    }
  }

  if (goal === 'appointments') {
    addReason('calendar', tr(loc, 'Objetivo de citas', 'Appointments goal'));
  }
  if (Array.isArray(confirmedChannels)) {
    if (confirmedChannels.includes('whatsapp')) {
      addReason('whatsapp', tr(loc, 'Canal declarado en el Wizard', 'Channel declared in Wizard'));
    }
    if (confirmedChannels.includes('email')) {
      addReason('email_marketing', tr(loc, 'Canal declarado en el Wizard', 'Channel declared in Wizard'));
    }
    if (confirmedChannels.some((c) => ['instagram', 'facebook', 'linkedin', 'social', 'youtube', 'tiktok'].includes(c))) {
      addReason('social', tr(loc, 'Canal social declarado en el Wizard', 'Social channel declared in Wizard'));
    }
  }

  const modules = MODULE_CATALOG.map((item) => {
    const isSelected = triggered.has(item.id);
    const isDeferred = item.optional && deferredSet.has(item.id);
    let state = 'not_selected';
    if (!item.optional) {
      state = 'needs_customer_action';
    } else if (isSelected && isDeferred) {
      state = 'not_selected';
    } else if (isSelected) {
      state = 'proposed';
    }

    let customerAction = tr(loc, item.customerAction[0], item.customerAction[1]);
    if (item.id === 'social' && sharedSocialIdentity) {
      customerAction +=
        ' ' +
        tr(
          loc,
          'Identidad compartida declarada: confirmar destino único de leads y conversaciones antes de conectar.',
          'Shared social identity declared: confirm single lead/conversation destination before connecting.'
        );
    }

    return {
      id: item.id,
      tier: item.tier,
      optional: item.optional,
      label: tr(loc, item.label[0], item.label[1]),
      state,
      deferred: isDeferred,
      blocksContinuation: false,
      draftPrep: tr(loc, item.draftPrep[0], item.draftPrep[1]),
      customerAction,
      gate: tr(loc, item.gate[0], item.gate[1]),
      triggeredBy: reasons.get(item.id) || [],
      verified: false,
      active: false,
    };
  });

  const optionalPendingCount = modules.filter(
    (m) => m.optional && (m.state === 'proposed' || m.deferred)
  ).length;

  return {
    modules,
    canContinueWithOptionalPending: true,
    optionalPendingCount,
    securityBoundaryNote: tr(
      loc,
      'Seguridad: nunca solicitamos contraseñas, códigos OAuth, OTP de terceros, datos de tarjeta, credenciales DNS ni tokens en formularios.',
      'Security: we never ask for passwords, OAuth codes, third-party OTPs, card numbers, DNS credentials, or tokens in forms.'
    ),
    stateLegendNote: tr(
      loc,
      'Estados de diseño (MATRIZ-ALTA-Y-COBROS): ningún módulo está verificado ni activo. Posponer un módulo opcional no bloquea continuar.',
      'Design states (MATRIZ-ALTA-Y-COBROS): no module is verified or active. Deferring an optional module does not block continuing.'
    ),
  };
}
