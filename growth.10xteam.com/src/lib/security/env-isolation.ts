export class IsolationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "IsolationError";
    this.status = status;
    this.code = code;
  }
}

export type EnvRecord = Record<string, string | undefined>;
export type RuntimeEnvName = "production" | "preview" | "development" | "test";
export type WebhookMode = "full" | "location_update_only";

const VALID_GHL_ID = /^[A-Za-z0-9_-]{4,128}$/;
const VALID_REF = /^[a-z0-9]{10,40}$/;
const ALLOWED_VERCEL_ENVS = new Set<string>(["production", "preview", "development"]);
const ALLOWED_LOCAL_NODE_ENVS = new Set<string>(["production", "development", "test"]);
const ALLOWED_CALLBACK_PATHS = new Set<string>([
  "/api/connections/callback",
  "/api/ghl/oauth/callback",
]);
const SUPABASE_ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

export function isLoopbackHostname(hostname: unknown): boolean {
  if (!hostname || typeof hostname !== "string") return false;
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h === "0.0.0.0" ||
    h === "::" ||
    h === "::1" ||
    h === "0:0:0:0:0:0:0:1" ||
    h === "0:0:0:0:0:0:0:0" ||
    h === "::ffff:127.0.0.1" ||
    h === "::ffff:0:0" ||
    h === "::ffff:0.0.0.0"
  ) {
    return true;
  }
  if (/^::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(h)) return true;
  return /^127(?:\.\d{1,3}){3}$/.test(h);
}

export function resolveRuntimeEnv(env: EnvRecord = process.env): {
  env: RuntimeEnvName;
  source: "vercel" | "node";
  isVercel: boolean;
  allowLoopback: boolean;
} {
  const hasVercelFlag = String(env.VERCEL ?? "").trim() === "1";
  const hasVercelEnvKey =
    Object.prototype.hasOwnProperty.call(env, "VERCEL_ENV") &&
    env.VERCEL_ENV !== undefined;

  if (hasVercelEnvKey || hasVercelFlag) {
    if (!hasVercelEnvKey || typeof env.VERCEL_ENV !== "string") {
      throw new IsolationError(
        503,
        "MISSING_VERCEL_ENV",
        "Entorno Vercel sin VERCEL_ENV declarado; operación bloqueada por aislamiento.",
      );
    }
    const normalized = env.VERCEL_ENV.trim().toLowerCase();
    if (!ALLOWED_VERCEL_ENVS.has(normalized)) {
      throw new IsolationError(
        503,
        "UNKNOWN_VERCEL_ENV",
        "Entorno Vercel desconocido o no autorizado; operación bloqueada por aislamiento.",
      );
    }
    return {
      env: normalized as RuntimeEnvName,
      source: "vercel",
      isVercel: true,
      allowLoopback: normalized === "development" && !hasVercelFlag,
    };
  }

  const hasNodeEnv =
    Object.prototype.hasOwnProperty.call(env, "NODE_ENV") &&
    typeof env.NODE_ENV === "string" &&
    env.NODE_ENV.trim() !== "";

  if (!hasNodeEnv) {
    throw new IsolationError(
      503,
      "UNKNOWN_RUNTIME_ENV",
      "Entorno de ejecución no declarado; operación bloqueada por aislamiento.",
    );
  }

  const normalizedNode = String(env.NODE_ENV).trim().toLowerCase();
  if (!ALLOWED_LOCAL_NODE_ENVS.has(normalizedNode)) {
    throw new IsolationError(
      503,
      "UNKNOWN_RUNTIME_ENV",
      "Entorno NODE_ENV desconocido o no autorizado; operación bloqueada por aislamiento.",
    );
  }

  return {
    env: normalizedNode as RuntimeEnvName,
    source: "node",
    isVercel: false,
    allowLoopback: normalizedNode === "development" || normalizedNode === "test",
  };
}

