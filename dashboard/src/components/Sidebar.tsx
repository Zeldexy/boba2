import type { Finding, Severity } from "../types";
import type { Partner } from "../data/partners.types";

// ─── Filter contract ──────────────────────────────────────────────────────────

export interface Filters {
  /** Company names (not IDs — displayed as-is). */
  companies: string[];
  severities: Severity[];
  regFamilies: string[];
  categories: string[];
  /** Single search string shared with the table's own search bar. */
  search: string;
}

// ─── Sidebar props ────────────────────────────────────────────────────────────

interface SidebarProps {
  findings: Finding[];
  /** Full partner list so we can derive categories from the portfolio. */
  partners: Partner[];
  filters: Filters;
  onChange: (f: Filters) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function extractRegFamily(regulation: string): string {
  const parts = regulation.split(/\s*[—–-]\s*/);
  return parts[0]?.trim() ?? regulation;
}

const ALL_SEVERITIES: Severity[] = ["high", "medium", "low"];

// ─── Reusable multi-select chip group ─────────────────────────────────────────

function ChipGroup({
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
  function toggle(opt: string) {
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
  }
  if (options.length === 0) return null;
  return (
    <div className="filter-group">
      <div className="filter-label">{label}</div>
      <div className="chip-list">
        {options.map((opt) => (
          <button
            key={opt}
            className={`chip ${value.includes(opt) ? "chip-active" : ""}`}
            onClick={() => toggle(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Sidebar component ────────────────────────────────────────────────────────

export function Sidebar({ findings, partners, filters, onChange }: SidebarProps) {
  // Company names present in current findings
  const allCompanies = [...new Set(findings.map((f) => f.company))].sort();

  // Regulation families present in current findings
  const allFamilies = [...new Set(findings.map((f) => extractRegFamily(f.regulation)))].sort();

  // Categories: join partner products to findings by product_id
  const productCategoryMap = new Map<string, string>();
  for (const p of partners) {
    for (const prod of p.products) {
      productCategoryMap.set(prod.product_id, prod.category);
    }
  }
  const allCategories = [
    ...new Set(findings.map((f) => productCategoryMap.get(f.product_id) ?? "unknown")),
  ].sort();

  const hasActiveFilter =
    filters.companies.length > 0 ||
    filters.severities.length > 0 ||
    filters.regFamilies.length > 0 ||
    filters.categories.length > 0 ||
    filters.search.trim() !== "";

  return (
    <aside className="sidebar">
      <div className="sidebar-inner">
        {/* ── Search (shared with table search bar) ── */}
        <div className="filter-group">
          <div className="filter-label">Search</div>
          <input
            className="search-input"
            type="text"
            placeholder="company, product, gap, regulation…"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
          />
        </div>

        {/* ── Company ── */}
        <ChipGroup
          label="Company"
          options={allCompanies}
          value={filters.companies}
          onChange={(v) => onChange({ ...filters, companies: v })}
        />

        {/* ── Severity ── */}
        <ChipGroup
          label="Severity"
          options={ALL_SEVERITIES}
          value={filters.severities}
          onChange={(v) => onChange({ ...filters, severities: v as Severity[] })}
        />

        {/* ── Regulation ── */}
        <ChipGroup
          label="Regulation"
          options={allFamilies}
          value={filters.regFamilies}
          onChange={(v) => onChange({ ...filters, regFamilies: v })}
        />

        {/* ── Category ── */}
        <ChipGroup
          label="Category"
          options={allCategories}
          value={filters.categories}
          onChange={(v) => onChange({ ...filters, categories: v })}
        />

        {/* ── Clear ── */}
        {hasActiveFilter && (
          <button
            className="btn-clear"
            onClick={() =>
              onChange({ companies: [], severities: [], regFamilies: [], categories: [], search: "" })
            }
          >
            Clear all
          </button>
        )}
      </div>
    </aside>
  );
}

// ─── Filter logic (exported so App can use it) ────────────────────────────────

export function applyFilters(
  findings: Finding[],
  f: Filters,
  productCategoryMap: Map<string, string>
): Finding[] {
  const q = f.search.toLowerCase();
  return findings.filter((fi) => {
    if (f.companies.length && !f.companies.includes(fi.company)) return false;
    if (f.severities.length && !f.severities.includes(fi.severity)) return false;
    if (f.regFamilies.length) {
      if (!f.regFamilies.includes(extractRegFamily(fi.regulation))) return false;
    }
    if (f.categories.length) {
      const cat = productCategoryMap.get(fi.product_id) ?? "unknown";
      if (!f.categories.includes(cat)) return false;
    }
    if (q) {
      const cat = productCategoryMap.get(fi.product_id) ?? "";
      const haystack =
        `${fi.company} ${fi.product} ${fi.gap} ${fi.regulation} ${cat}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
