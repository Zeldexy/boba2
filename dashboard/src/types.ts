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
export type AlertStatus = "sent" | "failed";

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

/** One record from the alerting_service audit log. */
export interface AlertLog {
  finding_id: string;
  partner_id: string;
  channel: AlertChannel;
  sent_at: string; // ISO datetime
  status: AlertStatus;
  message: string;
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