export function parseStrictPublicOrigin(
  rawOrigin: unknown,
  options: { runtimeEnv: RuntimeEnvName; allowLoopback?: boolean },
): string {
  const { runtimeEnv, allowLoopback = false } = options;
  if (typeof rawOrigin !== "string" || !rawOrigin.trim()) {
    throw new IsolationError(
      503,
      "MISSING_PUBLIC_ORIGIN",
      "Falta declarar ONBOARDING_PUBLIC_ORIGIN válido para el entorno.",
    );
  }
  const trimmed = rawOrigin.trim();
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    throw new IsolationError(
      503,
      "INVALID_PUBLIC_ORIGIN",
      "ONBOARDING_PUBLIC_ORIGIN no tiene formato de origen válido.",
    );
  }

  const loopback = isLoopbackHostname(u.hostname);
  if (
    loopback &&
    (!allowLoopback || runtimeEnv === "production" || runtimeEnv === "preview")
  ) {
    throw new IsolationError(
      503,
      runtimeEnv === "production"
        ? "PROD_LOOPBACK_ORIGIN_FORBIDDEN"
        : "PREVIEW_LOOPBACK_ORIGIN_FORBIDDEN",
      "Origen loopback prohibido en este entorno.",
    );
  }

  if (u.username || u.password || u.search || u.hash || trimmed !== u.origin) {
    throw new IsolationError(
      503,
      "INVALID_PUBLIC_ORIGIN",
      "ONBOARDING_PUBLIC_ORIGIN debe ser un origen canónico exacto sin ruta, query ni credenciales.",
    );
  }

  const mustBeHttps =
    runtimeEnv === "production" || runtimeEnv === "preview" || !loopback;
  if (mustBeHttps && u.protocol !== "https:") {
    throw new IsolationError(
      503,
      "INVALID_PUBLIC_ORIGIN_PROTOCOL",
      "ONBOARDING_PUBLIC_ORIGIN debe usar HTTPS.",
    );
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new IsolationError(
      503,
      "INVALID_PUBLIC_ORIGIN_PROTOCOL",
      "Protocolo no permitido en ONBOARDING_PUBLIC_ORIGIN.",
    );
  }

  return u.origin;
}

