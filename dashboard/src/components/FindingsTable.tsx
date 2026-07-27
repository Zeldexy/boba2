import { useState, useMemo } from "react";
import type { Finding, AlertLog, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, alertStatusDisplay } from "../types";
import { derivePortfolio, isOverdue, severityLabel } from "../portfolio";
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
        letterSpacing: "0.03em",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
      }}
    >
      {severity}
    </span>
  );
}

/** Number of columns in the table — every colSpan below must match. */
const COLS = 8;

// ─── Product sub-group rows ───────────────────────────────────────────────────

/** Shared cells for the gap data columns. */
function FindingDataCells({
  f,
  alertMap,
}: {
  f: Finding;
  alertMap: Map<string, AlertLog>;
}) {
  const overdue = isOverdue(f.deadline);
  const alertEntry = alertMap.get(f.product_id);
  return (
    <>
      <td className="cell-gap" title={f.gap}>
        {f.gap.length > 120 ? f.gap.slice(0, 120) + "…" : f.gap}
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
      <td className="cell-regulation" title={f.regulation}>
        {f.regulation.length > 60 ? f.regulation.slice(0, 60) + "…" : f.regulation}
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
    </>
  );
}

function ProductRows({
  pg,
  alertMap,
  selectedId,
  onSelect,
}: {
  pg: PortfolioProduct;
  alertMap: Map<string, AlertLog>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  // ── Single finding: merge product header + finding into one row ──────────
  if (pg.findings.length === 1) {
    const f = pg.findings[0]!;
    const rowId = `${f.partner_id}:${f.product_id}:${f.regulation}`;
    const isSelected = selectedId === rowId;
    return (
      <tr
        className={`finding-row ft-finding-row ft-merged-row ${isSelected ? "row-selected" : ""}`}
        onClick={() => onSelect(isSelected ? null : rowId)}
      >
        {/* Product info — spans the Company/Product columns */}
        <td className="ft-product-cell ft-merged-product" colSpan={2}>
          <span className="ct-tree-indent" aria-hidden="true">│&nbsp;&nbsp;</span>
          <span className="ct-node-icon" aria-hidden="true">├─ </span>
          <span className="ft-product-name">{pg.product}</span>
          <span className="product-id">{pg.productId}</span>
        </td>
        <FindingDataCells f={f} alertMap={alertMap} />
      </tr>
    );
  }

  // ── Multiple findings: product header + indented leaf rows ───────────────
  return (
    <>
      <tr className="ft-product-row">
        <td colSpan={COLS} className="ft-product-cell">
          <span className="ct-tree-indent" aria-hidden="true">│&nbsp;&nbsp;</span>
          <span className="ct-node-icon" aria-hidden="true">├─ </span>
          <span className="ft-product-name">{pg.product}</span>
          <span className="product-id">{pg.productId}</span>
          <span className="ft-product-sev">
            <SeverityBadge severity={severityLabel(pg.worstSeverity)} />
          </span>
          <span className="ft-finding-count">{pg.findings.length} findings</span>
        </td>
      </tr>

      {pg.findings.map((f) => {
        const rowId = `${f.partner_id}:${f.product_id}:${f.regulation}`;
        const isSelected = selectedId === rowId;
        return (
          <tr
            key={rowId}
            className={`finding-row ft-finding-row ${isSelected ? "row-selected" : ""}`}
            onClick={() => onSelect(isSelected ? null : rowId)}
          >
            <td className="ft-indent-cell" />
            <td />
            <FindingDataCells f={f} alertMap={alertMap} />
          </tr>
        );
      })}
    </>
  );
}

// ─── Company group ────────────────────────────────────────────────────────────

function CompanyGroupSection({
  cg,
  alertMap,
  selectedId,
  onSelect,
  isOpen,
  onToggle,
}: {
  cg: PortfolioCompany;
  alertMap: Map<string, AlertLog>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  isOpen: boolean;
  onToggle: () => void;
}) {
  // find the selected finding so we can render RowDetail inline
  const selectedFinding = useMemo<Finding | undefined>(() => {
    if (!selectedId) return undefined;
    for (const pg of cg.products) {
      const found = pg.findings.find(
        (f) => `${f.partner_id}:${f.product_id}:${f.regulation}` === selectedId
      );
      if (found) return found;
    }
    return undefined;
  }, [selectedId, cg]);

  return (
    <>
      {/* ── Company header row ── */}
      <tr className="ct-company-row" onClick={onToggle} aria-expanded={isOpen}>
        <td colSpan={COLS} className="ct-company-cell">
          <span className="ct-tree-toggle">{isOpen ? "▾" : "▸"}</span>
          <span className="ct-company-name">{cg.company}</span>
          <span className="ct-company-id">{cg.partnerId}</span>
          <span className="ct-group-badges">
            <SeverityBadge severity={severityLabel(cg.worstSeverity)} />
            <span className="ct-product-count">
              {cg.products.length} product{cg.products.length !== 1 ? "s" : ""}
            </span>
            <span className="ct-product-count">
              · {cg.findingCount} finding{cg.findingCount !== 1 ? "s" : ""}
            </span>
            {cg.overdueCount > 0 && (
              <span className="overdue-tag">{cg.overdueCount} overdue</span>
            )}
          </span>
        </td>
      </tr>

      {/* ── Product rows (only visible when open) ── */}
      {isOpen &&
        cg.products.map((pg) => (
          <ProductRows
            key={pg.productId}
            pg={pg}
            alertMap={alertMap}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        ))}

      {/* ── RowDetail inline, spans full width below the last product ── */}
      {isOpen && selectedFinding && (
        <tr className="ft-detail-row">
          <td colSpan={COLS} className="ft-detail-cell">
            <RowDetail
              finding={selectedFinding}
              alertEntry={alertMap.get(selectedFinding.product_id)}
            />
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface FindingsTableProps {
  findings: Finding[];
  alertMap: Map<string, AlertLog>;
}

export function FindingsTable({ findings, alertMap }: FindingsTableProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openCompanies, setOpenCompanies] = useState<Set<string>>(() => new Set());

  const groups = useMemo(() => derivePortfolio(findings), [findings]);

  function toggleCompany(partnerId: string) {
    setOpenCompanies((prev) => {
      const next = new Set(prev);
      if (next.has(partnerId)) next.delete(partnerId);
      else next.add(partnerId);
      return next;
    });
  }

  const allOpen =
    groups.length > 0 && groups.every((g) => openCompanies.has(g.partnerId));

  function expandAll() {
    setOpenCompanies(new Set(groups.map((g) => g.partnerId)));
  }
  function collapseAll() {
    setOpenCompanies(new Set());
    setSelectedId(null);
  }

  if (groups.length === 0) {
    return <div className="empty-state">No findings match the current filters.</div>;
  }

  return (
    <div className="ft-root">
      {/* ── Toolbar ── */}
      <div className="ft-toolbar">
        <span className="ft-summary">
          {groups.length} compan{groups.length !== 1 ? "ies" : "y"} ·{" "}
          {groups.reduce((n, g) => n + g.products.length, 0)} products ·{" "}
          {findings.length} finding{findings.length !== 1 ? "s" : ""}
        </span>
        <button className="btn-clear" onClick={allOpen ? collapseAll : expandAll}>
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <div className="table-wrapper">
        <table className="findings-table">
          <thead>
            <tr>
              <th>Company / Product</th>
              <th>{/* product name — merged into company col */}</th>
              <th>Gap</th>
              <th>Deadline</th>
              <th>Severity</th>
              <th>Regulation</th>
              <th>Source</th>
              <th>Alert</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((cg) => (
              <CompanyGroupSection
                key={cg.partnerId}
                cg={cg}
                alertMap={alertMap}
                selectedId={selectedId}
                onSelect={setSelectedId}
                isOpen={openCompanies.has(cg.partnerId)}
                onToggle={() => toggleCompany(cg.partnerId)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
