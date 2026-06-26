import { useState, useMemo } from "react";
import type { Partner } from "../data/partners.types";

// ─── Severity mapping for known_gaps ─────────────────────────────────────────
// Any partner with a compliance_status.known_gaps entry is flagged high.

const TODAY = new Date().toISOString().slice(0, 10);

const CHANNEL_ICON: Record<string, string> = {
  email: "✉",
  sms: "💬",
  whatsapp: "📱",
};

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
        padding: "1px 5px",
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
        padding: "1px 5px",
        fontSize: "0.68rem",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      {name}
    </span>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

type SortKey = "company" | "country" | "products" | "gaps";
type SortDir = "asc" | "desc";

interface AdminPartnersTableProps {
  partners: Partner[];
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AdminPartnersTable({ partners }: AdminPartnersTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("company");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function handleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return partners.filter(
      (p) =>
        !q ||
        p.company.toLowerCase().includes(q) ||
        p.partner_id.toLowerCase().includes(q) ||
        p.hq_country.toLowerCase().includes(q) ||
        p.contact.name.toLowerCase().includes(q)
    );
  }, [partners, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "company") cmp = a.company.localeCompare(b.company);
      else if (sortKey === "country") cmp = a.hq_country.localeCompare(b.hq_country);
      else if (sortKey === "products") cmp = a.products.length - b.products.length;
      else if (sortKey === "gaps")
        cmp = (b.compliance_status?.known_gaps.length ?? 0) - (a.compliance_status?.known_gaps.length ?? 0);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const gapCount = partners.filter((p) => (p.compliance_status?.known_gaps.length ?? 0) > 0).length;

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k;
    return (
      <th className="sortable-th" onClick={() => handleSort(k)}>
        {label}
        <span className="sort-icon">{active ? (sortDir === "asc" ? " ▲" : " ▼") : " ⇅"}</span>
      </th>
    );
  }

  return (
    <div className="apt-root">
      <div className="apt-header">
        <div className="apt-title-row">
          <h2 className="comm-tracker-title">Partner Portfolio</h2>
          <span className="apt-stat">{partners.length} partners</span>
          {gapCount > 0 && (
            <span className="comm-tracker-badge">{gapCount} with known gaps</span>
          )}
        </div>
        <input
          className="search-input apt-search"
          type="text"
          placeholder="Search by company, country, contact…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="table-wrapper">
        <table className="findings-table apt-table">
          <thead>
            <tr>
              <SortTh label="Company" k="company" />
              <SortTh label="HQ" k="country" />
              <th>Contact</th>
              <th>Channel</th>
              <SortTh label="Products" k="products" />
              <th>Markets</th>
              <SortTh label="Known Gaps" k="gaps" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const gaps = p.compliance_status?.known_gaps ?? [];
              const hasGaps = gaps.length > 0;
              const isExpanded = expandedId === p.partner_id;

              return (
                <>
                  <tr
                    key={p.partner_id}
                    className={`finding-row apt-row ${hasGaps ? "apt-row-gap" : ""}`}
                    onClick={() => setExpandedId(isExpanded ? null : p.partner_id)}
                  >
                    {/* Company */}
                    <td className="cell-company">
                      <span>{p.company}</span>
                      <span className="product-id">{p.partner_id}</span>
                    </td>

                    {/* HQ */}
                    <td>
                      <span className="apt-country">{p.hq_country}</span>
                    </td>

                    {/* Contact */}
                    <td className="apt-contact-cell">
                      <span className="apt-contact-name">{p.contact.name}</span>
                      <a
                        href={`mailto:${p.contact.email}`}
                        className="apt-contact-email"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {p.contact.email}
                      </a>
                    </td>

                    {/* Channel */}
                    <td>
                      <span className="channel-badge apt-channel">
                        {CHANNEL_ICON[p.contact.preferred_channel] ?? ""}{" "}
                        {p.contact.preferred_channel}
                      </span>
                    </td>

                    {/* Products */}
                    <td className="apt-product-count">
                      <span className="apt-count-num">{p.products.length}</span>
                    </td>

                    {/* Markets */}
                    <td>
                      <span className="apt-markets">
                        {p.sells_in.join(", ")}
                      </span>
                    </td>

                    {/* Known gaps */}
                    <td>
                      {hasGaps ? (
                        <span className="apt-gap-badge">
                          {gaps.length} gap{gaps.length !== 1 ? "s" : ""}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>

                  {/* Expanded: products + known gaps */}
                  {isExpanded && (
                    <tr key={`${p.partner_id}-expanded`} className="apt-expanded-row">
                      <td colSpan={7} className="apt-expanded-cell">
                        <div className="apt-expanded-grid">

                          {/* Products table */}
                          <div className="apt-expanded-section">
                            <h4 className="apt-expanded-heading">Products ({p.products.length})</h4>
                            <table className="apt-inner-table">
                              <thead>
                                <tr>
                                  <th>ID</th>
                                  <th>Name</th>
                                  <th>Category</th>
                                  <th>Compliance streams</th>
                                  <th>Substances</th>
                                </tr>
                              </thead>
                              <tbody>
                                {p.products.map((prod) => (
                                  <tr key={prod.product_id}>
                                    <td className="mono">{prod.product_id}</td>
                                    <td style={{ fontWeight: 500 }}>{prod.name}</td>
                                    <td>
                                      <span className="apt-category">{prod.category}</span>
                                    </td>
                                    <td>
                                      <div className="apt-tag-row">
                                        {prod.compliance_streams.map((s) => (
                                          <StreamTag key={s} name={s} />
                                        ))}
                                      </div>
                                    </td>
                                    <td>
                                      {prod.substances.length > 0 ? (
                                        <div className="apt-tag-row">
                                          {prod.substances.map((s) => (
                                            <SubstanceTag key={s} name={s} />
                                          ))}
                                        </div>
                                      ) : (
                                        <span className="muted">none</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Known gaps */}
                          {hasGaps && (
                            <div className="apt-expanded-section apt-gaps-section">
                              <h4 className="apt-expanded-heading apt-gaps-heading">
                                Known Gaps — high severity
                              </h4>
                              <ul className="apt-gap-list">
                                {gaps.map((g, i) => (
                                  <li key={i} className="apt-gap-item">
                                    <span className="apt-gap-icon">⚠</span>
                                    {g}
                                  </li>
                                ))}
                              </ul>
                              <p className="apt-gap-note">
                                Logged: {TODAY} · Triggers high-severity alert in Communication Tracker
                              </p>
                            </div>
                          )}

                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
