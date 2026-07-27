import { useState, useMemo } from "react";
import type { Finding, AlertLog, Severity } from "../types";
import { SEVERITY_COLORS, SEVERITY_BG, SEVERITY_ORDER, alertStatusDisplay } from "../types";
import { sendAlerts, dispatchAll } from "../api";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CommRow {
  finding: Finding;
  alert: AlertLog | undefined;
  lastAlertedAt: string | null;
  minutesSince: number | null;
  needsFollowUp: boolean;
}

interface CompanyGroup {
  partnerId: string;
  company: string;
  rows: CommRow[];
  /** Worst severity across all rows in this group (for group-level sort). */
  worstSeverity: number;
  /** Earliest deadline across all rows (or "9999-12-31"). */
  earliestDeadline: string;
  /** Most recent lastAlertedAt across all rows (or null). */
  latestAlert: string | null;
  followUpCount: number;
}

type SortKey = "severity" | "lastAlerted" | "deadline" | "company";
type SortDir = "asc" | "desc";

// ─── Utilities ────────────────────────────────────────────────────────────────

const NOW = Date.now();
const FOLLOW_UP_THRESHOLD_MS = 48 * 60 * 60 * 1000;

function formatAgo(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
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

/** Stable per-finding key used to track in-flight sends. */
function findingKey(f: Finding): string {
  return `${f.partner_id}:${f.product_id}:${f.regulation}`;
}

// ─── Sortable column header ────────────────────────────────────────────────────

function SortTh({
  label,
  sortKey,
  current,
  dir,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
}) {
  const active = current === sortKey;
  return (
    <th
      className="sortable-th"
      onClick={() => onSort(sortKey)}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      {label}
      <span className="sort-icon">{active ? (dir === "asc" ? " ▲" : " ▼") : " ⇅"}</span>
    </th>
  );
}

// ─── Build rows helper ────────────────────────────────────────────────────────

function buildRows(findings: Finding[], alertMap: Map<string, AlertLog>): CommRow[] {
  return findings.map((f) => {
    const alert = alertMap.get(f.product_id);
    const lastAlertedAt = alert?.sent_at ?? null;
    const ms = lastAlertedAt ? NOW - new Date(lastAlertedAt).getTime() : null;
    const minutesSince = ms !== null ? Math.floor(ms / 60_000) : null;
    const needsFollowUp =
      (f.severity === "high" || f.severity === "medium") &&
      (lastAlertedAt === null || (ms !== null && ms > FOLLOW_UP_THRESHOLD_MS));
    return { finding: f, alert, lastAlertedAt, minutesSince, needsFollowUp };
  });
}

// ─── Group rows by company ────────────────────────────────────────────────────

function groupByCompany(rows: CommRow[]): CompanyGroup[] {
  const map = new Map<string, CompanyGroup>();

  for (const row of rows) {
    const { partner_id, company } = row.finding;
    let g = map.get(partner_id);
    if (!g) {
      g = {
        partnerId: partner_id,
        company,
        rows: [],
        worstSeverity: 99,
        earliestDeadline: "9999-12-31",
        latestAlert: null,
        followUpCount: 0,
      };
      map.set(partner_id, g);
    }
    g.rows.push(row);
    const sev = SEVERITY_ORDER[row.finding.severity] ?? 99;
    if (sev < g.worstSeverity) g.worstSeverity = sev;
    const dl = row.finding.deadline ?? "9999-12-31";
    if (dl < g.earliestDeadline) g.earliestDeadline = dl;
    if (row.lastAlertedAt) {
      if (!g.latestAlert || row.lastAlertedAt > g.latestAlert)
        g.latestAlert = row.lastAlertedAt;
    }
    if (row.needsFollowUp) g.followUpCount++;
  }

  return [...map.values()];
}

// ─── Sort rows within a group ─────────────────────────────────────────────────

function sortRows(rows: CommRow[], sortKey: SortKey, sortDir: SortDir): CommRow[] {
  return [...rows].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "severity") {
      cmp =
        (SEVERITY_ORDER[a.finding.severity] ?? 99) -
        (SEVERITY_ORDER[b.finding.severity] ?? 99);
    } else if (sortKey === "lastAlerted") {
      const ta = a.lastAlertedAt ?? "0000";
      const tb = b.lastAlertedAt ?? "0000";
      cmp = ta < tb ? -1 : ta > tb ? 1 : 0;
    } else if (sortKey === "deadline") {
      const da = a.finding.deadline ?? "9999-12-31";
      const db = b.finding.deadline ?? "9999-12-31";
      cmp = da < db ? -1 : da > db ? 1 : 0;
    } else {
      // "company" sort within a group → fall back to product name
      cmp = a.finding.product.localeCompare(b.finding.product);
    }
    return sortDir === "asc" ? cmp : -cmp;
  });
}

