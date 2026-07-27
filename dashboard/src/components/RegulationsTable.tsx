import { useMemo, useState } from "react";
import type { Requirement, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, SEVERITY_ORDER } from "../types";

// ─── Regulations ──────────────────────────────────────────────────────────────
// The in-force EU obligation store, straight from GET :8081/requirements.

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

interface RegulationsTableProps {
  requirements: Requirement[];
  loading: boolean;
  error: string | null;
  empty: boolean;
  /** Triggers the full pipeline so the store gets populated. */
  onPopulate: () => void;
}

export function RegulationsTable({
  requirements,
  loading,
  error,
  empty,
  onPopulate,
}: RegulationsTableProps) {
  const [search, setSearch] = useState("");
  const [families, setFamilies] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  const allFamilies = useMemo(
    () => [...new Set(requirements.map((r) => r.regulation_family))].sort(),
    [requirements]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requirements
      .filter((r) => {
        if (families.length && !families.includes(r.regulation_family)) return false;
        if (!q) return true;
        return `${r.title} ${r.summary ?? ""} ${r.celex ?? ""} ${r.regulation_family}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        // Soonest deadline first, then worst severity, then newest.
        const da = a.deadline_date ?? "9999-12-31";
        const db = b.deadline_date ?? "9999-12-31";
        if (da !== db) return da < db ? -1 : 1;
        const sev =
          (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99);
        if (sev !== 0) return sev;
        return b.published_date.localeCompare(a.published_date);
      });
  }, [requirements, search, families]);

  function toggleFamily(f: string) {
    setFamilies((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    );
  }

  if (loading && requirements.length === 0) {
    return <div className="loading-state">Loading regulations…</div>;
  }

  if (error) {
    return <div className="empty-state">Extraction service unavailable — {error}</div>;
  }

  if (empty) {
    return (
      <div className="empty-state">
        <p>No regulations stored yet.</p>
        <button className="btn-refresh btn-primary btn-inline" onClick={onPopulate}>
          📣 Notify all — fetch live EU law
        </button>
      </div>
    );
  }

  return (
    <div className="apt-root">
      <div className="apt-header">
        <div className="apt-title-row">
          <h2 className="comm-tracker-title">EU Regulations</h2>
          <span className="apt-stat">
            {filtered.length} of {requirements.length} in force
          </span>
        </div>
        <input
          className="search-input apt-search"
          type="text"
          placeholder="Search title, CELEX, family…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {allFamilies.length > 1 && (
        <div className="chip-list reg-family-row">
          {allFamilies.map((f) => (
            <button
              key={f}
              className={`chip ${families.includes(f) ? "chip-active" : ""}`}
              onClick={() => toggleFamily(f)}
            >
              {f}
            </button>
          ))}
          {families.length > 0 && (
            <button className="btn-clear" onClick={() => setFamilies([])}>
              Clear
            </button>
          )}
        </div>
      )}

      <div className="table-wrapper">
        <table className="findings-table">
          <thead>
            <tr>
              <th>Regulation</th>
              <th>Family</th>
              <th>CELEX</th>
              <th>Published</th>
              <th>Deadline</th>
              <th>Severity</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const isOpen = expanded === r.update_id;
              return (
                <tr
                  key={r.update_id}
                  className={`finding-row ${isOpen ? "row-selected" : ""}`}
                  onClick={() => setExpanded(isOpen ? null : r.update_id)}
                >
                  <td className="cell-gap reg-cell">
                    <span className="reg-title">{r.title}</span>
                    {isOpen && r.summary && (
                      <p className="reg-summary">{r.summary}</p>
                    )}
                    {isOpen && r.action_required && (
                      <p className="reg-action">
                        <strong>Action:</strong> {r.action_required}
                      </p>
                    )}
                  </td>
                  <td>
                    <span className="apt-category">{r.regulation_family}</span>
                  </td>
                  <td className="mono">{r.celex ?? "—"}</td>
                  <td className="cell-deadline">{r.published_date}</td>
                  <td className="cell-deadline">{r.deadline_date ?? "—"}</td>
                  <td>
                    <SeverityBadge severity={r.severity} />
                  </td>
                  <td className="cell-source">
                    <a
                      href={r.source_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="source-link"
                      title={r.source_url}
                    >
                      Source ↗
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
