// ─── Domain types ────────────────────────────────────────────────────────────
// Mirrors contracts/models.py and dataset/sample_expected_output.json

// ─── Role / session ───────────────────────────────────────────────────────────
export type UserRole = "admin" | "customer";

/** Mock session — swap this for real auth in production. */
export interface Session {
  role: UserRole;
  /** For customer role: the partner_id this user belongs to (e.g. "P006"). */
  partnerId: string | null;
  /** Display name shown in the header. */
  displayName: string;
}

export type Severity = "high" | "medium" | "low";
export type AlertChannel = "email" | "sms" | "whatsapp";
/** "simulated" = a credential is intentionally missing — informational, NOT a failure. */
export type AlertStatus = "sent" | "simulated" | "failed";
export type ChangeType = "new" | "amendment" | "correction";

/** Mirrors the extraction service's regulation_family enum. */
export type RegulationFamily =
  | "rohs" | "reach" | "weee" | "battery" | "ppwr" | "gpsr" | "red" | "espr"
  | "toy_safety" | "mdr" | "pops" | "epr" | "epr_packaging" | "energy_label"
  | "emc" | "lvd" | "machinery" | "atex" | "chemical_safety" | "cybersecurity"
  | "ai_act" | "cyber_resilience" | "data_act" | "nis2" | "product_liability"
  | "data_protection" | "other";

export interface AlertEmbed {
  channel: AlertChannel;
  to: string;
  message: string;
}

/** One compliance gap: a single product vs. a single requirement. */
export interface Finding {
  partner_id: string;
  company: string;
  product_id: string;
  product: string;
  regulation: string;
  requirement: string;
  source_url: string;
  gap: string;
  deadline: string | null; // ISO date string "YYYY-MM-DD" or null
  severity: Severity;
  recommended_action: string;
  alert: AlertEmbed;
}

/** One record from the alerting_service audit log (adapted from a backend Delivery). */
export interface AlertLog {
  finding_id: string;
  partner_id: string;
  channel: AlertChannel;
  sent_at: string; // ISO datetime
  status: AlertStatus;
  message: string;
}

// ─── Backend wire types (mirror the API contract exactly) ─────────────────────

/** Raw delivery record returned by POST /alerts, POST /dispatch, GET /alerts/log. */
export interface Delivery {
  product_id: string;
  partner_id: string;
  company: string;
  sent_at: string; // ISO datetime
  status: AlertStatus; // "sent" | "simulated" | "failed"
  channel: AlertChannel;
  to: string;
  message: string;
  sid: string | null;
  error: string | null;
  note: string | null;
}

/** Result of POST /refresh: live re-extraction + re-assessment + summary email. */
export interface RefreshResult {
  requirements_count: number;
  findings_count: number;
  email: Delivery;
  findings: Finding[];
}

export interface RequirementScope {
  categories: string[] | "all";
  substances: string[];
  markets: string[]; // ISO codes; "EU" = all 27
  conditions: string;
}

/** A single regulatory requirement from the extraction service. */
export interface Requirement {
  update_id: string;
  published_date: string; // YYYY-MM-DD
  source: string;
  source_url: string;
  celex: string | null;
  consolidation_date: string | null;
  access_timestamp: string; // ISO datetime, UTC
  regulation_family: RegulationFamily;
  reference: string | null;
  title: string;
  summary: string | null;
  change_type: ChangeType;
  effective_date: string | null;
  deadline_date: string | null;
  severity: Severity;
  action_required: string | null;
  scope: RequirementScope;
  corrects: string | null;
}

// ─── UI helpers ───────────────────────────────────────────────────────────────

export const SEVERITY_ORDER: Record<Severity, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export const SEVERITY_COLORS: Record<Severity, string> = {
  high: "#dc2626",
  medium: "#d97706",
  low: "#6b7280",
};

export const SEVERITY_BG: Record<Severity, string> = {
  high: "#fee2e2",
  medium: "#fef3c7",
  low: "#f3f4f6",
};

/** How an alert delivery status should render. "simulated" is a success, not a failure. */
export function alertStatusDisplay(status: AlertStatus): {
  cls: string;
  symbol: string;
  label: string;
} {
  if (status === "failed") return { cls: "alert-failed", symbol: "✗", label: "failed" };
  if (status === "simulated")
    return { cls: "alert-sent alert-simulated", symbol: "✓", label: "simulated" };
  return { cls: "alert-sent", symbol: "✓", label: "sent" };
}
