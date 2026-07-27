import { useState, useMemo, useCallback } from "react";
import { useFindings } from "./hooks/useFindings";
import { useAlerts } from "./hooks/useAlerts";
import { useRequirements } from "./hooks/useRequirements";
import { Header } from "./components/Header";
import { FilterBar, applyFilters, EMPTY_FILTERS } from "./components/FilterBar";
import { StatStrip } from "./components/StatStrip";
import { FindingsTable } from "./components/FindingsTable";
import { AuditTrail } from "./components/AuditTrail";
import { CommunicationTracker } from "./components/CommunicationTracker";
import { PartnerPortfolio } from "./components/PartnerPortfolio";
import { RegulationsTable } from "./components/RegulationsTable";
import { CustomerView } from "./components/CustomerView";
import { Toast } from "./components/Toast";
import type { ToastKind, ToastMessage } from "./components/Toast";
import { useSession, buildSessionOptions } from "./context/SessionContext";
import { sendTestEmail, notifyAll } from "./api";
import { derivePortfolio, sortFindings } from "./portfolio";
import type { PortfolioCompany } from "./portfolio";
import type { Filters } from "./components/FilterBar";
import type { AlertLog, Finding } from "./types";

const DEFAULT_FILTERS: Filters = EMPTY_FILTERS;

type AdminTab = "findings" | "comms" | "partners" | "regulations";

// ─── Alert map builder (shared between both views) ────────────────────────────

function buildAlertMap(alerts: AlertLog[]): Map<string, AlertLog> {
  const m = new Map<string, AlertLog>();
  for (const a of alerts) {
    const key = a.finding_id.includes(":")
      ? a.finding_id.split(":")[1]
      : a.finding_id;
    if (key) m.set(key, a);
  }
  return m;
}

// ─── Empty state (backend returned 503 / no assessment run yet) ───────────────

function EmptyStore({
  onPopulate,
  busy,
}: {
  onPopulate: () => void;
  busy: boolean;
}) {
  return (
    <div className="empty-state empty-store">
      <h2 className="empty-store-title">No compliance findings stored yet</h2>
      <p className="muted">
        The assessment store is empty. Run the pipeline to fetch live EU law,
        re-assess the portfolio, and notify affected companies.
      </p>
      <button
        className="btn-refresh btn-primary btn-inline"
        onClick={onPopulate}
        disabled={busy}
      >
        {busy ? (
          <>
            <span className="spinner" aria-hidden="true" /> Notifying…
          </>
        ) : (
          "📣 Notify all"
        )}
      </button>
    </div>
  );
}

// ─── Admin layout ─────────────────────────────────────────────────────────────

function AdminLayout({
  findings,
  findingsLoading,
  findingsEmpty,
  alerts,
  alertsLoading,
  alertsError,
  onAlertsSent,
  onPopulate,
  populating,
}: {
  findings: Finding[];
  findingsLoading: boolean;
  findingsEmpty: boolean;
  alerts: AlertLog[];
  alertsLoading: boolean;
  alertsError: string | null;
  onAlertsSent: () => void;
  onPopulate: () => void;
  populating: boolean;
}) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [activeTab, setActiveTab] = useState<AdminTab>("findings");

  const alertMap = useMemo(() => buildAlertMap(alerts), [alerts]);

  const filtered = useMemo(
    () => sortFindings(applyFilters(findings, filters)),
    [findings, filters]
  );

  const companies = useMemo(() => derivePortfolio(filtered), [filtered]);

  // Regulations are only fetched for their own tab.
  const {
    requirements,
    loading: reqLoading,
    error: reqError,
    empty: reqEmpty,
  } = useRequirements();

  if (findingsEmpty && findings.length === 0) {
    return (
      <div className="app-body">
        <main className="main-content">
          <EmptyStore onPopulate={onPopulate} busy={populating} />
        </main>
      </div>
    );
  }

  return (
    <>
      <FilterBar findings={findings} filters={filters} onChange={setFilters} />

      <div className="app-body">
        <main className="main-content">
          {/* Tabs on the left, live counts on the right */}
          <div className="content-head">
            <div className="tab-bar">
              <button
                className={`tab-btn ${activeTab === "findings" ? "tab-active" : ""}`}
                onClick={() => setActiveTab("findings")}
              >
                All Findings
              </button>
              <button
                className={`tab-btn ${activeTab === "comms" ? "tab-active" : ""}`}
                onClick={() => setActiveTab("comms")}
              >
                Communication Tracker
              </button>
              <button
                className={`tab-btn ${activeTab === "partners" ? "tab-active" : ""}`}
                onClick={() => setActiveTab("partners")}
              >
                Partner Portfolio
              </button>
              <button
                className={`tab-btn ${activeTab === "regulations" ? "tab-active" : ""}`}
                onClick={() => setActiveTab("regulations")}
              >
                Regulations
              </button>
            </div>

            <StatStrip findings={filtered} />
          </div>

          {findingsLoading && findings.length === 0 ? (
            <div className="loading-state">Loading findings…</div>
          ) : activeTab === "findings" ? (
            <>
              <FindingsTable findings={filtered} alertMap={alertMap} />
              <AuditTrail
                alerts={alerts}
                loading={alertsLoading}
                error={alertsError}
              />
            </>
          ) : activeTab === "comms" ? (
            <CommunicationTracker
              findings={filtered}
              alertMap={alertMap}
              onAlertsSent={onAlertsSent}
            />
          ) : activeTab === "partners" ? (
            <PartnerPortfolio companies={companies} />
          ) : (
            <RegulationsTable
              requirements={requirements}
              loading={reqLoading}
              error={reqError}
              empty={reqEmpty}
              onPopulate={onPopulate}
            />
          )}
        </main>
      </div>
    </>
  );
}

