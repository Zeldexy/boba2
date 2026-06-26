import { useState, useEffect } from "react";
import { pingAssessment, pingAlerting } from "../api";
import { useSession, labelForKey, roleForKey } from "../context/SessionContext";

interface LivenessState {
  assessment: boolean | null;
  alerting: boolean | null;
}

interface HeaderProps {
  onRefresh: () => void;
  /** Returns a status message to display. POST /test-email. */
  onTestEmail: () => Promise<string>;
  /** Returns a status message to display. POST /refresh — live refresh + summary email. */
  onRefreshAll: () => Promise<string>;
  lastFetched: Date | null;
  findingCount: number;
}

function LiveDot({ ok }: { ok: boolean | null }) {
  const color =
    ok === null ? "#d1d5db" : ok ? "#16a34a" : "#dc2626";
  const label = ok === null ? "checking" : ok ? "online" : "offline";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.35rem",
        fontSize: "0.75rem",
        color: "#57606a",
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: color,
          display: "inline-block",
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

export function Header({
  onRefresh,
  onTestEmail,
  onRefreshAll,
  lastFetched,
  findingCount,
}: HeaderProps) {
  const { session, setRole, availableKeys } = useSession();

  const [liveness, setLiveness] = useState<LivenessState>({
    assessment: null,
    alerting: null,
  });

  const [busy, setBusy] = useState<null | "test" | "refresh">(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  async function runAction(kind: "test" | "refresh", fn: () => Promise<string>) {
    setBusy(kind);
    setActionMsg(null);
    try {
      setActionMsg(await fn());
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    Promise.all([pingAssessment(), pingAlerting()]).then(([a, b]) =>
      setLiveness({ assessment: a, alerting: b })
    );
    const id = setInterval(() => {
      Promise.all([pingAssessment(), pingAlerting()]).then(([a, b]) =>
        setLiveness({ assessment: a, alerting: b })
      );
    }, 15_000);
    return () => clearInterval(id);
  }, []);

  const currentKey = availableKeys.find(
    (k) =>
      labelForKey(k) === session.displayName &&
      roleForKey(k) === session.role
  ) ?? availableKeys[0]!;

  return (
    <header className="app-header">
      <div className="header-top">
        <div>
          <h1 className="header-title">Regulatory Radar</h1>
          <p className="header-sub">EU Compliance Findings — EcoComply · live</p>
        </div>

        <div className="header-actions">
          {/* Role switcher */}
          <div className="role-switcher">
            <span className="role-switcher-label">View as:</span>
            <select
              className="role-select"
              value={currentKey}
              onChange={(e) => setRole(e.target.value)}
              title="Switch user role / tenant"
            >
              {availableKeys.map((key) => (
                <option key={key} value={key}>
                  {labelForKey(key)}
                  {roleForKey(key) === "admin" ? " (Admin)" : " (Customer)"}
                </option>
              ))}
            </select>
            <span
              className={`role-badge role-badge-${session.role}`}
            >
              {session.role}
            </span>
          </div>

          {/* Liveness (admin only) */}
          {session.role === "admin" && (
            <div className="liveness-row">
              <span className="liveness-label">Assessment</span>
              <LiveDot ok={liveness.assessment} />
              <span className="liveness-sep">·</span>
              <span className="liveness-label">Alerting</span>
              <LiveDot ok={liveness.alerting} />
            </div>
          )}

          <button className="btn-refresh" onClick={onRefresh} title="Refresh data">
            ↺ Refresh
          </button>

          <button
            className="btn-refresh"
            onClick={() => runAction("test", onTestEmail)}
            disabled={busy !== null}
            title="Send a test email via the alerting service"
          >
            {busy === "test" ? "Sending…" : "✉ Test email"}
          </button>

          <button
            className="btn-refresh"
            onClick={() => runAction("refresh", onRefreshAll)}
            disabled={busy !== null}
            title="Live-refresh laws, re-assess, and email a summary"
          >
            {busy === "refresh" ? "Refreshing…" : "⟳ Refresh all"}
          </button>
        </div>
      </div>

      {actionMsg && <div className="header-action-msg">{actionMsg}</div>}

      <div className="header-meta">
        <span>
          {findingCount} finding{findingCount !== 1 ? "s" : ""}
        </span>
        {lastFetched && (
          <span>· last fetched {lastFetched.toLocaleTimeString()}</span>
        )}
        {session.role === "customer" && session.partnerId && (
          <span className="header-tenant-pill">
            {session.displayName}
          </span>
        )}
      </div>
    </header>
  );
}
