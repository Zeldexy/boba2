// ─── API configuration ────────────────────────────────────────────────────────
// The single source of truth for backend locations. Every base URL in the app
// resolves here — never hardcode a service URL in a component or hook.
//
// Override per environment with VITE_EXTRACTION_URL / VITE_ASSESSMENT_URL /
// VITE_ALERTING_URL (see .env.example). CORS is enabled on all three services,
// so the browser calls them directly — no dev proxy involved.

export const API_BASE = {
  /** EU regulations — the obligation store. */
  extraction: import.meta.env.VITE_EXTRACTION_URL ?? "http://localhost:8081",
  /** Compliance findings — the gaps. */
  assessment: import.meta.env.VITE_ASSESSMENT_URL ?? "http://localhost:8082",
  /** Alert dispatch, delivery log, and the full-pipeline refresh. */
  alerting: import.meta.env.VITE_ALERTING_URL ?? "http://localhost:8083",
} as const;

export const TIMEOUT = {
  /** Reads hit Postgres and return in ~200 ms. */
  read: 15_000,
  /** POST /refresh re-fetches EUR-Lex, re-assesses, and emails — 20–60 s. */
  write: 120_000,
  /** Liveness probes must never block the UI. */
  health: 2_000,
} as const;

/** How often findings and the delivery log re-poll in the background. */
export const POLL_MS = 30_000;

/** How long a toast stays on screen. */
export const TOAST_MS = 7_000;
