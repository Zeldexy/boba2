# DASHBOARD.md — Regulatory Radar · Part 4

> **Scope:** Everything needed to build and run `dashboard/app.py`. This file is the single
> reference for the Streamlit dashboard. Do not implement business logic here — consume it from
> the REST APIs below.

---

## 1. What the dashboard does

The dashboard is a **read-only compliance findings UI**. It:

1. Polls `assessment_service` for the current `Finding[]` list.
2. Polls `alerting_service` for the `alerts_log` audit trail.
3. Displays findings sorted by **deadline** (soonest first) then **severity** (`high → medium → low`).
4. Links every row to its `source_url` and shows when that source was accessed.
5. Shows alert delivery status from the audit log — the "auditable, would-EcoComply-use-it" angle.

It **never writes** to any service. It **never modifies** `dataset/`. All data arrives over HTTP.

---

## 2. Stack

| Concern | Library | Notes |
|---|---|---|
| UI framework | `streamlit` | `streamlit run dashboard/app.py` — serves on port **8501** |
| HTTP client | `httpx` | Sync client is fine; set explicit timeouts (5 s connect, 10 s read) |
| Data shaping | stdlib (`json`, `datetime`) | No pandas required; keep it light |
| Env/config | `python-dotenv` or `pydantic-settings` | Load `ASSESSMENT_URL`, `ALERTING_URL` from `.env` |

Install: `uv sync` from `dashboard/` (or repo root).
Run: `uv run streamlit run dashboard/app.py`

---

## 3. Upstream REST APIs

### 3.1 Assessment service — `GET /findings`

- **Base URL:** `ASSESSMENT_URL` env var, default `http://localhost:8082`
- **Endpoint:** `GET /findings`
- **Response:** `Finding[]` (JSON array; see §4 for the shape)
- **On error / service down:** show a Streamlit warning banner; display cached data if available.

### 3.2 Alerting service — `GET /alerts`

- **Base URL:** `ALERTING_URL` env var, default `http://localhost:8083`
- **Endpoint:** `GET /alerts`
- **Response:** `AlertLog[]` (JSON array; see §5 for the shape)
- **On error / service down:** show a warning banner; omit the audit column gracefully.

---

## 4. `Finding` — the core data shape

Each row in the main table is one `Finding`. Field reference (mirrors `contracts/models.py`
and `dataset/sample_expected_output.json`):

| Field | Type | Display use |
|---|---|---|
| `partner_id` | str | Filter sidebar, row identifier |
| `company` | str | Primary column |
| `product_id` | str | Row identifier |
| `product` | str | Primary column |
| `regulation` | str | Main column (e.g. "EU Battery Regulation 2023/1542 — Art. 77") |
| `requirement` | str | Tooltip / expanded row |
| `source_url` | str | **Clickable link** — mandatory; every row must have one |
| `gap` | str | Main column — why this product is non-compliant |
| `deadline` | date (ISO str) | Sort key #1; highlight overdue rows in red |
| `severity` | `"high"` \| `"medium"` \| `"low"` | Sort key #2; colour badge |
| `recommended_action` | str | Expanded row / tooltip |
| `alert.channel` | str | Badge in audit column |
| `alert.message` | str | Expandable in audit column |

**Severity colour convention**

| Value | Badge colour |
|---|---|
| `high` | red (`#dc2626`) |
| `medium` | amber (`#d97706`) |
| `low` | blue-grey (`#6b7280`) |

---

## 5. `AlertLog` — the audit trail shape

| Field | Type | Display use |
|---|---|---|
| `finding_id` | str | Join key to `Finding` |
| `partner_id` | str | — |
| `channel` | str | Badge |
| `sent_at` | datetime (ISO str) | "Alerted on …" timestamp |
| `status` | `"sent"` \| `"failed"` | Green / red dot |
| `message` | str | Expandable preview |

---

## 6. Page layout

```
┌─────────────────────────────────────────────────────────┐
│  🔍 Regulatory Radar                        [Refresh ↺]  │
│  EU Compliance Findings — EcoComply · live              │
├──────────────┬──────────────────────────────────────────┤
│  FILTERS     │  FINDINGS TABLE                          │
│              │  Company | Product | Gap | Deadline |    │
│  Partner ▾   │  Severity | Regulation | Source | Alert  │
│  Severity ▾  │                                          │
│  Regulation  │  ← sorted: deadline asc, severity desc → │
│  family ▾    │                                          │
│              │  [expandable row → requirement + action] │
│  Search 🔍   │                                          │
├──────────────┴──────────────────────────────────────────┤
│  AUDIT TRAIL  (collapsible section)                     │
│  Finding ID | Channel | Sent at | Status | Message ▾   │
└─────────────────────────────────────────────────────────┘
```

### 6.1 Header

- Title: **Regulatory Radar** (h1).
- Subtitle: service liveness indicators — green dot if API responds 200, red dot if down.
- A **Refresh** button (`st.button`) that re-runs the page (clears `st.cache_data`).

### 6.2 Sidebar filters

All filters are additive (AND logic):

| Control | Filters on |
|---|---|
| Multi-select: Partner | `partner_id` |
| Multi-select: Severity | `severity` |
| Multi-select: Regulation family | parsed from `regulation` string |
| Text search | substring match on `company`, `product`, `gap`, `regulation` |

