import { useEffect, useRef, useState } from "react";
import type { Finding, Severity } from "../types";

// ─── Filter contract ──────────────────────────────────────────────────────────
// Every option list is derived from the live findings — there is no static
// vocabulary in the frontend.

export interface Filters {
  /** Company names (not IDs — displayed as-is). */
  companies: string[];
  severities: Severity[];
  regFamilies: string[];
  /** Single search string shared with the table's own search bar. */
  search: string;
}

interface FilterBarProps {
  findings: Finding[];
  filters: Filters;
  onChange: (f: Filters) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function extractRegFamily(regulation: string): string {
  const parts = regulation.split(/\s*[—–-]\s*/);
  return parts[0]?.trim() ?? regulation;
}

const ALL_SEVERITIES: Severity[] = ["high", "medium", "low"];

export const EMPTY_FILTERS: Filters = {
  companies: [],
  severities: [],
  regFamilies: [],
  search: "",
};

// ─── Multi-select dropdown (used for the long option lists) ───────────────────

function FilterDropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle(opt: string) {
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
  }

  if (options.length === 0) return null;

  return (
    <div className="fb-dropdown" ref={ref}>
      <button
        className={`fb-trigger ${value.length > 0 ? "fb-trigger-active" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span>{label}</span>
        {value.length > 0 && <span className="fb-count">{value.length}</span>}
        <span className="fb-caret" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="fb-popover" role="listbox" aria-label={label}>
          <div className="fb-popover-head">
            <span>{label}</span>
            {value.length > 0 && (
              <button className="btn-clear" onClick={() => onChange([])}>
                Reset
              </button>
            )}
          </div>
          <div className="fb-options">
            {options.map((opt) => {
              const on = value.includes(opt);
              return (
                <button
                  key={opt}
                  role="option"
                  aria-selected={on}
                  className={`fb-option ${on ? "fb-option-on" : ""}`}
                  onClick={() => toggle(opt)}
                >
                  <span className="fb-check" aria-hidden="true">✓</span>
                  <span className="fb-option-label">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── FilterBar component ──────────────────────────────────────────────────────

export function FilterBar({ findings, filters, onChange }: FilterBarProps) {
  const allCompanies = [...new Set(findings.map((f) => f.company))].sort();
  const allFamilies = [
    ...new Set(findings.map((f) => extractRegFamily(f.regulation))),
  ].sort();

  const activeCount =
    filters.companies.length +
    filters.severities.length +
    filters.regFamilies.length +
    (filters.search.trim() !== "" ? 1 : 0);

  function toggleSeverity(sev: Severity) {
    onChange({
      ...filters,
      severities: filters.severities.includes(sev)
        ? filters.severities.filter((s) => s !== sev)
        : [...filters.severities, sev],
    });
  }

  return (
    <div className="filter-bar">
      <div className="filter-bar-inner">
        {/* ── Search ── */}
        <div className="fb-search-wrap">
          <span className="fb-search-icon" aria-hidden="true">🔍</span>
          <input
            className="search-input fb-search"
            type="text"
            placeholder="Search company, product, gap, regulation…"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
          />
        </div>

        <span className="fb-divider" aria-hidden="true" />

        {/* ── Severity (short list — always inline) ── */}
        <div className="fb-inline-group">
          <span className="fb-label">Severity</span>
          <div className="chip-list">
            {ALL_SEVERITIES.map((sev) => (
              <button
                key={sev}
                className={`chip ${filters.severities.includes(sev) ? "chip-active" : ""}`}
                onClick={() => toggleSeverity(sev)}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        <span className="fb-divider" aria-hidden="true" />

        {/* ── Long lists as dropdowns so the bar stays one row ── */}
        <FilterDropdown
          label="Company"
          options={allCompanies}
          value={filters.companies}
          onChange={(v) => onChange({ ...filters, companies: v })}
        />
        <FilterDropdown
          label="Regulation"
          options={allFamilies}
          value={filters.regFamilies}
          onChange={(v) => onChange({ ...filters, regFamilies: v })}
        />

        <span className="fb-spacer" />

        {activeCount > 0 && (
          <button
            className="btn-clear fb-clear"
            onClick={() => onChange({ ...EMPTY_FILTERS })}
          >
            Clear all ({activeCount})
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Filter logic (exported so App can use it) ────────────────────────────────

export function applyFilters(findings: Finding[], f: Filters): Finding[] {
  const q = f.search.toLowerCase();
  return findings.filter((fi) => {
    if (f.companies.length && !f.companies.includes(fi.company)) return false;
    if (f.severities.length && !f.severities.includes(fi.severity)) return false;
    if (f.regFamilies.length) {
      if (!f.regFamilies.includes(extractRegFamily(fi.regulation))) return false;
    }
    if (q) {
      const haystack =
        `${fi.company} ${fi.product} ${fi.gap} ${fi.regulation}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
