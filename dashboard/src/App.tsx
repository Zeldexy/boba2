import { useState, useMemo } from "react";
import { useFindings } from "./hooks/useFindings";
import { useAlerts } from "./hooks/useAlerts";
import { usePartners } from "./hooks/usePartners";
import { Header } from "./components/Header";
import { Sidebar, applyFilters } from "./components/Sidebar";
import { FindingsTable } from "./components/FindingsTable";
import { AuditTrail } from "./components/AuditTrail";
import { CommunicationTracker } from "./components/CommunicationTracker";
import { AdminPartnersTable } from "./components/AdminPartnersTable";
import { CustomerView } from "./components/CustomerView";
import { useSession } from "./context/SessionContext";
import { sendTestEmail, refreshAll } from "./api";
import type { Filters } from "./components/Sidebar";
import type { AlertLog, Finding } from "./types";
import { SEVERITY_ORDER } from "./types";

const DEFAULT_FILTERS: Filters = {
  companies: [],
  severities: [],
  regFamilies: [],
  categories: [],
  search: "",
};

function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const da = a.deadline ?? "9999-12-31";
    const db = b.deadline ?? "9999-12-31";
    if (da !== db) return da < db ? -1 : 1;
    return (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99);
  });
}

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

// ─── Admin layout ─────────────────────────────────────────────────────────────

function AdminLayout({
  findings,
  findingsLoading,
  findingsError,
  alerts,
  alertsLoading,
  alertsError,
  onAlertsSent,
}: {
  findings: Finding[];
  findingsLoading: boolean;
  findingsError: string | null;
  alerts: AlertLog[];
  alertsLoading: boolean;
  alertsError: string | null;
  onAlertsSent: () => void;
}) {
  const { partners } = usePartners();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [activeTab, setActiveTab] = useState<"findings" | "comms" | "partners">("findings");

  const alertMap = useMemo(() => buildAlertMap(alerts), [alerts]);

  // Build product_id → category map once; shared by Sidebar and applyFilters
  const productCategoryMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of partners) {
      for (const prod of p.products) m.set(prod.product_id, prod.category);
    }
    return m;
  }, [partners]);

  const filtered = useMemo(
    () => sortFindings(applyFilters(findings, filters, productCategoryMap)),
    [findings, filters, productCategoryMap]
  );

  return (
    <>
      {findingsError && (
        <div className="warning-banner">
          Assessment service unavailable — {findingsError}
        </div>
      )}
      <div className="app-body">
        <Sidebar findings={findings} partners={partners} filters={filters} onChange={setFilters} />

        <main className="main-content">
          {/* Tab bar */}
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
          </div>

          {findingsLoading && findings.length === 0 ? (
            <div className="loading-state">Loading findings…</div>
          ) : activeTab === "findings" ? (
            <>
              <FindingsTable
                findings={filtered}
                alertMap={alertMap}
                selectedId={null}
                onSelect={() => {}}
                partners={partners}
              />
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
          ) : (
            <AdminPartnersTable partners={partners} />
          )}
        </main>
      </div>
    </>
  );
}

// ─── Customer layout ──────────────────────────────────────────────────────────

function CustomerLayout({
  findings,
  findingsLoading,
  findingsError,
  alerts,
  partnerId,
}: {
  findings: Finding[];
  findingsLoading: boolean;
  findingsError: string | null;
  alerts: AlertLog[];
  partnerId: string;
}) {
  const { partnerMap } = usePartners();
  const partner = partnerMap.get(partnerId);

  // Hard-filter: only this customer's data
  const ownFindings = useMemo(
    () => sortFindings(findings.filter((f) => f.partner_id === partnerId)),
    [findings, partnerId]
  );

  const alertMap = useMemo(() => buildAlertMap(alerts), [alerts]);

  if (!partner) {
    return (
      <div className="app-body customer-body">
        <main className="main-content main-content-full">
          <div className="loading-state">Partner data not found for {partnerId}.</div>
        </main>
      </div>
    );
  }

  return (
    <>
      {findingsError && (
        <div className="warning-banner">
          Service temporarily unavailable — {findingsError}
        </div>
      )}
      <div className="app-body customer-body">
        <main className="main-content main-content-full">
          {findingsLoading && ownFindings.length === 0 ? (
            <div className="loading-state">Loading your compliance data…</div>
          ) : (
            <CustomerView
              partner={partner}
              findings={ownFindings}
              alertMap={alertMap}
            />
          )}
        </main>
      </div>
    </>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export function App() {
  const { session } = useSession();

  const {
    findings,
    loading: findingsLoading,
    error: findingsError,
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

  function handleRefresh() {
    refresh();
    refreshAlerts();
  }

  // Send a single test email via the alerting service (defaults to configured inbox).
  async function handleTestEmail(): Promise<string> {
    const d = await sendTestEmail();
    return `Test email → ${d.to}: ${d.status}`;
  }

  // Live-refresh laws → re-assess → email summary, and update the table in place.
  async function handleRefreshAll(): Promise<string> {
    const data = await refreshAll();
    applyFindings(data.findings);
    refreshAlerts();
    return `Refreshed ${data.findings_count} findings from ${data.requirements_count} requirements · emailed ${data.email.to}: ${data.email.status}`;
  }

  // Count used in the header
  const headerCount =
    session.role === "admin"
      ? findings.length
      : findings.filter((f) => f.partner_id === session.partnerId).length;

  return (
    <div className="app-root">
      <Header
        onRefresh={handleRefresh}
        onTestEmail={handleTestEmail}
        onRefreshAll={handleRefreshAll}
        lastFetched={lastFetched}
        findingCount={headerCount}
      />

      {session.role === "admin" ? (
        <AdminLayout
          findings={findings}
          findingsLoading={findingsLoading}
          findingsError={findingsError}
          alerts={alerts}
          alertsLoading={alertsLoading}
          alertsError={alertsError}
          onAlertsSent={refreshAlerts}
        />
      ) : (
        <CustomerLayout
          findings={findings}
          findingsLoading={findingsLoading}
          findingsError={findingsError}
          alerts={alerts}
          partnerId={session.partnerId ?? "P001"}
        />
      )}
    </div>
  );
}