### 6.3 Findings table

Use `st.dataframe` with these visible columns (in order):

1. **Company** — plain text
2. **Product** — plain text
3. **Gap** — plain text (truncate at 120 chars in cell; full text in expander)
4. **Deadline** — date; rows where `deadline < today` show in red
5. **Severity** — coloured badge (use `st.markdown` with inline HTML or a `column_config`)
6. **Regulation** — plain text
7. **Source** — `st.column_config.LinkColumn` pointing to `source_url`; label = "Source ↗"
8. **Alert sent** — green ✓ / red ✗ based on matching `AlertLog` entry

Click a row → expand a detail panel below the table showing:
- `requirement` (full text)
- `recommended_action`
- `alert.message` (the exact text that was / would be sent)
- `source_url` as a clickable hyperlink with the access timestamp if available

### 6.4 Audit trail section

Collapsible (`st.expander("Audit trail", expanded=False)`). Shows the raw `AlertLog[]` as a
`st.dataframe`: `finding_id`, `channel`, `sent_at`, `status`, `message` (truncated).

---

## 7. Data fetching & caching

```python
import streamlit as st
import httpx
from datetime import datetime

ASSESSMENT_URL = os.getenv("ASSESSMENT_URL", "http://localhost:8082")
ALERTING_URL   = os.getenv("ALERTING_URL",   "http://localhost:8083")

@st.cache_data(ttl=30)          # auto-refresh every 30 s
def fetch_findings() -> list[dict]:
    with httpx.Client(timeout=httpx.Timeout(10.0)) as client:
        r = client.get(f"{ASSESSMENT_URL}/findings")
        r.raise_for_status()
        return r.json()

@st.cache_data(ttl=30)
def fetch_alerts() -> list[dict]:
    with httpx.Client(timeout=httpx.Timeout(10.0)) as client:
        r = client.get(f"{ALERTING_URL}/alerts")
        r.raise_for_status()
        return r.json()
```

- `ttl=30` means data auto-refreshes every 30 seconds without a page reload.
- The **Refresh** button calls `st.cache_data.clear()` then `st.rerun()`.
- On `httpx.HTTPError` or connection failure, catch the exception, call `st.warning(...)`,
  and return `[]` so the page still renders.

---

## 8. Sorting logic

Apply in this order **before** rendering the table:

1. `deadline` ascending — `None` / missing deadlines sort to the **end**.
2. `severity` descending — `high` (0) → `medium` (1) → `low` (2).

```python
SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}

findings.sort(key=lambda f: (
    f.get("deadline") or "9999-12-31",
    SEVERITY_ORDER.get(f.get("severity", "low"), 99),
))
```

---

## 9. Overdue highlighting

A finding is **overdue** if `deadline < today` (ISO date string comparison is safe here).
In the dataframe, render the deadline cell red. Use `st.dataframe` with a custom styler or
`st.column_config.DateColumn` plus a `pandas.Styler` if pandas is already a transitive dep.

Simplest fallback without pandas: build an HTML table with `st.markdown(..., unsafe_allow_html=True)`.

---

## 10. Service liveness indicators

```python
def ping(url: str) -> bool:
    try:
        httpx.get(url + "/health", timeout=2.0).raise_for_status()
        return True
    except Exception:
        return False

assessment_ok = ping(ASSESSMENT_URL)
alerting_ok   = ping(ALERTING_URL)
```

Render as coloured dots in the header:

```python
st.markdown(
    f"Assessment service {'🟢' if assessment_ok else '🔴'}  "
    f"Alerting service {'🟢' if alerting_ok else '🔴'}"
)
```

---

## 11. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `ASSESSMENT_URL` | `http://localhost:8082` | Base URL for `assessment_service` |
| `ALERTING_URL` | `http://localhost:8083` | Base URL for `alerting_service` |

Load with `python-dotenv` (`load_dotenv()` at the top of `app.py`) or `pydantic-settings`.
Never hardcode URLs. Never log or display secrets.

---

## 12. `dashboard/pyproject.toml` — dependencies

```toml
[project]
name = "dashboard"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "streamlit>=1.35",
    "httpx>=0.27",
    "python-dotenv>=1.0",
]

[tool.ruff]
line-length = 100
```

---

## 13. File layout

```
dashboard/
├── app.py           # the entire Streamlit app (single file)
└── pyproject.toml   # deps above
```

No sub-packages needed. Keep `app.py` under ~300 lines by extracting helper functions
(`fetch_findings`, `fetch_alerts`, `render_findings_table`, `render_audit_trail`).

---

## 14. Definition of done (dashboard slice)

- [ ] `uv run streamlit run dashboard/app.py` starts without errors.
- [ ] Findings load from `assessment_service` and render in deadline/severity order.
- [ ] Every finding row has a working `source_url` link.
- [ ] Overdue deadlines are visually highlighted.
- [ ] Severity badges are colour-coded.
- [ ] Audit trail section shows alert log from `alerting_service`.
- [ ] Service-down state shows a warning banner rather than crashing.
- [ ] Sidebar filters (partner, severity, regulation, search) narrow the table.
- [ ] `ruff check dashboard/` passes with no errors.
