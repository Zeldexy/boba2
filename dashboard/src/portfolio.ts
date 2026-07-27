// ─── Portfolio derived from live findings ─────────────────────────────────────
// The backend exposes no partner/portfolio endpoint, so the company → product
// tree is derived from GET /findings. Contact and channel come from the finding's
// own `alert` block, which is what the alerting service would actually send to.
//
// Consequence: only companies that currently have at least one open finding are
// known to the UI. That is intentional — this dashboard shows live gaps, not a
// static customer list.

import type { AlertChannel, Finding, Severity } from "./types";
import { SEVERITY_ORDER } from "./types";

export const TODAY = new Date().toISOString().slice(0, 10);

export function isOverdue(deadline: string | null): boolean {
  return !!deadline && deadline < TODAY;
}

const SEVERITY_LABELS: Severity[] = ["high", "medium", "low"];

/** Turn a SEVERITY_ORDER rank back into its label. */
export function severityLabel(rank: number): Severity {
  return SEVERITY_LABELS[rank] ?? "low";
}

/** Findings sorted by deadline (soonest first, nulls last), then severity. */
export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const da = a.deadline ?? "9999-12-31";
    const db = b.deadline ?? "9999-12-31";
    if (da !== db) return da < db ? -1 : 1;
    return (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99);
  });
}

export interface PortfolioProduct {
  productId: string;
  product: string;
  findings: Finding[];
  /** SEVERITY_ORDER rank of the worst finding (lower = worse). */
  worstSeverity: number;
  /** Soonest non-null deadline across this product's findings. */
  nextDeadline: string | null;
  overdueCount: number;
}

export interface PortfolioCompany {
  partnerId: string;
  company: string;
  products: PortfolioProduct[];
  findingCount: number;
  worstSeverity: number;
  nextDeadline: string | null;
  overdueCount: number;
  /** Destination the alerting service uses, taken from finding.alert.to. */
  contact: string;
  channel: AlertChannel;
}

function earlier(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}

/**
 * Group findings into company → product → finding.
 * Companies sort worst-severity first, then by soonest deadline, then by name.
 */
export function derivePortfolio(findings: Finding[]): PortfolioCompany[] {
  const companies = new Map<string, PortfolioCompany>();

  for (const f of findings) {
    let c = companies.get(f.partner_id);
    if (!c) {
      c = {
        partnerId: f.partner_id,
        company: f.company,
        products: [],
        findingCount: 0,
        worstSeverity: 99,
        nextDeadline: null,
        overdueCount: 0,
        contact: f.alert.to,
        channel: f.alert.channel,
      };
      companies.set(f.partner_id, c);
    }

    let p = c.products.find((x) => x.productId === f.product_id);
    if (!p) {
      p = {
        productId: f.product_id,
        product: f.product,
        findings: [],
        worstSeverity: 99,
        nextDeadline: null,
        overdueCount: 0,
      };
      c.products.push(p);
    }

    p.findings.push(f);

    const sev = SEVERITY_ORDER[f.severity] ?? 99;
    if (sev < p.worstSeverity) p.worstSeverity = sev;
    if (sev < c.worstSeverity) c.worstSeverity = sev;

    p.nextDeadline = earlier(p.nextDeadline, f.deadline);
    c.nextDeadline = earlier(c.nextDeadline, f.deadline);

    if (isOverdue(f.deadline)) {
      p.overdueCount++;
      c.overdueCount++;
    }
    c.findingCount++;
  }

  for (const c of companies.values()) {
    c.products.sort(
      (a, b) =>
        a.worstSeverity - b.worstSeverity || a.product.localeCompare(b.product)
    );
    for (const p of c.products) p.findings = sortFindings(p.findings);
  }

  return [...companies.values()].sort(
    (a, b) =>
      a.worstSeverity - b.worstSeverity ||
      (a.nextDeadline ?? "9999-12-31").localeCompare(b.nextDeadline ?? "9999-12-31") ||
      a.company.localeCompare(b.company)
  );
}
