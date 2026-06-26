import type { Finding, AlertLog } from "./types";

// ─── Base URLs (injected at build time via Vite env vars) ─────────────────────
// During local dev the Vite proxy rewrites /api/* so no CORS issues arise.
// In production set VITE_ASSESSMENT_URL / VITE_ALERTING_URL and rebuild.

const ASSESSMENT_BASE =
  (import.meta.env.VITE_ASSESSMENT_URL as string | undefined) ?? "";
const ALERTING_BASE =
  (import.meta.env.VITE_ALERTING_URL as string | undefined) ?? "";

// If the env var is set we call the service directly; if not we go through the
// Vite dev proxy at /api/... which rewrites to the correct backend port.
const findingsUrl = ASSESSMENT_BASE
  ? `${ASSESSMENT_BASE}/findings`
  : "/api/findings";
const alertsUrl = ALERTING_BASE
  ? `${ALERTING_BASE}/alerts`
  : "/api/alerts";
const assessmentHealthUrl = ASSESSMENT_BASE
  ? `${ASSESSMENT_BASE}/health`
  : "/api/health/assessment";
const alertingHealthUrl = ALERTING_BASE
  ? `${ALERTING_BASE}/health`
  : "/api/health/alerting";

const TIMEOUT_MS = 10_000;

async function fetchWithTimeout(url: string, ms = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function fetchFindings(): Promise<Finding[]> {
  const res = await fetchWithTimeout(findingsUrl);
  if (!res.ok) throw new Error(`GET /findings → ${res.status}`);
  return (await res.json()) as Finding[];
}

export async function fetchAlerts(): Promise<AlertLog[]> {
  const res = await fetchWithTimeout(alertsUrl);
  if (!res.ok) throw new Error(`GET /alerts → ${res.status}`);
  return (await res.json()) as AlertLog[];
}

export async function pingAssessment(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(assessmentHealthUrl, 2_000);
    return res.ok;
  } catch {
    return false;
  }
}

export async function pingAlerting(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(alertingHealthUrl, 2_000);
    return res.ok;
  } catch {
    return false;
  }
}
