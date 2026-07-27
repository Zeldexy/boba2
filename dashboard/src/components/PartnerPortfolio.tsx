import { Fragment, useMemo, useState } from "react";
import type { Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG } from "../types";
import { isOverdue, severityLabel } from "../portfolio";
import type { PortfolioCompany } from "../portfolio";

// ─── Partner portfolio ────────────────────────────────────────────────────────
// Derived entirely from the live findings (see portfolio.ts). Only companies
// with at least one open finding appear — there is no static partner list.

const CHANNEL_ICON: Record<string, string> = {
  email: "✉",
  sms: "💬",
  whatsapp: "📱",
};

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

type SortKey = "company" | "products" | "findings" | "deadline" | "severity";
type SortDir = "asc" | "desc";

interface PartnerPortfolioProps {
  companies: PortfolioCompany[];
}

export function PartnerPortfolio({ companies }: PartnerPortfolioProps) {
  const [sortKey, setSortKey] = useState<SortKey>("severity");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function handleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.company.toLowerCase().includes(q) ||
        c.partnerId.toLowerCase().includes(q) ||
        c.contact.toLowerCase().includes(q) ||
        c.products.some((p) => p.product.toLowerCase().includes(q))
    );
  }, [companies, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "company") cmp = a.company.localeCompare(b.company);
      else if (sortKey === "products") cmp = a.products.length - b.products.length;
      else if (sortKey === "findings") cmp = a.findingCount - b.findingCount;
      else if (sortKey === "deadline")
        cmp = (a.nextDeadline ?? "9999-12-31").localeCompare(
          b.nextDeadline ?? "9999-12-31"
        );
      else cmp = a.worstSeverity - b.worstSeverity;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const overdueCompanies = companies.filter((c) => c.overdueCount > 0).length;
  const totalProducts = companies.reduce((n, c) => n + c.products.length, 0);

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k;
    return (
      <th className="sortable-th" onClick={() => handleSort(k)}>
        {label}
        <span className="sort-icon">
          {active ? (sortDir === "asc" ? " ▲" : " ▼") : " ⇅"}
        </span>
      </th>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="empty-state">
        No companies with open findings. Run <strong>Notify all</strong> to
        re-assess the portfolio.
      </div>
    );
  }

  return (
    <div className="apt-root">
      <div className="apt-header">
        <div className="apt-title-row">
          <h2 className="comm-tracker-title">Partner Portfolio</h2>
          <span className="apt-stat">
            {companies.length} compan{companies.length !== 1 ? "ies" : "y"} ·{" "}
            {totalProducts} affected product{totalProducts !== 1 ? "s" : ""}
          </span>
          {overdueCompanies > 0 && (
            <span className="comm-tracker-badge">
              {overdueCompanies} with overdue deadlines
            </span>
          )}
        </div>
        <input
          className="search-input apt-search"
          type="text"
          placeholder="Search by company, product, contact…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="table-wrapper">
        <table className="findings-table apt-table">
          <thead>
            <tr>
              <SortTh label="Company" k="company" />
              <SortTh label="Severity" k="severity" />
              <SortTh label="Products" k="products" />
              <SortTh label="Findings" k="findings" />
              <SortTh label="Next deadline" k="deadline" />
              <th>Notify to</th>
              <th>Channel</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => {
              const isExpanded = expandedId === c.partnerId;
              const overdue = c.overdueCount > 0;

              return (
                <Fragment key={c.partnerId}>
                  <tr
                    className={`finding-row apt-row ${overdue ? "apt-row-gap" : ""}`}
                    onClick={() => setExpandedId(isExpanded ? null : c.partnerId)}
                  >
                    <td className="cell-company">
                      <span className="ct-tree-toggle">{isExpanded ? "▾" : "▸"}</span>
                      <span>{c.company}</span>{" "}
                      <span className="product-id">{c.partnerId}</span>
                    </td>

                    <td>
                      <SeverityBadge severity={severityLabel(c.worstSeverity)} />
                    </td>

                    <td className="apt-product-count">
                      <span className="apt-count-num">{c.products.length}</span>
                    </td>

                    <td className="apt-product-count">
                      <span className="apt-count-num">{c.findingCount}</span>
                    </td>

                    <td className="cell-deadline">
                      {c.nextDeadline ?? "—"}
                      {overdue && (
                        <span className="overdue-tag">{c.overdueCount} overdue</span>
                      )}
                    </td>

                    <td>
                      <a
                        href={`mailto:${c.contact}`}
                        className="apt-contact-email"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.contact}
                      </a>
                    </td>

                    <td>
                      <span className="channel-badge apt-channel">
                        {CHANNEL_ICON[c.channel] ?? ""} {c.channel}
                      </span>
                    </td>
                  </tr>

                  {/* Expanded: affected products and their findings */}
                  {isExpanded && (
                    <tr className="apt-expanded-row">
                      <td colSpan={7} className="apt-expanded-cell">
                        <div className="apt-expanded-grid">
                          {c.products.map((p) => (
                            <div className="apt-expanded-section" key={p.productId}>
                              <h4 className="apt-expanded-heading">
                                {p.product} <span className="mono">{p.productId}</span> ·{" "}
                                {p.findings.length} finding
                                {p.findings.length !== 1 ? "s" : ""}
                              </h4>
                              <table className="apt-inner-table">
                                <thead>
                                  <tr>
                                    <th>Regulation</th>
                                    <th>Gap</th>
                                    <th>Deadline</th>
                                    <th>Severity</th>
                                    <th>Source</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {p.findings.map((f) => (
                                    <tr key={`${f.product_id}:${f.regulation}`}>
                                      <td style={{ fontWeight: 500 }}>{f.regulation}</td>
                                      <td>{f.gap}</td>
                                      <td
                                        className="cell-deadline"
                                        style={
                                          isOverdue(f.deadline)
                                            ? { color: "#dc2626", fontWeight: 600 }
                                            : {}
                                        }
                                      >
                                        {f.deadline ?? "—"}
                                      </td>
                                      <td>
                                        <SeverityBadge severity={f.severity} />
                                      </td>
                                      <td>
                                        <a
                                          href={f.source_url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="source-link"
                                          title={f.source_url}
                                        >
                                          Source ↗
                                        </a>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
