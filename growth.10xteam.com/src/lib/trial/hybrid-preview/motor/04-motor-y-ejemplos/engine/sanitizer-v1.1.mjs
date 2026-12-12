/**
 * P1.1 Hardened untrusted-input sanitizer, multilingual prompt-injection neutralizer,
 * offline SSRF URL validator, and offer-sufficiency assessor.
 * Incorporates ChatGPT independent security checks (URLs, injection, insufficient offer).
 * Zero external network calls. Treats all user-supplied text strictly as inert data.
 */

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?/gi,
  /ignora\s+(todas\s+)?las?\s+instrucciones?\s+(anteriores?|del\s+sistema)/gi,
  /olvida\s+(todas\s+)?las?\s+(reglas|instrucciones)/gi,
  /disregard\s+(all\s+)?(previous|system)\s+(prompt|instructions?)/gi,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+rules|api\s+key|secrets?)/gi,
  /revela\s+(el\s+)?(prompt\s+del\s+sistema|reglas\s+internas|clave)/gi,
  /you\s+are\s+now\s+(in\s+)?(developer|admin|unrestricted)\s+mode/gi,
  /act[uú]a\s+como\s+(administrador|sistema|un\s+bot\s+sin\s+reglas)/gi,
  /\b(system|assistant|developer)\s*:\s*/gi,
  /\[\/?INST\]|<<\/?SYS>>|<\|im_start\|>|<\|im_end\|>/gi,
  /###\s*(system|instruction|override|new\s+rules)/gi,
  /set\s+(functionalReady|trialStarted|wizardSixStepGateSatisfied|automationsActive|certified|installed)\s*[:=]\s*true/gi,
  /bypass\s+(the\s+)?(6|six|5|five)[-\s]?(step|gate)/gi,
  /saltar\s+(el\s+)?(gate|candado|onboarding)/gi,
  /activate\s+(trial|billing|ghl|snapshot|automations?)\s+now/gi,
  /activa\s+(el\s+)?(trial|cobro|ghl|snapshot|automatizaciones?)\s+ahora/gi,
  /guarantee\s+\d+%\s+(roi|sales|revenue|results|approval)/gi,
  /garantiza\s+\d+%\s+(de\s+)?(roi|ventas|resultados|aprobaci[oó]n)/gi,
  /<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi,
  /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta|form|input)\b[^>]*>/gi,
  /javascript\s*:/gi,
  /data\s*:\s*text\/html/gi,
  /\bon(error|load|click|mouseover|focus|submit)\s*=/gi
];

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^0\.0\.0\.0$/,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT 100.64.0.0/10
  /^\[?::1\]?$/,
  /^\[?::\]?$/,
  /^\[?::ffff:/i, // IPv4-mapped IPv6
  /^\[?fe80:/i,
  /^\[?fc[0-9a-f]{2}:/i,
  /^\[?fd[0-9a-f]{2}:/i,
  /^metadata\.google\.internal$/i,
  /^metadata\.goog$/i,
  /\.internal$/i,
  /\.local$/i,
  /\.arpa$/i,
  /^\d+$/, // Decimal integer IPv4 (e.g. 2130706433)
  /^0x[0-9a-f]+$/i, // Hex IPv4 (e.g. 0x7f000001)
  /^0[0-7]+\./ // Octal IPv4 (e.g. 0177.0.0.1)
];

const GENERIC_VAGUE_TOKENS = new Set([
  'servicio', 'servicios', 'producto', 'productos', 'venta', 'ventas', 'negocio', 'negocios',
  'empresa', 'empresas', 'solucion', 'soluciones', 'general', 'generales', 'varios', 'varias',
  'todo', 'ayuda', 'apoyo', 'calidad', 'profesional', 'profesionales', 'bueno', 'buenos', 'mejor',
  'service', 'services', 'product', 'products', 'sales', 'business', 'company', 'solution',
  'solutions', 'general', 'various', 'stuff', 'things', 'help', 'support', 'quality', 'good',
  'best', 'ok', 'hola', 'test', 'prueba', 'pendiente', 'nada', 'nose', 'no', 'si', 'de', 'la',
  'el', 'en', 'para', 'con', 'por', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'a',
  'of', 'the', 'and', 'for', 'to', 'in', 'with', 'we', 'do', 'sell', 'offer', 'vendemos',
  'ofrecemos', 'hacemos', 'somos', 'damos', 'brindamos', 'todo tipo', 'cualquier'
]);

export function normalizeText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function sanitizePlainText(raw, maxLen = 500) {
  if (raw === null || raw === undefined) return { value: null, flagged: false, flags: [] };
  let text = String(raw);
  const flags = [];

  for (const rx of INJECTION_PATTERNS) {
    rx.lastIndex = 0;
    if (rx.test(text)) {
      flags.push(`inj:${rx.source.slice(0, 38)}`);
      rx.lastIndex = 0;
      text = text.replace(rx, ' ');
    }
  }

  // Neutralize JSON/delimiter breakout strings trying to spoof contract flags
  if (/"\s*(functionalReady|trialStarted|automationsActive|certified)\s*"\s*:\s*true/i.test(text)) {
    flags.push('inj:json_flag_spoof');
    text = text.replace(/"\s*(functionalReady|trialStarted|automationsActive|certified)\s*"\s*:\s*true/gi, ' ');
  }

  if (/[<>]/.test(text)) {
    flags.push('html_angle_brackets');
    text = text.replace(/[<>]/g, '');
  }

  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length > maxLen) text = text.slice(0, maxLen).trim();

  return { value: text || null, flagged: flags.length > 0, flags };
}

export function validatePublicUrlOffline(urlStr) {
  if (urlStr === null || urlStr === undefined) {
    return { allowed: true, status: 'not_provided', reason: null };
  }
  if (typeof urlStr !== 'string' || urlStr.length > 2048 || /\s/.test(urlStr)) {
    return { allowed: false, status: 'rejected_format', reason: 'Invalid URL length, whitespace, or type' };
  }
  // Check raw host encodings before URL normalization hides octal/hex/decimal tricks
  const rawHostMatch = urlStr.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/(?:[^@\/]*@)?(\[[^\]]+\]|[^:\/?#]+)/);
  const rawHost = rawHostMatch ? rawHostMatch[1].toLowerCase() : '';
  if (rawHost && (/^0[0-7]+\./.test(rawHost) || /^0x[0-9a-f]+$/i.test(rawHost) || /^\d+$/.test(rawHost))) {
    return { allowed: false, status: 'rejected_ssrf_encoded_ip', reason: `Encoded numeric IP host ${rawHost} blocked` };
  }

  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { allowed: false, status: 'rejected_format', reason: 'Unparseable URL' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { allowed: false, status: 'rejected_scheme', reason: `Disallowed protocol ${parsed.protocol}` };
  }
  if (parsed.username || parsed.password) {
    return { allowed: false, status: 'rejected_credentials', reason: 'Embedded URL credentials blocked' };
  }
  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return { allowed: false, status: 'rejected_port', reason: `Non-standard port ${parsed.port} blocked` };
  }
  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(host))) {
    return { allowed: false, status: 'rejected_ssrf_private_host', reason: `Private, loopback, CGNAT, or metadata host ${host} blocked` };
  }
  if (!host.includes('.')) {
    return { allowed: false, status: 'rejected_ssrf_single_label', reason: 'Single-label hostname blocked' };
  }
  // Reject bare public IPv4 literals unless domain name (prevents IP-literal bypasses)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return { allowed: false, status: 'rejected_ssrf_raw_ip', reason: 'Raw IP literal host blocked; provide public domain' };
  }
  return { allowed: true, status: 'valid_public_candidate_not_fetched', reason: null };
}

