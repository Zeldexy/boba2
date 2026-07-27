import type {
  Finding,
  Requirement,
  Delivery,
  AlertLog,
  AlertChannel,
  RefreshResult,
} from "./types";
import { API_BASE, TIMEOUT } from "./config";

// ─── Error type ───────────────────────────────────────────────────────────────

/** Carries the HTTP status so callers can tell "empty store" from "broken". */
export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }

  /**
   * The services answer 503 when the database has not been populated yet
   * ({"detail": "...trigger POST /refresh..."}). That is an empty state, not a
   * failure — the UI should offer the refresh action rather than an error page.
   */
  get isEmptyStore(): boolean {
    return this.status === 503;
  }
}

export function isEmptyStoreError(err: unknown): boolean {
  return err instanceof ApiError && err.isEmptyStore;
}

// ─── Low-level request helper ─────────────────────────────────────────────────

interface RequestOpts {
  method?: "GET" | "POST";
  body?: unknown;
  timeout?: number;
}

async function request<T>(url: string, opts: RequestOpts = {}): Promise<T> {
  const { method = "GET", body, timeout = TIMEOUT.read } = opts;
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
      throw new ApiError("Request timed out — please retry.", null);
    }
    throw new ApiError("Network error — is the backend running?", null);
  } finally {
    clearTimeout(id);
  }

  if (!res.ok) {
    let detail = "";
    try {
      const data = (await res.json()) as { detail?: string };
      detail = data?.detail ?? "";
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 503) {
      throw new ApiError(
        detail || "No data yet — run a refresh to populate the store.",
        503
      );
    }
    if (res.status === 502) {
      throw new ApiError(
        detail || "Source temporarily unavailable — please retry in a moment.",
        502
      );
    }
    throw new ApiError(detail || `Request failed (${res.status})`, res.status);
  }

  return (await res.json()) as T;
}

// ─── Extraction service (regulations) ─────────────────────────────────────────

/** All in-force EU regulations. Optional repeatable `family` filter. */
export async function fetchRequirements(
  families?: string[]
): Promise<Requirement[]> {
  const qs =
    families && families.length
      ? "?" + families.map((f) => `family=${encodeURIComponent(f)}`).join("&")
      : "";
  return request<Requirement[]>(`${API_BASE.extraction}/requirements${qs}`);
}

export async function fetchRequirement(celex: string): Promise<Requirement> {
  return request<Requirement>(
    `${API_BASE.extraction}/requirements/${encodeURIComponent(celex)}`
  );
}

// ─── Assessment service (findings) ────────────────────────────────────────────

/** The latest persisted assessment run. */
export async function fetchFindings(): Promise<Finding[]> {
  return request<Finding[]>(`${API_BASE.assessment}/findings`);
}

// ─── Alerting service (delivery log + sending) ────────────────────────────────

/** Map a backend Delivery onto the AlertLog shape the UI consumes.
 *  finding_id is "<partner_id>:<product_id>" so keying by product_id works. */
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
  const deliveries = await request<Delivery[]>(`${API_BASE.alerting}/alerts/log`);
  return deliveries.map(deliveryToAlertLog);
}

export async function fetchAlertsForProduct(
  productId: string
): Promise<AlertLog[]> {
  const deliveries = await request<Delivery[]>(
    `${API_BASE.alerting}/alerts/log/${encodeURIComponent(productId)}`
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
  return request<Delivery[]>(`${API_BASE.alerting}/alerts${sendQuery(opts)}`, {
    method: "POST",
    body: findings,
    timeout: TIMEOUT.write,
  });
}

/** Send an alert for every current finding. */
export async function dispatchAll(opts: SendOpts = {}): Promise<Delivery[]> {
  return request<Delivery[]>(`${API_BASE.alerting}/dispatch${sendQuery(opts)}`, {
    method: "POST",
    timeout: TIMEOUT.write,
  });
}

/** Send a single test email (defaults to the configured inbox; ?to= overrides). */
export async function sendTestEmail(to?: string): Promise<Delivery> {
  const qs = to ? `?to=${encodeURIComponent(to)}` : "";
  return request<Delivery>(`${API_BASE.alerting}/test-email${qs}`, {
    method: "POST",
    timeout: TIMEOUT.write,
  });
}

/**
 * The full pipeline: live EUR-Lex fetch → store → re-assess → persist findings
 * → notify. Takes 20–60 s; always drive it from a button with a progress state.
 */
export async function notifyAll(to?: string): Promise<RefreshResult> {
  const qs = to ? `?to=${encodeURIComponent(to)}` : "";
  return request<RefreshResult>(`${API_BASE.alerting}/refresh${qs}`, {
    method: "POST",
    timeout: TIMEOUT.write,
  });
}

// ─── Health checks ────────────────────────────────────────────────────────────

async function ping(base: string): Promise<boolean> {
  try {
    await request<{ status: string }>(`${base}/health`, {
      timeout: TIMEOUT.health,
    });
    return true;
  } catch {
    return false;
  }
}

export const pingExtraction = (): Promise<boolean> => ping(API_BASE.extraction);
export const pingAssessment = (): Promise<boolean> => ping(API_BASE.assessment);
export const pingAlerting = (): Promise<boolean> => ping(API_BASE.alerting);
