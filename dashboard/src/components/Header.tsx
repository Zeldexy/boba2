import { useState, useEffect } from "react";
import { pingAssessment, pingAlerting } from "../api";
import { useSession, sessionForOption } from "../context/SessionContext";
import type { SessionOption } from "../context/SessionContext";
import type { ToastKind } from "./Toast";
import logoUrl from "../assets/ecocomply-logo.png";

interface LivenessState {
  assessment: boolean | null;
  alerting: boolean | null;
}

interface HeaderProps {
  onRefresh: () => void;
  /** Returns a status message to display. POST /test-email. */
  onTestEmail: () => Promise<string>;
  /**
   * Re-runs the whole backend pipeline (live EUR-Lex fetch → re-assess →
   * notify every company with open findings). Takes 20–60 s.
   */
  onNotifyAll: () => Promise<string>;
  lastFetched: Date | null;
  findingCount: number;
  /** Switcher options, derived from the live company list. */
  sessions: SessionOption[];
  onToast: (kind: ToastKind, text: string) => void;
}

function LiveDot({ ok }: { ok: boolean | null }) {
  const state = ok === null ? "check" : ok ? "ok" : "down";
  const label = ok === null ? "checking" : ok ? "online" : "offline";
  return (
    <span className={`live-dot live-dot-${state}`}>
      <span className="live-dot-mark" />
      {label}
    </span>
  );
}

export function Header({
  onRefresh,
  onTestEmail,
  onNotifyAll,
  lastFetched,
  findingCount,
  sessions,
  onToast,
}: HeaderProps) {
  const { session, sessionKey, setSession } = useSession();

  const [liveness, setLiveness] = useState<LivenessState>({
    assessment: null,
    alerting: null,
  });

  const [busy, setBusy] = useState<null | "test" | "notify">(null);

  async function runAction(kind: "test" | "notify", fn: () => Promise<string>) {
    setBusy(kind);
    try {
      onToast("success", await fn());
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Action failed.");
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

  function handleSessionChange(key: string) {
    const opt = sessions.find((s) => s.key === key);
    if (opt) setSession(sessionForOption(opt));
  }

  return (
    <header className="app-header">
      <div className="header-top">
        <div className="header-brand">
          <img className="header-logo" src={logoUrl} alt="EcoComply" />
          <div>
            <h1 className="header-title">Regulatory Radar</h1>
            <p className="header-sub">EU Compliance Findings — EcoComply · live</p>
          </div>
        </div>

        <div className="header-actions">
          {/* Role / tenant switcher */}
          <div className="role-switcher">
            <span className="role-switcher-label">View as:</span>
            <select
              className="role-select"
              value={sessionKey}
              onChange={(e) => handleSessionChange(e.target.value)}
              title="Switch user role / tenant"
            >
              {sessions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                  {opt.role === "admin" ? " (Admin)" : " (Customer)"}
                </option>
              ))}
            </select>
            <span className={`role-badge role-badge-${session.role}`}>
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

          <button className="btn-refresh" onClick={onRefresh} title="Reload findings and the delivery log">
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
            className="btn-refresh btn-primary"
            onClick={() => runAction("notify", onNotifyAll)}
            disabled={busy !== null}
            title="Re-run the pipeline: fetch live EU law, re-assess the portfolio, and notify every company with open findings (20–60 s)"
          >
            {busy === "notify" ? (
              <>
                <span className="spinner" aria-hidden="true" /> Notifying…
              </>
            ) : (
              "📣 Notify all"
            )}
          </button>
        </div>
      </div>

      {/* Indeterminate progress for the long-running pipeline run */}
      {busy === "notify" && (
        <div className="header-progress" role="progressbar" aria-label="Running pipeline">
          <div className="header-progress-bar" />
        </div>
      )}

      <div className="header-bar">
        <div className="header-meta">
          <span>
            {findingCount} finding{findingCount !== 1 ? "s" : ""}
          </span>
          {lastFetched && (
            <span>· last fetched {lastFetched.toLocaleTimeString()}</span>
          )}
          {session.role === "customer" && session.partnerId && (
            <span className="header-tenant-pill">{session.displayName}</span>
          )}
        </div>

        {busy === "notify" && (
          <div className="header-action-msg">
            Fetching live EU law, re-assessing, and notifying — this takes 20–60 s…
          </div>
        )}
      </div>
    </header>
  );
}