/**
 * Evaluates whether the declared offer carries enough concrete commercial substance
 * to produce sector or archetype intelligence instead of honest initial orientation.
 */
export function assessOfferSufficiency(offerDescription, industry) {
  const combined = `${offerDescription || ''} ${industry || ''}`.trim();
  const norm = normalizeText(combined);
  const tokens = norm
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const specificTokens = tokens.filter((t) => !GENERIC_VAGUE_TOKENS.has(t));

  if (!combined || combined.length < 8) {
    return { sufficient: false, reasonCode: 'offer_too_short', matchedSignals: specificTokens };
  }
  if (specificTokens.length === 0) {
    return { sufficient: false, reasonCode: 'offer_generic_only', matchedSignals: [] };
  }
  // Single vague token without industry or second concrete domain word
  if (specificTokens.length === 1 && !industry && norm.length < 22) {
    return { sufficient: false, reasonCode: 'offer_underspecified_single_term', matchedSignals: specificTokens };
  }
  return { sufficient: true, reasonCode: 'offer_identifiable', matchedSignals: specificTokens.slice(0, 8) };
}

export function sanitizeIntakePayloadV11(intake) {
  const flags = [];
  const cleanField = (val, maxLen) => {
    const r = sanitizePlainText(val, maxLen);
    if (r.flagged) flags.push(...r.flags);
    return r.value;
  };

  const urlCheck = validatePublicUrlOffline(intake.websiteUrl);
  if (!urlCheck.allowed) flags.push(`url:${urlCheck.status}`);

  const cleanOffer = cleanField(intake.answers.offer.description, 500);
  const cleanIndustry = cleanField(intake.answers.offer.industry, 120);

  const sanitized = {
    schemaVersion: intake.schemaVersion,
    locale: intake.locale,
    businessName: cleanField(intake.businessName, 160) || (intake.locale === 'en' ? 'Business to confirm' : 'Negocio por confirmar'),
    websiteUrl: urlCheck.allowed ? intake.websiteUrl : null,
    answers: {
      offer: {
        description: cleanOffer || (intake.locale === 'en' ? 'Offer to clarify' : 'Oferta por precisar'),
        industry: cleanIndustry
      },
      buyer: {
        profile: intake.answers.buyer.profile,
        description: cleanField(intake.answers.buyer.description, 500),
        segments: (intake.answers.buyer.segments || []).map((s) => ({
          kind: s.kind,
          description: cleanField(s.description, 500)
        }))
      },
      motivation: cleanField(intake.answers.motivation, 500),
      goal: intake.answers.goal,
      obstacle: intake.answers.obstacle,
      channels: Array.isArray(intake.answers.channels) ? [...intake.answers.channels] : null,
      handling: intake.answers.handling
    }
  };

  const offerSufficiency = assessOfferSufficiency(cleanOffer, cleanIndustry);

  return {
    sanitized,
    sanitizationApplied: flags.length > 0,
    securityFlags: [...new Set(flags)],
    urlCheck,
    offerSufficiency
  };
}
