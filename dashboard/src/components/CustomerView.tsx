import { useState, useMemo } from "react";
import type { Finding, AlertLog, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, alertStatusDisplay } from "../types";
import type { Partner, PartnerProduct } from "../data/partners.types";
import { RowDetail } from "./RowDetail";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TODAY = new Date().toISOString().slice(0, 10);

function isOverdue(deadline: string | null): boolean {
  return !!deadline && deadline < TODAY;
}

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

// ─── Substance tag ────────────────────────────────────────────────────────────

const SUBSTANCE_COLOR: Record<string, string> = {
  lead: "#dc2626",
  cadmium: "#dc2626",
  mercury: "#dc2626",
  DEHP: "#d97706",
  BPA: "#d97706",
  decaBDE: "#d97706",
  TBBPA: "#d97706",
  MCCP: "#d97706",
  PFAS_PFHxA: "#7c5cd8",
  dioxane: "#7c5cd8",
};

function SubstanceTag({ name }: { name: string }) {
  const color = SUBSTANCE_COLOR[name] ?? "#6b7280";
  return (
    <span
      style={{
        display: "inline-block",
        background: color + "1a",
        color,
        border: `1px solid ${color}44`,
        borderRadius: 3,
        padding: "1px 6px",
        fontSize: "0.68rem",
        fontWeight: 600,
        whiteSpace: "nowrap",
        fontFamily: "monospace",
      }}
    >
      {name}
    </span>
  );
}

function StreamTag({ name }: { name: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        background: "#eff6ff",
        color: "#1d4ed8",
        border: "1px solid #bfdbfe",
        borderRadius: 3,
        padding: "1px 6px",
        fontSize: "0.68rem",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {name}
    </span>
  );
}

// ─── Product impact grid ──────────────────────────────────────────────────────

function ProductImpactGrid({
  product,
  findings,
  alertMap,
}: {
  product: PartnerProduct;
  findings: Finding[];
  alertMap: Map<string, AlertLog>;
}) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const selectedFinding = useMemo(
    () => findings.find((f) => `${f.partner_id}:${f.product_id}:${f.regulation}` === selectedRowId),
    [selectedRowId, findings]
  );

  return (
    <div className="cv-product-group">
      {/* Header */}
      <div className="cv-product-header">
        <div className="cv-product-title">
          <span className="cv-product-name">{product.name}</span>
          <span className="cv-product-id">{product.product_id}</span>
          <span className="cv-category-tag">{product.category}</span>
        </div>
        <div className="cv-product-meta">
          {product.has_battery && (
            <span className="cv-meta-pill">🔋 {product.battery_type} · {product.battery_capacity_wh}Wh</span>
          )}
          {product.has_radio && <span className="cv-meta-pill">📡 radio</span>}
          {product.connector !== "none" && (
            <span className="cv-meta-pill">🔌 {product.connector}</span>
          )}
        </div>
      </div>

      {/* Compliance streams + substances — always shown */}
      <div className="cv-impact-row">
        <div className="cv-impact-section">
          <span className="cv-impact-label">Compliance streams</span>
          <div className="cv-tag-row">
            {product.compliance_streams.map((s) => <StreamTag key={s} name={s} />)}
          </div>
        </div>
        {product.substances.length > 0 && (
          <div className="cv-impact-section">
            <span className="cv-impact-label">Flagged substances</span>
            <div className="cv-tag-row">
              {product.substances.map((s) => <SubstanceTag key={s} name={s} />)}
            </div>
          </div>
        )}
      </div>

      {/* Regulatory findings for this product */}
      {findings.length > 0 ? (
        <>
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
                {findings.map((f) => {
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
        </>
      ) : (
        <div className="cv-no-findings">No regulatory findings for this product.</div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface CustomerViewProps {
  partner: Partner;
  findings: Finding[]; // already filtered to this partner
  alertMap: Map<string, AlertLog>;
}

export function CustomerView({ partner, findings, alertMap }: CustomerViewProps) {
  const [search, setSearch] = useState("");

  // Filter findings by search
  const filteredFindings = useMemo(() => {
    if (!search.trim()) return findings;
    const q = search.toLowerCase();
    return findings.filter(
      (f) =>
        f.product.toLowerCase().includes(q) ||
        f.regulation.toLowerCase().includes(q) ||
        f.gap.toLowerCase().includes(q)
    );
  }, [findings, search]);

  // Build a map: product_id → Finding[] for quick lookup
  const findingsByProduct = useMemo(() => {
    const m = new Map<string, Finding[]>();
    for (const f of filteredFindings) {
      const arr = m.get(f.product_id) ?? [];
      arr.push(f);
      m.set(f.product_id, arr);
    }
    return m;
  }, [filteredFindings]);

  const highCount = findings.filter((f) => f.severity === "high").length;
  const overdueCount = findings.filter((f) => isOverdue(f.deadline)).length;
  const knownGaps = partner.compliance_status?.known_gaps ?? [];
  const certsHeld = partner.compliance_status?.certs_held ?? [];

  return (
    <div className="customer-view">
      {/* Company banner */}
      <div className="cv-banner">
        <div className="cv-banner-left">
          <span className="cv-company">{partner.company}</span>
          <span className="cv-sub">
            {partner.partner_id} · {partner.hq_country} · {partner.contact.preferred_channel}
          </span>
        </div>
        <div className="cv-stats">
          <div className="cv-stat">
            <span className="cv-stat-num cv-stat-high">{highCount}</span>
            <span className="cv-stat-label">High severity</span>
          </div>
          <div className="cv-stat">
            <span className={`cv-stat-num ${overdueCount > 0 ? "cv-stat-high" : ""}`}>
              {overdueCount}
            </span>
            <span className="cv-stat-label">Overdue</span>
          </div>
          <div className="cv-stat">
            <span className="cv-stat-num">{findings.length}</span>
            <span className="cv-stat-label">Total gaps</span>
          </div>
          <div className="cv-stat">
            <span className="cv-stat-num">{partner.products.length}</span>
            <span className="cv-stat-label">Products</span>
          </div>
        </div>
      </div>

      {/* Certs + known gaps strip */}
      {(certsHeld.length > 0 || knownGaps.length > 0) && (
        <div className="cv-status-strip">
          {certsHeld.length > 0 && (
            <div className="cv-status-section">
              <span className="cv-status-label">Certs held</span>
              <div className="cv-tag-row">
                {certsHeld.map((c) => (
                  <span key={c} className="cv-cert-tag">{c}</span>
                ))}
              </div>
            </div>
          )}
          {knownGaps.length > 0 && (
            <div className="cv-status-section cv-gaps-strip">
              <span className="cv-status-label cv-gaps-label">⚠ Known gaps (seeded)</span>
              <ul className="cv-known-gaps">
                {knownGaps.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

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
          <button className="btn-clear" onClick={() => setSearch("")}>Clear</button>
        )}
      </div>

      {partner.products.length === 0 && (
        <div className="empty-state">No products registered for this partner.</div>
      )}

      {/* One ProductImpactGrid per product */}
      {partner.products.map((prod) => (
        <ProductImpactGrid
          key={prod.product_id}
          product={prod}
          findings={findingsByProduct.get(prod.product_id) ?? []}
          alertMap={alertMap}
        />
      ))}
    </div>
  );
}