// ─── Sort groups ──────────────────────────────────────────────────────────────

function sortGroups(
  groups: CompanyGroup[],
  sortKey: SortKey,
  sortDir: SortDir
): CompanyGroup[] {
  return [...groups].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "severity") {
      cmp = a.worstSeverity - b.worstSeverity;
    } else if (sortKey === "lastAlerted") {
      const ta = a.latestAlert ?? "0000";
      const tb = b.latestAlert ?? "0000";
      cmp = ta < tb ? -1 : ta > tb ? 1 : 0;
    } else if (sortKey === "deadline") {
      cmp =
        a.earliestDeadline < b.earliestDeadline
          ? -1
          : a.earliestDeadline > b.earliestDeadline
          ? 1
          : 0;
    } else {
      cmp = a.company.localeCompare(b.company);
    }
    return sortDir === "asc" ? cmp : -cmp;
  });
}

// ─── Company group row ────────────────────────────────────────────────────────

function CompanyGroupRow({
  group,
  isOpen,
  onToggle,
  sortKey,
  sortDir,
  onSend,
  sendingKeys,
}: {
  group: CompanyGroup;
  isOpen: boolean;
  onToggle: () => void;
  sortKey: SortKey;
  sortDir: SortDir;
  onSend: (f: Finding) => void;
  sendingKeys: Set<string>;
}) {
  const sortedRows = useMemo(
    () => sortRows(group.rows, sortKey, sortDir),
    [group.rows, sortKey, sortDir]
  );

  // Derive a representative severity label for the group badge
  const severityLabels: Severity[] = ["high", "medium", "low"];
  const worstLabel: Severity = severityLabels[group.worstSeverity] ?? "low";

  return (
    <>
      {/* ── Company header row ── */}
      <tr
        className="ct-company-row"
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <td colSpan={8} className="ct-company-cell">
          <span className="ct-tree-toggle">{isOpen ? "▾" : "▸"}</span>
          <span className="ct-company-name">{group.company}</span>
          <span className="ct-company-id">{group.partnerId}</span>

          {/* Summary badges */}
          <span className="ct-group-badges">
            <SeverityBadge severity={worstLabel} />
            <span className="ct-product-count">
              {group.rows.length} product{group.rows.length !== 1 ? "s" : ""}
            </span>
            {group.followUpCount > 0 && (
              <span className="comm-tracker-badge ct-followup-badge">
                {group.followUpCount} follow-up{group.followUpCount !== 1 ? "s" : ""}
              </span>
            )}
          </span>
        </td>
      </tr>

      {/* ── Product rows (child nodes) ── */}
      {isOpen &&
        sortedRows.map((row) => {
          const f = row.finding;
          const rowKey = `${f.partner_id}:${f.product_id}:${f.regulation}`;
          return (
            <tr
              key={rowKey}
              className={`finding-row ct-product-row ${
                row.needsFollowUp ? "row-needs-followup" : ""
              }`}
            >
              {/* Indent + product name */}
              <td className="ct-product-cell" colSpan={2}>
                <span className="ct-tree-indent" aria-hidden="true">│&nbsp;&nbsp;</span>
                <span className="ct-node-icon" aria-hidden="true">├─ </span>
                <span className="product-name">{f.product}</span>
                <span className="product-id">{f.product_id}</span>
              </td>

              <td className="cell-severity">
                <SeverityBadge severity={f.severity} />
              </td>

              <td className="cell-deadline">{f.deadline ?? "—"}</td>

              <td className="cell-regulation" title={f.regulation}>
                {f.regulation.length > 50
                  ? f.regulation.slice(0, 50) + "…"
                  : f.regulation}
              </td>

              <td className="cell-ts">
                {row.lastAlertedAt ? (
                  <span
                    title={new Date(row.lastAlertedAt).toLocaleString()}
                    className={row.needsFollowUp ? "time-stale" : "time-fresh"}
                  >
                    {formatAgo(NOW - new Date(row.lastAlertedAt).getTime())}
                  </span>
                ) : (
                  <span className="time-never">never</span>
                )}
              </td>

              <td>
                {row.alert ? (
                  (() => {
                    const d = alertStatusDisplay(row.alert.status);
                    return (
                      <span className={`alert-dot ${d.cls}`}>
                        {d.symbol} {d.label}
                      </span>
                    );
                  })()
                ) : (
                  <span className="alert-dot alert-none">not sent</span>
                )}
              </td>

              <td>
                {row.needsFollowUp &&
                  (sendingKeys.has(findingKey(f)) ? (
                    <button className="btn-followup" disabled>
                      Sending…
                    </button>
                  ) : (
                    <button
                      className="btn-followup"
                      onClick={() => onSend(f)}
                      title={`Send alert via ${f.alert.channel}`}
                    >
                      Send alert
                    </button>
                  ))}
              </td>
            </tr>
          );
        })}
    </>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface CommunicationTrackerProps {
  findings: Finding[];
  alertMap: Map<string, AlertLog>;
  /** Called after alerts are sent so the audit log can refresh. */
  onAlertsSent: () => void;
}

export function CommunicationTracker({
  findings,
  alertMap,
  onAlertsSent,
}: CommunicationTrackerProps) {
  const [sortKey, setSortKey] = useState<SortKey>("severity");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  // Set of open partner_ids — all open by default
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  // product/regulation keys currently being sent
  const [sendingKeys, setSendingKeys] = useState<Set<string>>(() => new Set());
  const [dispatching, setDispatching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSend(f: Finding) {
    const key = findingKey(f);
    setSendingKeys((prev) => new Set(prev).add(key));
    setNotice(null);
    try {
      const [delivery] = await sendAlerts([f]);
      setNotice(
        delivery
          ? `Alert to ${f.company} via ${delivery.channel}: ${delivery.status}`
          : `Alert sent to ${f.company}.`
      );
      onAlertsSent();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to send alert.");
    } finally {
      setSendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function handleDispatchAll() {
    setDispatching(true);
    setNotice(null);
    try {
      const deliveries = await dispatchAll();
      setNotice(`Dispatched ${deliveries.length} alert${deliveries.length !== 1 ? "s" : ""}.`);
      onAlertsSent();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to dispatch alerts.");
    } finally {
      setDispatching(false);
    }
  }

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function toggleGroup(partnerId: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(partnerId)) {
        next.delete(partnerId);
      } else {
        next.add(partnerId);
      }
      return next;
    });
  }

  const rows = useMemo(() => buildRows(findings, alertMap), [findings, alertMap]);

  const groups = useMemo(() => {
    const raw = groupByCompany(rows);
    return sortGroups(raw, sortKey, sortDir);
  }, [rows, sortKey, sortDir]);

  const totalFollowUp = rows.filter((r) => r.needsFollowUp).length;

  // Expand-all / collapse-all helpers
  function expandAll() {
    setOpenGroups(new Set(groups.map((g) => g.partnerId)));
  }
  function collapseAll() {
    setOpenGroups(new Set());
  }
  const allOpen = groups.every((g) => openGroups.has(g.partnerId));

  return (
    <div className="comm-tracker">
      <div className="comm-tracker-header">
        <h2 className="comm-tracker-title">Communication Tracker</h2>
        {totalFollowUp > 0 && (
          <span className="comm-tracker-badge">
            {totalFollowUp} need{totalFollowUp === 1 ? "s" : ""} follow-up
          </span>
        )}
        <div className="ct-expand-btns">
          {/* Distinct from the header's "Notify all": this only dispatches
              alerts for the findings already stored — it does not re-run the
              extraction/assessment pipeline. */}
          <button
            className="btn-refresh"
            onClick={handleDispatchAll}
            disabled={dispatching}
            title="Run /dispatch — send an alert for every current finding (no re-assessment)"
          >
            {dispatching ? (
              <>
                <span className="spinner" aria-hidden="true" /> Sending…
              </>
            ) : (
              "✉ Send all alerts"
            )}
          </button>
          <button className="btn-clear" onClick={allOpen ? collapseAll : expandAll}>
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        </div>
      </div>

      {notice && <div className="ct-notice">{notice}</div>}

      <div className="table-wrapper">
        <table className="findings-table comm-table">
          <thead>
            <tr>
              {/* Company + Product share the first two logical columns */}
              <SortTh
                label="Company / Product"
                sortKey="company"
                current={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
              <th>{/* product sub-column — blank, merged above */}</th>
              <SortTh
                label="Severity"
                sortKey="severity"
                current={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
              <SortTh
                label="Deadline"
                sortKey="deadline"
                current={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
              <th>Regulation</th>
              <SortTh
                label="Last notified"
                sortKey="lastAlerted"
                current={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <CompanyGroupRow
                key={group.partnerId}
                group={group}
                isOpen={openGroups.has(group.partnerId)}
                onToggle={() => toggleGroup(group.partnerId)}
                sortKey={sortKey}
                sortDir={sortDir}
                onSend={handleSend}
                sendingKeys={sendingKeys}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
