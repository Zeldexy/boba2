import { useState, useMemo } from "react";
import type { Finding, AlertLog, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, SEVERITY_ORDER, alertStatusDisplay } from "../types";
import type { Partner } from "../data/partners.types";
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
        letterSpacing: "0.03em",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
      }}
    >
      {severity}
    </span>
  );
}

// ─── Data model ───────────────────────────────────────────────────────────────

interface ProductGroup {
  productId: string;
  productName: string;
  category: string | undefined;
  findings: Finding[]; // ≥1 guaranteed
  worstSeverity: number;
}

interface CompanyGroup {
  partnerId: string;
  company: string;
  products: ProductGroup[]; // only products that have ≥1 finding
  worstSeverity: number;
  totalFindings: number;
}

function buildGroups(
  findings: Finding[],
  categoryMap: Map<string, string>
): CompanyGroup[] {
  // company groups
  const companyMap = new Map<string, CompanyGroup>();

  for (const f of findings) {
    let cg = companyMap.get(f.partner_id);
    if (!cg) {
      cg = {
        partnerId: f.partner_id,
        company: f.company,
        products: [],
        worstSeverity: 99,
        totalFindings: 0,
      };
      companyMap.set(f.partner_id, cg);
    }

    // find or create the product subgroup
    let pg = cg.products.find((p) => p.productId === f.product_id);
    if (!pg) {
      pg = {
        productId: f.product_id,
        productName: f.product,
        category: categoryMap.get(f.product_id),
        findings: [],
        worstSeverity: 99,
      };
      cg.products.push(pg);
    }

    pg.findings.push(f);

    const sev = SEVERITY_ORDER[f.severity] ?? 99;
    if (sev < pg.worstSeverity) pg.worstSeverity = sev;
    if (sev < cg.worstSeverity) cg.worstSeverity = sev;
    cg.totalFindings++;
  }

  // sort products within each company by worst severity then product name
  for (const cg of companyMap.values()) {
    cg.products.sort(
      (a, b) =>
        a.worstSeverity - b.worstSeverity ||
        a.productName.localeCompare(b.productName)
    );
    // sort findings within each product by deadline then severity
    for (const pg of cg.products) {
      pg.findings.sort((a, b) => {
        const da = a.deadline ?? "9999-12-31";
        const db = b.deadline ?? "9999-12-31";
        if (da !== db) return da < db ? -1 : 1;
        return (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99);
      });
    }
  }

  // sort companies by worst severity then name
  return [...companyMap.values()].sort(
    (a, b) =>
      a.worstSeverity - b.worstSeverity ||
      a.company.localeCompare(b.company)
  );
}

const SEVERITY_LABELS: Severity[] = ["high", "medium", "low"];

// ─── Product sub-group rows ───────────────────────────────────────────────────

/** Shared cells for the gap data columns (cols 4-9). */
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
  pg: ProductGroup;
  alertMap: Map<string, AlertLog>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const worstLabel: Severity = SEVERITY_LABELS[pg.worstSeverity] ?? "low";

  // ── Single finding: merge product header + finding into one row ──────────
  if (pg.findings.length === 1) {
    const f = pg.findings[0]!;
    const rowId = `${f.partner_id}:${f.product_id}:${f.regulation}`;
    const isSelected = selectedId === rowId;
    return (
      <tr
        key={rowId}
        className={`finding-row ft-finding-row ft-merged-row ${isSelected ? "row-selected" : ""}`}
        onClick={() => onSelect(isSelected ? null : rowId)}
      >
        {/* Product info — spans cols 1+2 (Company/Product columns) */}
        <td className="ft-product-cell ft-merged-product" colSpan={2}>
          <span className="ct-tree-indent" aria-hidden="true">│&nbsp;&nbsp;</span>
          <span className="ct-node-icon" aria-hidden="true">├─ </span>
          <span className="ft-product-name">{pg.productName}</span>
          <span className="product-id">{pg.productId}</span>
        </td>
        {/* Category */}
        <td>
          {pg.category && (
            <span className="apt-category">{pg.category}</span>
          )}
        </td>
        {/* Gap / Deadline / Severity / Regulation / Source / Alert */}
        <FindingDataCells f={f} alertMap={alertMap} />
      </tr>
    );
  }

  // ── Multiple findings: keep separate product header + indented leaf rows ─
  return (
    <>
      <tr className="ft-product-row">
        <td colSpan={9} className="ft-product-cell">
          <span className="ct-tree-indent" aria-hidden="true">│&nbsp;&nbsp;</span>
          <span className="ct-node-icon" aria-hidden="true">├─ </span>
          <span className="ft-product-name">{pg.productName}</span>
          <span className="product-id">{pg.productId}</span>
          {pg.category && (
            <span className="apt-category ft-category-tag">{pg.category}</span>
          )}
          <span className="ft-product-sev">
            <SeverityBadge severity={worstLabel} />
          </span>
          <span className="ft-finding-count">
            {pg.findings.length} findings
          </span>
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
  cg: CompanyGroup;
  alertMap: Map<string, AlertLog>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const worstLabel: Severity = SEVERITY_LABELS[cg.worstSeverity] ?? "low";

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
      <tr
        className="ct-company-row"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <td colSpan={9} className="ct-company-cell">
          <span className="ct-tree-toggle">{isOpen ? "▾" : "▸"}</span>
          <span className="ct-company-name">{cg.company}</span>
          <span className="ct-company-id">{cg.partnerId}</span>
          <span className="ct-group-badges">
            <SeverityBadge severity={worstLabel} />
            <span className="ct-product-count">
              {cg.products.length} product{cg.products.length !== 1 ? "s" : ""}
            </span>
            <span className="ct-product-count">
              · {cg.totalFindings} finding{cg.totalFindings !== 1 ? "s" : ""}
            </span>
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
          <td colSpan={9} className="ft-detail-cell">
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
  /** selectedId is now managed internally; keep prop for compat but ignore it */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  partners?: Partner[];
}

export function FindingsTable({
  findings,
  alertMap,
  partners = [],
}: FindingsTableProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openCompanies, setOpenCompanies] = useState<Set<string>>(
    () => new Set()
  );

  // category map
  const categoryMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of partners) {
      for (const prod of p.products) m.set(prod.product_id, prod.category);
    }
    return m;
  }, [partners]);

  const groups = useMemo(
    () => buildGroups(findings, categoryMap),
    [findings, categoryMap]
  );

  function toggleCompany(partnerId: string) {
    setOpenCompanies((prev) => {
      const next = new Set(prev);
      next.has(partnerId) ? next.delete(partnerId) : next.add(partnerId);
      return next;
    });
  }

  const allOpen = groups.length > 0 && groups.every((g) => openCompanies.has(g.partnerId));

  function expandAll() {
    setOpenCompanies(new Set(groups.map((g) => g.partnerId)));
  }
  function collapseAll() {
    setOpenCompanies(new Set());
    setSelectedId(null);
  }

  if (groups.length === 0) {
    return (
      <div className="empty-state">No findings match the current filters.</div>
    );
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
              <th>Category</th>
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
