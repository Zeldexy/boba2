import type {
  Finding,
  Requirement,
  Delivery,
  AlertLog,
  AlertChannel,
  RefreshResult,
} from "./types";

// ─── Base URLs ────────────────────────────────────────────────────────────────
// Centralized via Vite env vars (injected at build time). Defaults point at the
// local backend; override with VITE_EXTRACTION_URL / VITE_ASSESSMENT_URL /
// VITE_ALERTING_URL. CORS is enabled on every service so browser calls work
// directly — no dev proxy required.

const EXTRACTION_BASE =
  (import.meta.env.VITE_EXTRACTION_URL as string | undefined) ??
  "http://localhost:8081";
const ASSESSMENT_BASE =
  (import.meta.env.VITE_ASSESSMENT_URL as string | undefined) ??
  "http://localhost:8082";
const ALERTING_BASE =
  (import.meta.env.VITE_ALERTING_URL as string | undefined) ??
  "http://localhost:8083";

// Live EU sources mean the first call to findings/requirements/dispatch can take
// ~8–10s. Give those a generous timeout; health checks stay snappy.
const SLOW_TIMEOUT_MS = 30_000;
const HEALTH_TIMEOUT_MS = 2_000;

// ─── Low-level request helper ─────────────────────────────────────────────────

interface RequestOpts {
  method?: "GET" | "POST";
  body?: unknown;
  timeout?: number;
}

async function request<T>(url: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, timeout = SLOW_TIMEOUT_MS } = opts;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      signal: controller.signal,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out — the live source may be slow, please retry.");
    }
    throw new Error("Network error — is the backend running?");
  } finally {
    clearTimeout(id);
  }

  if (!res.ok) {
    // Live EU sources can return 502 with { "detail": "..." } when down.
    let detail = "";
    try {
      const data = (await res.json()) as { detail?: string };
      detail = data?.detail ?? "";
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 502) {
      throw new Error(
        detail || "Source temporarily unavailable — please retry in a moment."
      );
    }
    throw new Error(detail || `Request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

// ─── Extraction service (regulations) ─────────────────────────────────────────

export async function fetchRequirements(
  families?: string[]
): Promise<Requirement[]> {
  const qs =
    families && families.length
      ? "?" + families.map((f) => `family=${encodeURIComponent(f)}`).join("&")
      : "";
  return request<Requirement[]>(`${EXTRACTION_BASE}/requirements${qs}`);
}

export async function fetchRequirement(celex: string): Promise<Requirement> {
  return request<Requirement>(
    `${EXTRACTION_BASE}/requirements/${encodeURIComponent(celex)}`
  );
}

// ─── Assessment service (findings) ────────────────────────────────────────────

export async function fetchFindings(): Promise<Finding[]> {
  return request<Finding[]>(`${ASSESSMENT_BASE}/findings`);
}

// ─── Alerting service (delivery log + sending) ────────────────────────────────

/** Map a backend Delivery onto the AlertLog shape the UI already consumes.
 *  finding_id is "<partner_id>:<product_id>" so existing keying by product_id works. */
function deliveryToAlertLog(d: Delivery): AlertLog {
  return {
    finding_id: `${d.partner_id}:${d.product_id}`,
    partner_id: d.partner_id,
    channel: d.channel,
    sent_at: d.sent_at,
    status: d.status,
    message: d.message,
  };
}

export async function fetchAlerts(): Promise<AlertLog[]> {
  const deliveries = await request<Delivery[]>(`${ALERTING_BASE}/alerts/log`);
  return deliveries.map(deliveryToAlertLog);
}

export async function fetchAlertsForProduct(
  productId: string
): Promise<AlertLog[]> {
  const deliveries = await request<Delivery[]>(
    `${ALERTING_BASE}/alerts/log/${encodeURIComponent(productId)}`
  );
  return deliveries.map(deliveryToAlertLog);
}

interface SendOpts {
  limit?: number;
  onlyChannel?: AlertChannel;
}

function sendQuery({ limit, onlyChannel }: SendOpts): string {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set("limit", String(limit));
  if (onlyChannel) params.set("only_channel", onlyChannel);
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** Send one alert per supplied finding to finding.alert.to. */
export async function sendAlerts(
  findings: Finding[],
  opts: SendOpts = {}
): Promise<Delivery[]> {
  return request<Delivery[]>(`${ALERTING_BASE}/alerts${sendQuery(opts)}`, {
    method: "POST",
    body: findings,
  });
}

/** Fetch findings from the assessment service, then send alerts for all of them. */
export async function dispatchAll(opts: SendOpts = {}): Promise<Delivery[]> {
  return request<Delivery[]>(`${ALERTING_BASE}/dispatch${sendQuery(opts)}`, {
    method: "POST",
  });
}

/** Send a single test email (defaults to the configured inbox; ?to= overrides). */
export async function sendTestEmail(to?: string): Promise<Delivery> {
  const qs = to ? `?to=${encodeURIComponent(to)}` : "";
  return request<Delivery>(`${ALERTING_BASE}/test-email${qs}`, { method: "POST" });
}

/** Live-refresh laws → re-assess → email a summary; returns the refreshed findings. */
export async function refreshAll(to?: string): Promise<RefreshResult> {
  const qs = to ? `?to=${encodeURIComponent(to)}` : "";
  return request<RefreshResult>(`${ALERTING_BASE}/refresh${qs}`, { method: "POST" });
}

// ─── Health checks ────────────────────────────────────────────────────────────

async function ping(base: string): Promise<boolean> {
  try {
    await request<{ status: string }>(`${base}/health`, {
      timeout: HEALTH_TIMEOUT_MS,
    });
    return true;
  } catch {
    return false;
  }
}

export const pingExtraction = (): Promise<boolean> => ping(EXTRACTION_BASE);
export const pingAssessment = (): Promise<boolean> => ping(ASSESSMENT_BASE);
export const pingAlerting = (): Promise<boolean> => ping(ALERTING_BASE);
