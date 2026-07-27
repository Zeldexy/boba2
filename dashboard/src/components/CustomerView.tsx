import { useState, useMemo } from "react";
import type { Finding, AlertLog, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, alertStatusDisplay } from "../types";
import { isOverdue } from "../portfolio";
import type { PortfolioCompany, PortfolioProduct } from "../portfolio";
import { RowDetail } from "./RowDetail";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      style={{
        background: SEVERITY_BG[severity],
        color: SEVERITY_COLORS[severity],
        padding: "2px 8px",
        borderRadius: 4,
        fontSize: "0.72rem",
        fontWeight: 600,
        textTransform: "uppercase",
        letterSpacing: "0.03em",
        whiteSpace: "nowrap",
      }}
    >
      {severity}
    </span>
  );
}

// ─── One product card ─────────────────────────────────────────────────────────

function ProductCard({
  product,
  alertMap,
}: {
  product: PortfolioProduct;
  alertMap: Map<string, AlertLog>;
}) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const selectedFinding = useMemo(
    () =>
      product.findings.find(
        (f) => `${f.partner_id}:${f.product_id}:${f.regulation}` === selectedRowId
      ),
    [selectedRowId, product.findings]
  );

  return (
    <div className="cv-product-group cv-product-wide">
      <div className="cv-product-header">
        <div className="cv-product-title">
          <span className="cv-product-name">{product.product}</span>
          <span className="cv-product-id">{product.productId}</span>
        </div>
        <div className="cv-product-meta">
          {product.overdueCount > 0 && (
            <span className="overdue-tag">{product.overdueCount} overdue</span>
          )}
          <span className="cv-product-count">
            {product.findings.length} finding
            {product.findings.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="findings-table cv-table">
          <thead>
            <tr>
              <th>Regulation</th>
              <th>Gap</th>
              <th>Deadline</th>
              <th>Severity</th>
              <th>Source</th>
              <th>Alert</th>
            </tr>
          </thead>
          <tbody>
            {product.findings.map((f) => {
              const rowId = `${f.partner_id}:${f.product_id}:${f.regulation}`;
              const overdue = isOverdue(f.deadline);
              const alertEntry = alertMap.get(f.product_id);
              const isSelected = selectedRowId === rowId;

              return (
                <tr
                  key={rowId}
                  className={`finding-row ${isSelected ? "row-selected" : ""}`}
                  onClick={() => setSelectedRowId(isSelected ? null : rowId)}
                >
                  <td className="cell-regulation" title={f.regulation}>
                    {f.regulation}
                  </td>
                  <td className="cell-gap" title={f.gap}>
                    {f.gap.length > 100 ? f.gap.slice(0, 100) + "…" : f.gap}
                  </td>
                  <td
                    className="cell-deadline"
                    style={overdue ? { color: "#dc2626", fontWeight: 600 } : {}}
                  >
                    {f.deadline ?? "—"}
                    {overdue && <span className="overdue-tag">overdue</span>}
                  </td>
                  <td className="cell-severity">
                    <SeverityBadge severity={f.severity} />
                  </td>
                  <td className="cell-source">
                    <a
                      href={f.source_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="source-link"
                      title={f.source_url}
                    >
                      Source ↗
                    </a>
                  </td>
                  <td className="cell-alert">
                    {alertEntry ? (
                      <span
                        className={`alert-dot ${alertStatusDisplay(alertEntry.status).cls}`}
                        title={`${alertEntry.channel} · ${alertEntry.status} · ${alertEntry.sent_at}`}
                      >
                        {alertStatusDisplay(alertEntry.status).symbol}
                      </span>
                    ) : (
                      <span className="alert-dot alert-none">–</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedFinding && (
        <RowDetail
          finding={selectedFinding}
          alertEntry={alertMap.get(selectedFinding.product_id)}
        />
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface CustomerViewProps {
  /** This tenant's slice of the derived portfolio. */
  company: PortfolioCompany;
  alertMap: Map<string, AlertLog>;
}

export function CustomerView({ company, alertMap }: CustomerViewProps) {
  const [search, setSearch] = useState("");

  const products = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return company.products;
    return company.products
      .map((p) => ({
        ...p,
        findings: p.findings.filter(
          (f: Finding) =>
            p.product.toLowerCase().includes(q) ||
            f.regulation.toLowerCase().includes(q) ||
            f.gap.toLowerCase().includes(q)
        ),
      }))
      .filter((p) => p.findings.length > 0);
  }, [company.products, search]);

  const highCount = company.products
    .flatMap((p) => p.findings)
    .filter((f) => f.severity === "high").length;

  return (
    <div className="customer-view">
      {/* Company banner */}
      <div className="cv-banner">
        <div className="cv-banner-left">
          <span className="cv-company">{company.company}</span>
          <span className="cv-sub">
            {company.partnerId} · alerts to {company.contact} via {company.channel}
          </span>
        </div>
        <div className="cv-stats">
          <div className="cv-stat">
            <span className={`cv-stat-num ${highCount > 0 ? "cv-stat-high" : ""}`}>
              {highCount}
            </span>
            <span className="cv-stat-label">High severity</span>
          </div>
          <div className="cv-stat">
            <span
              className={`cv-stat-num ${company.overdueCount > 0 ? "cv-stat-high" : ""}`}
            >
              {company.overdueCount}
            </span>
            <span className="cv-stat-label">Overdue</span>
          </div>
          <div className="cv-stat">
            <span className="cv-stat-num">{company.findingCount}</span>
            <span className="cv-stat-label">Total gaps</span>
          </div>
          <div className="cv-stat">
            <span className="cv-stat-num">{company.products.length}</span>
            <span className="cv-stat-label">Products</span>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="cv-search-row">
        <input
          className="search-input cv-search"
          type="text"
          placeholder="Filter by product, regulation or gap…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button className="btn-clear" onClick={() => setSearch("")}>
            Clear
          </button>
        )}
      </div>

      {products.length === 0 ? (
        <div className="empty-state">
          {search
            ? "No findings match that filter."
            : "No open compliance findings for your products."}
        </div>
      ) : (
        <div className="cv-product-list">
          {products.map((p) => (
            <ProductCard key={p.productId} product={p} alertMap={alertMap} />
          ))}
        </div>
      )}
    </div>
  );
}
