import type { Finding, AlertLog } from "../types";
import { alertStatusDisplay } from "../types";

interface RowDetailProps {
  finding: Finding;
  alertEntry: AlertLog | undefined;
}

export function RowDetail({ finding: f, alertEntry }: RowDetailProps) {
  return (
    <div className="row-detail">
      <div className="detail-grid">
        {/* Requirement */}
        <section className="detail-section">
          <h3 className="detail-heading">Requirement</h3>
          <p className="detail-text">{f.requirement}</p>
        </section>

        {/* Recommended action */}
        <section className="detail-section">
          <h3 className="detail-heading">Recommended action</h3>
          <p className="detail-text">{f.recommended_action}</p>
        </section>

        {/* Source */}
        <section className="detail-section">
          <h3 className="detail-heading">Source</h3>
          <a
            href={f.source_url}
            target="_blank"
            rel="noreferrer"
            className="source-link-full"
          >
            {f.source_url}
          </a>
        </section>

        {/* Alert message */}
        <section className="detail-section">
          <h3 className="detail-heading">
            Alert message
            <span className="detail-badge">{f.alert.channel}</span>
          </h3>
          <pre className="detail-pre">{f.alert.message}</pre>
          {alertEntry && (
            <div className="alert-meta">
              <span className={`alert-dot ${alertStatusDisplay(alertEntry.status).cls}`}>
                {alertStatusDisplay(alertEntry.status).symbol}{" "}
                {alertStatusDisplay(alertEntry.status).label}
              </span>
              <span className="alert-ts">
                {new Date(alertEntry.sent_at).toLocaleString()}
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
