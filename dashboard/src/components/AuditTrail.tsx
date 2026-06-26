import { useState } from "react";
import type { AlertLog } from "../types";
import { alertStatusDisplay } from "../types";

interface AuditTrailProps {
  alerts: AlertLog[];
  loading: boolean;
  error: string | null;
}

export function AuditTrail({ alerts, loading, error }: AuditTrailProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="audit-section">
      <button
        className="audit-toggle"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span>{open ? "▾" : "▸"} Audit trail</span>
        <span className="audit-count">{alerts.length} records</span>
      </button>

      {open && (
        <div className="audit-body">
          {loading && <p className="muted">Loading audit trail…</p>}
          {error && (
            <div className="warning-banner">Alerting service unavailable — {error}</div>
          )}
          {!loading && !error && alerts.length === 0 && (
            <p className="muted">No alerts logged yet.</p>
          )}
          {alerts.length > 0 && (
            <div className="table-wrapper">
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>Finding ID</th>
                    <th>Channel</th>
                    <th>Sent at</th>
                    <th>Status</th>
                    <th>Message</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a, i) => {
                    const d = alertStatusDisplay(a.status);
                    return (
                    <tr key={`${a.finding_id}-${i}`}>
                      <td className="mono">{a.finding_id}</td>
                      <td>
                        <span className="channel-badge">{a.channel}</span>
                      </td>
                      <td className="cell-ts">
                        {new Date(a.sent_at).toLocaleString()}
                      </td>
                      <td>
                        <span className={`alert-dot ${d.cls}`}>
                          {d.symbol} {d.label}
                        </span>
                      </td>
                      <td className="cell-msg" title={a.message}>
                        {a.message.length > 100
                          ? a.message.slice(0, 100) + "…"
                          : a.message}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