// ─── Customer layout ──────────────────────────────────────────────────────────

function CustomerLayout({
  company,
  loading,
  alerts,
}: {
  company: PortfolioCompany | undefined;
  loading: boolean;
  alerts: AlertLog[];
}) {
  const alertMap = useMemo(() => buildAlertMap(alerts), [alerts]);

  return (
    <div className="app-body customer-body">
      <main className="main-content main-content-full">
        {loading && !company ? (
          <div className="loading-state">Loading your compliance data…</div>
        ) : !company ? (
          <div className="empty-state">
            No open compliance findings for your account.
          </div>
        ) : (
          <CustomerView company={company} alertMap={alertMap} />
        )}
      </main>
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export function App() {
  const { session } = useSession();

  const {
    findings,
    loading: findingsLoading,
    error: findingsError,
    empty: findingsEmpty,
    refresh,
    lastFetched,
    applyFindings,
  } = useFindings();

  const {
    alerts,
    loading: alertsLoading,
    error: alertsError,
    refresh: refreshAlerts,
  } = useAlerts();

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [populating, setPopulating] = useState(false);

  const pushToast = useCallback((kind: ToastKind, text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  function handleRefresh() {
    refresh();
    refreshAlerts();
  }

  // The whole portfolio, derived from live findings.
  const portfolio = useMemo(() => derivePortfolio(findings), [findings]);

  const sessions = useMemo(
    () =>
      buildSessionOptions(
        portfolio.map((c) => ({ partnerId: c.partnerId, company: c.company }))
      ),
    [portfolio]
  );

  // Send a single test email via the alerting service.
  async function handleTestEmail(): Promise<string> {
    const d = await sendTestEmail();
    return `Test email → ${d.to}: ${d.status}`;
  }

  /**
   * Notify all — re-runs the whole backend pipeline (live EUR-Lex fetch →
   * re-assess → persist → notify) and updates the table from the response.
   */
  const handleNotifyAll = useCallback(async (): Promise<string> => {
    setPopulating(true);
    try {
      const data = await notifyAll();
      applyFindings(data.findings);
      refreshAlerts();
      return (
        `Notified ${data.findings_count} finding${data.findings_count !== 1 ? "s" : ""} ` +
        `from ${data.requirements_count} regulations · ${data.email.to}: ${data.email.status}`
      );
    } finally {
      setPopulating(false);
    }
  }, [applyFindings, refreshAlerts]);

  /** Same pipeline run, but driven from an empty state instead of the header. */
  const handlePopulate = useCallback(() => {
    handleNotifyAll()
      .then((msg) => pushToast("success", msg))
      .catch((err: unknown) =>
        pushToast("error", err instanceof Error ? err.message : "Refresh failed.")
      );
  }, [handleNotifyAll, pushToast]);

  const customerCompany =
    session.partnerId != null
      ? portfolio.find((c) => c.partnerId === session.partnerId)
      : undefined;

  const headerCount =
    session.role === "admin"
      ? findings.length
      : customerCompany?.findingCount ?? 0;

  return (
    <div className="app-root">
      <Header
        onRefresh={handleRefresh}
        onTestEmail={handleTestEmail}
        onNotifyAll={handleNotifyAll}
        lastFetched={lastFetched}
        findingCount={headerCount}
        sessions={sessions}
        onToast={pushToast}
      />

      {findingsError && (
        <div className="warning-banner">
          Assessment service unavailable — {findingsError}
        </div>
      )}

      {session.role === "admin" ? (
        <AdminLayout
          findings={findings}
          findingsLoading={findingsLoading}
          findingsEmpty={findingsEmpty}
          alerts={alerts}
          alertsLoading={alertsLoading}
          alertsError={alertsError}
          onAlertsSent={refreshAlerts}
          onPopulate={handlePopulate}
          populating={populating}
        />
      ) : (
        <CustomerLayout
          company={customerCompany}
          loading={findingsLoading}
          alerts={alerts}
        />
      )}

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
