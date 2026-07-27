import type { Finding } from "../types";

const TODAY = new Date().toISOString().slice(0, 10);

interface StatStripProps {
  /** Findings currently visible after filtering. */
  findings: Finding[];
}

/** Compact horizontal KPI strip that sits beside the tab bar. */
export function StatStrip({ findings }: StatStripProps) {
  const high = findings.filter((f) => f.severity === "high").length;
  const overdue = findings.filter((f) => !!f.deadline && f.deadline < TODAY).length;
  const companies = new Set(findings.map((f) => f.partner_id)).size;
  const products = new Set(findings.map((f) => f.product_id)).size;

  return (
    <div className="stat-strip">
      <div className="stat-cell">
        <span className="stat-num">{findings.length}</span>
        <span className="stat-label">Findings</span>
      </div>
      <div className="stat-cell">
        <span className={`stat-num ${high > 0 ? "stat-num-alert" : ""}`}>{high}</span>
        <span className="stat-label">High</span>
      </div>
      <div className="stat-cell">
        <span className={`stat-num ${overdue > 0 ? "stat-num-warn" : ""}`}>{overdue}</span>
        <span className="stat-label">Overdue</span>
      </div>
      <div className="stat-cell">
        <span className="stat-num">{companies}</span>
        <span className="stat-label">Companies</span>
      </div>
      <div className="stat-cell">
        <span className="stat-num">{products}</span>
        <span className="stat-label">Products</span>
      </div>
    </div>
  );
}