export function extractSupabaseRef(urlString: unknown): string | null {
  if (!urlString || typeof urlString !== "string") return null;
  try {
    const u = new URL(urlString.trim());
    if (u.username || u.password || u.search || u.hash) return null;
    if (u.pathname !== "" && u.pathname !== "/") return null;
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (isLoopbackHostname(u.hostname)) {
      return "local-loopback";
    }
    if (u.protocol !== "https:") return null;
    const m = u.hostname.match(/^([a-z0-9]{10,40})\.supabase\.co$/i);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function parseRefList(raw: unknown): Set<string> {
  return new Set(
    String(raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s === "local-loopback" || VALID_REF.test(s)),
  );
}

export function validOAuthReturnStrict(
  redirectUri: unknown,
  requestUrl: unknown,
  options: {
    runtimeEnv?: string;
    requireHttps?: boolean;
    allowLoopback?: boolean;
    expectedPublicOrigin?: string;
  } = {},
): boolean {
  const {
    runtimeEnv = "production",
    requireHttps = true,
    allowLoopback = false,
    expectedPublicOrigin = "",
  } = options;

  if (typeof redirectUri !== "string" || typeof requestUrl !== "string") {
    return false;
  }
  if (!redirectUri || !requestUrl) return false;

  const envNorm = String(runtimeEnv).trim().toLowerCase();
  if (!ALLOWED_VERCEL_ENVS.has(envNorm) && envNorm !== "test") return false;

  const effectiveAllowLoopback =
    allowLoopback === true &&
    requireHttps === false &&
    (envNorm === "development" || envNorm === "test");

  try {
    const req = new URL(requestUrl);
    const red = new URL(redirectUri);

    if (req.username || req.password || red.username || red.password) return false;
    if (red.hash) return false;

    const reqLoopback = isLoopbackHostname(req.hostname);
    const redLoopback = isLoopbackHostname(red.hostname);

    if ((reqLoopback || redLoopback) && !effectiveAllowLoopback) {
      return false;
    }

    const bothLoopback = reqLoopback && redLoopback;
    if (requireHttps || !bothLoopback) {
      if (req.protocol !== "https:" || red.protocol !== "https:") return false;
    } else if (
      (req.protocol !== "https:" && req.protocol !== "http:") ||
      (red.protocol !== "https:" && red.protocol !== "http:")
    ) {
      return false;
    }

    if (req.origin !== red.origin) return false;
    if (!ALLOWED_CALLBACK_PATHS.has(red.pathname)) return false;
    if (req.pathname !== red.pathname) return false;

    const originMandatory = envNorm === "production" || envNorm === "preview";
    if (originMandatory && !String(expectedPublicOrigin ?? "").trim()) {
      return false;
    }

    if (String(expectedPublicOrigin ?? "").trim()) {
      const canonicalPublicOrigin = parseStrictPublicOrigin(expectedPublicOrigin, {
        runtimeEnv: envNorm as RuntimeEnvName,
        allowLoopback: effectiveAllowLoopback,
      });
      if (red.origin !== canonicalPublicOrigin) return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function assertValidTenantIds(input: {
  companyId: unknown;
  locationId: unknown;
  allowedCompanyId: unknown;
  allowedLocationIds?: string | string[];
}): void {
  const { companyId, locationId, allowedCompanyId, allowedLocationIds } = input;
  if (!VALID_GHL_ID.test(String(companyId ?? ""))) {
    throw new IsolationError(400, "INVALID_COMPANY_ID", "Identificador de compañía inválido.");
  }
  if (!VALID_GHL_ID.test(String(locationId ?? ""))) {
    throw new IsolationError(400, "INVALID_LOCATION_ID", "Identificador de subcuenta inválido.");
  }
  if (!VALID_GHL_ID.test(String(allowedCompanyId ?? ""))) {
    throw new IsolationError(503, "MISSING_ALLOWED_COMPANY", "Compañía autorizada no configurada.");
  }
  if (companyId !== allowedCompanyId) {
    throw new IsolationError(403, "FOREIGN_COMPANY_ID", "La compañía no corresponde al entorno autorizado.");
  }
  if (allowedLocationIds !== undefined) {
    const allowed = new Set(
      (Array.isArray(allowedLocationIds)
        ? allowedLocationIds
        : String(allowedLocationIds).split(",")
      )
        .map((v) => v.trim())
        .filter((v) => VALID_GHL_ID.test(v)),
    );
    if (allowed.size === 0) {
      throw new IsolationError(503, "MISSING_ALLOWED_LOCATIONS", "Lista de subcuentas autorizadas vacía.");
    }
    if (!allowed.has(String(locationId))) {
      throw new IsolationError(403, "FOREIGN_LOCATION_ID", "La subcuenta no está autorizada en este entorno.");
    }
  }
}

export function assertIsolatedSupabaseTarget(
  env: EnvRecord = process.env,
  options: {
    requireCallbackMatch?: boolean;
    redirectUri?: string;
    requestUrl?: string;
    expectedPublicOrigin?: string;
  } = {},
): {
  env: RuntimeEnvName;
  isolated: true;
  targetClass: "production" | "lab" | "local";
  publicOrigin: string | null;
} {
  const runtime = resolveRuntimeEnv(env);
  const runtimeEnv = runtime.env;

  const targetRef = extractSupabaseRef(env.NEXT_PUBLIC_SUPABASE_URL);
  const secondaryUrl = env.SUPABASE_URL;
  if (secondaryUrl !== undefined && String(secondaryUrl).trim() !== "") {
    const secondaryRef = extractSupabaseRef(secondaryUrl);
    if (!secondaryRef || secondaryRef !== targetRef) {
      throw new IsolationError(
        503,
        "SUPABASE_URL_MISMATCH",
        "Conflicto entre NEXT_PUBLIC_SUPABASE_URL y SUPABASE_URL; operación bloqueada.",
      );
    }
  }

  const prodRef = String(env.PRODUCTION_SUPABASE_REF ?? "").trim().toLowerCase();
  const labRefs = parseRefList(env.LAB_SUPABASE_ALLOWED_REFS);

  if (!targetRef) {
    throw new IsolationError(
      503,
      "SUPABASE_TARGET_UNVERIFIED",
      "Destino de base de datos no verificable; operación bloqueada por aislamiento.",
    );
  }

  if (!prodRef || !VALID_REF.test(prodRef)) {
    throw new IsolationError(
      503,
      "MISSING_PROD_REF_GUARD",
      "Falta declarar PRODUCTION_SUPABASE_REF válido para acreditar aislamiento del entorno.",
    );
  }

  if (labRefs.has(prodRef)) {
    throw new IsolationError(
      503,
      "PROD_REF_IN_LAB_ALLOWLIST",
      "Configuración inválida: el ref de producción aparece en la allowlist LAB.",
    );
  }

  let targetClass: "production" | "lab" | "local";
  let validatedPublicOrigin: string | null = null;

  if (runtimeEnv === "production") {
    const rawPublicOrigin = options.expectedPublicOrigin ?? env.ONBOARDING_PUBLIC_ORIGIN;
    validatedPublicOrigin = parseStrictPublicOrigin(rawPublicOrigin, {
      runtimeEnv: "production",
      allowLoopback: false,
    });

    if (targetRef === "local-loopback") {
      throw new IsolationError(
        503,
        "PROD_LOOPBACK_FORBIDDEN",
        "Destino loopback prohibido en entorno de producción.",
      );
    }
    if (
      env.GHL_LAB_ACCESS_TOKEN ||
      env.GHL_LAB_LOCATION_ID ||
      env.GHL_LAB_LOCATION_IDS ||
      env.ONBOARDING_QA_QUICK_PLAN_ENABLED === "true" ||
      env.ONBOARDING_QA_SESSION_ID
    ) {
      throw new IsolationError(
        503,
        "PROD_LAB_CONTAMINATION",
        "Configuración LAB/QA detectada en entorno de producción; operación bloqueada.",
      );
    }
    if (targetRef !== prodRef) {
      throw new IsolationError(
        503,
        "PROD_REF_MISMATCH",
        "El destino de base de datos no coincide con el ref autorizado de producción.",
      );
    }
    targetClass = "production";
  } else {
    if (runtimeEnv === "preview" && targetRef === "local-loopback") {
      throw new IsolationError(
        503,
        "PREVIEW_LOOPBACK_FORBIDDEN",
        "Destino loopback prohibido en entorno Preview.",
      );
    }
    if (targetRef === prodRef) {
      throw new IsolationError(
        503,
        "PREVIEW_PROD_DB_COLLISION",
        "Bloqueado: Preview/LAB apunta a la base de datos de producción. Cero escrituras permitidas.",
      );
    }
    if (labRefs.size === 0 || !labRefs.has(targetRef)) {
      throw new IsolationError(
        503,
        "LAB_TARGET_NOT_ALLOWLISTED",
        "Bloqueado: el destino Supabase no figura en LAB_SUPABASE_ALLOWED_REFS.",
      );
    }

    const rawPublicOrigin = options.expectedPublicOrigin ?? env.ONBOARDING_PUBLIC_ORIGIN;
    if (typeof rawPublicOrigin === "string" && rawPublicOrigin.trim() !== "") {
      validatedPublicOrigin = parseStrictPublicOrigin(rawPublicOrigin, {
        runtimeEnv,
        allowLoopback: runtime.allowLoopback,
      });
    } else if (runtimeEnv === "preview" && options.requireCallbackMatch) {
      throw new IsolationError(
        503,
        "MISSING_PUBLIC_ORIGIN",
        "Falta ONBOARDING_PUBLIC_ORIGIN HTTPS válido para validar callbacks en Preview.",
      );
    }

    targetClass = targetRef === "local-loopback" ? "local" : "lab";
  }

  if (options.requireCallbackMatch) {
    const requireHttps = runtimeEnv === "production" || runtimeEnv === "preview";
    const ok = validOAuthReturnStrict(options.redirectUri, options.requestUrl, {
      runtimeEnv,
      requireHttps,
      allowLoopback: runtime.allowLoopback,
      expectedPublicOrigin: validatedPublicOrigin ?? "",
    });
    if (!ok) {
      throw new IsolationError(
        403,
        "OAUTH_CALLBACK_ORIGIN_MISMATCH",
        "El callback OAuth no coincide exactamente con el origen, protocolo o ruta autorizados del entorno.",
      );
    }
  }

  return {
    env: runtimeEnv,
    isolated: true,
    targetClass,
    publicOrigin: validatedPublicOrigin,
  };
}

export function assertStatelessWebhookEnv(env: EnvRecord = process.env): {
  env: RuntimeEnvName;
  mode: WebhookMode;
  stateless: boolean;
} {
  const runtime = resolveRuntimeEnv(env);
  const rawMode = String(env.GHL_WEBHOOK_MODE ?? "full").trim().toLowerCase();
  if (rawMode !== "location_update_only" && rawMode !== "full") {
    throw new IsolationError(
      503,
      "INVALID_WEBHOOK_MODE",
      "GHL_WEBHOOK_MODE inválido; operación bloqueada.",
    );
  }
  const mode = rawMode as WebhookMode;

  if (mode === "location_update_only" && runtime.env === "preview") {
    const leaked = SUPABASE_ENV_KEYS.filter((k) => Boolean(String(env[k] ?? "").trim()));
    if (leaked.length > 0) {
      throw new IsolationError(
        503,
        "PREVIEW_SUPABASE_ENV_FORBIDDEN",
        "Preview en modo stateless LocationUpdate no debe tener variables Supabase configuradas.",
      );
    }
  } else if (mode === "full" && runtime.env === "preview") {
    assertIsolatedSupabaseTarget(env);
  }

  return { env: runtime.env, mode, stateless: mode === "location_update_only" };
}
