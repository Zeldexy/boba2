# CLAUDE.md — Regulatory Radar (dashboard)

> Persistent project context for **Claude Code**. Loaded automatically at the start of every
> session in this directory. Keep it current — re-run `/init` after structural changes, but
> preserve the hand-written sections (domain model, data dictionary, rules, conventions);
> an auto-scan won't reconstruct them.

**Project:** Regulatory Radar — EU product-compliance monitoring for **EcoComply**
(hackathon: GenAI Builders Day, GDGoC TUM Campus Heilbronn · alerting via Twilio).

---

## 1. Scope of THIS repository — read first

**This repo contains only Part 4: the frontend dashboard.** It is a **React 18 + Vite 5 +
TypeScript** single-page app. There is **no Python code here.**

The three backend services (`extraction`, `assessment`, `alerting`) live **outside this repo** and
are consumed over REST at `localhost:8081/8082/8083`. Do not scaffold them here, and do not add a
`pyproject.toml`, `uv` workspace, or `docker-compose.yml` unless explicitly asked — this is a
Node/npm project.

If a task mentions rule extraction, the gap engine, or Twilio dispatch, it belongs to a backend
service. From here, the only correct move is to **consume or mock its HTTP contract** (§4).

---

## 2. Non-negotiables

- **All data is live. There are no fixtures.** Every list hydrates from the REST endpoints in §4.
  Do not reintroduce a checked-in dataset, a seed array, or a placeholder constant — if something
  cannot be fetched, derive it from what can (see §6.4) or leave it out.
- **The dashboard is read-mostly.** It renders findings and can *trigger* sends
  (`POST /alerts`, `/dispatch`, `/test-email`, `/refresh`). It never computes compliance verdicts —
  gap logic belongs to `assessment_service`.
- **Every finding row must expose its `source_url`.** No source → no finding. This is the
  auditability angle the whole project is judged on; never drop the link from a table or detail panel.
- **Alerts go only to our own Twilio test number / inbox.** Contacts in findings are synthetic
  (`@example.com`, placeholder phones).
- **Customer role sees only its own tenant.** `CustomerLayout` resolves exactly one
  `PortfolioCompany` by `partner_id` and passes only that. Any new customer-facing view must do the same.
- **`EU` in any market field means all 27 member states.**

---

## 3. Stack, build, run

| Concern | Choice |
|---|---|
| Framework | React 18 (function components + hooks, no state library) |
| Build | Vite 5 · `@vitejs/plugin-react` |
| Language | TypeScript 5.4, `strict` |
| Styling | One hand-written stylesheet, `src/index.css` — **no CSS framework, no CSS-in-JS** |
| HTTP | native `fetch`, wrapped in `src/api.ts`; base URLs in `src/config.ts` |
| Data | 100% live REST — regulations, findings, and deliveries all come from the services |

Requires **Node 18+**. All commands run from `dashboard/`:

```bash
npm install
npm run dev        # Vite dev server on http://localhost:8501 (strictPort — fails if taken)
npm run build      # tsc && vite build  → dist/
npm run preview    # serve the production build
npm run typecheck  # tsc --noEmit
```

> `npm run lint` is defined but **currently broken**: there is no ESLint config file in the repo
> (`.eslintrc*` / `eslint.config.js` missing) so it exits 2. Either add a config or don't rely on it
> in CI. `npm run typecheck` is the working gate.

**Verification bar for any change here:** `npm run typecheck` clean **and** `npm run build` green.
There is no test suite yet — if you add one, Vitest + Testing Library is the natural fit.

---

## 4. Backend contract (what this app calls)

Base URLs live in **`src/config.ts`** only — env-driven with localhost defaults. Copy `.env.example`
to `.env` to override. Never write a service URL anywhere else. Every service enables CORS, so
browser calls go direct; the proxy block in `vite.config.ts` is a legacy fallback and is **not** used.

| Service | Port | Env var | Endpoints this app uses |
|---|---|---|---|
| `extraction_service` | 8081 | `VITE_EXTRACTION_URL` | `GET /requirements`, `GET /requirements/{celex}`, `GET /health` |
| `assessment_service` | 8082 | `VITE_ASSESSMENT_URL` | `GET /findings`, `GET /health` |
| `alerting_service` | 8083 | `VITE_ALERTING_URL` | `GET /alerts/log`, `GET /alerts/log/{product_id}`, `POST /alerts`, `POST /dispatch`, `POST /test-email`, `POST /refresh`, `GET /health` |

Notes that bite:

- **503 is an empty state, not an error.** Both GET stores answer `503 {"detail": "...trigger POST
  /refresh..."}` when the database is unpopulated. `ApiError.isEmptyStore` / `isEmptyStoreError()`
  detect it; the hooks set `empty: true` instead of `error`, and the UI offers **Notify all**.
  Never render a 503 as a failure banner.
- **`GET /alerts/log` returns `Delivery[]`, not `AlertLog[]`.** `deliveryToAlertLog()` in `api.ts`
  adapts it, synthesising `finding_id` as `"<partner_id>:<product_id>"`. The UI keys alerts by
  `product_id`, so `buildAlertMap()` in `App.tsx` splits that back apart. Keep both sides in sync.
- **`status: "simulated"` is a SUCCESS**, not a failure — it means a credential is deliberately
  absent. `alertStatusDisplay()` in `types.ts` renders it as a ✓. Never style it as an error.
- **Reads are fast (~200 ms), writes are not.** `TIMEOUT.read` is 15 s; `TIMEOUT.write` is 120 s
  because `POST /refresh` runs the whole pipeline in 20–60 s. Any new write must use the write
  timeout and a visible progress state — never fire one on page load.
- Findings and alerts **auto-poll every 30 s** (`POLL_MS` in `config.ts`). Regulations do not poll;
  they load once when the Regulations tab mounts.
- `fetchRequirement` (single CELEX), `fetchAlertsForProduct`, and `pingExtraction` are implemented
  but not yet wired into a view.

---

## 5. Repository map

```
boba2/
├── CLAUDE.md                 # this file
├── README.md                 # STUB (just "# boba2") — not a brief, despite old references
├── DASHBOARD.md              # ⚠ STALE — describes a Streamlit build that no longer exists (§10)
├── partners.json             # stray duplicate of dashboard/src/data/partners.json
├── package-lock.json         # stray — there is no package.json at this level
├── .gitignore                # still references the old Python layout; harmless
│
└── dashboard/                # ← the actual app
    ├── index.html
    ├── package.json · package-lock.json
    ├── tsconfig.json · tsconfig.node.json
    ├── vite.config.ts        # port 8501, strictPort, legacy /api proxy
    ├── .env.example          # VITE_{EXTRACTION,ASSESSMENT,ALERTING}_URL
    └── src/
        ├── main.tsx          # entry — mounts <App> inside <SessionProvider>
        ├── App.tsx           # root: header + filter bar + AdminLayout | CustomerLayout
        ├── config.ts         # THE place for base URLs, timeouts, poll interval
        ├── api.ts            # every HTTP call in the app lives here + ApiError
        ├── portfolio.ts      # derives company → product → finding from live findings
        ├── types.ts          # Finding, AlertLog, Delivery, Requirement, severity helpers
        ├── index.css         # the entire design system (§8)
        ├── EcoComplyLogo.png # original logo (2816×1536, 1.4 MB) — source only, not shipped
        ├── assets/
        │   └── ecocomply-logo.png     # 256×256 square crop — favicon + header mark
        ├── context/SessionContext.tsx   # mock auth; options built from live companies
        ├── hooks/            # useFindings · useAlerts (poll 30 s) · useRequirements (once)
        └── components/
            ├── Header.tsx             # teal navbar, role switcher, liveness, Notify all
            ├── Toast.tsx              # app-level action feedback, auto-dismiss
            ├── FilterBar.tsx          # horizontal filters + Filters type + applyFilters()
            ├── StatStrip.tsx          # KPI strip beside the tabs
            ├── FindingsTable.tsx      # company → product → finding tree
            ├── RowDetail.tsx          # expanded finding panel
            ├── AuditTrail.tsx         # collapsible delivery log
            ├── CommunicationTracker.tsx  # follow-up view; dispatches alerts
            ├── PartnerPortfolio.tsx      # company roll-up derived from findings
            ├── RegulationsTable.tsx      # the in-force EU obligation store
            └── CustomerView.tsx          # single-tenant product cards
```

---

## 6. Application structure

### 6.1 Roles (mock auth)

`SessionContext` holds only the current `Session`. The **selectable tenants are derived from the
live findings** — `buildSessionOptions()` maps the companies returned by `derivePortfolio()` into
admin + one option per company. There is **no real auth**; swap `SessionContext` when it exists.

Consequence: a company with zero open findings is not selectable. That is correct — the backend has
no customer registry, only gaps.

- **Admin** → `AdminLayout`: four tabs (All Findings · Communication Tracker · Partner Portfolio ·
  Regulations), plus the audit trail.
- **Customer** → `CustomerLayout`: receives exactly one `PortfolioCompany`, rendered as one card per
  affected product with that product's findings.

### 6.2 Filtering

`Filters` (`companies`, `severities`, `regFamilies`, `search`) lives in `App.tsx` and is applied by
`applyFilters()` — both exported from `FilterBar.tsx`. Filters are **additive (AND)**; search is a
substring match over company + product + gap + regulation. Every option list is computed from the
findings in hand, so the bar never offers a filter that matches nothing.

Regulation families are derived at runtime by `extractRegFamily()`, which splits the human-readable
`regulation` string on the first em/en dash.

### 6.3 Sorting

Everywhere findings are listed: **`deadline` ascending** (null → `"9999-12-31"`, sorts last), then
**severity** (`high` 0 → `medium` 1 → `low` 2 via `SEVERITY_ORDER`) — `sortFindings()` in
`portfolio.ts`. A finding with `deadline < today` is **overdue** and must be visually flagged.

### 6.4 The derived portfolio (`portfolio.ts`)

**The backend exposes no partners endpoint.** `derivePortfolio(findings)` is the single place that
reconstructs the company → product → finding tree, and `FindingsTable`, `PartnerPortfolio`,
`CustomerView`, and the session switcher all consume it. Contact address and channel come from the
finding's own `alert.to` / `alert.channel`.

What is therefore **not available anywhere in the UI**, because no endpoint serves it: product
category, substances, compliance streams, certs held, seeded known gaps, HQ country, per-SKU
markets, and contact names. Don't add a UI that needs them without adding an endpoint first.

---

## 7. Data shapes

### 7.1 `Finding` — one product × one unmet requirement (`types.ts`)

`partner_id`, `company`, `product_id`, `product`, `regulation`, `requirement`, **`source_url`**,
`gap`, `deadline` (ISO date | null), `severity`, `recommended_action`, `alert { channel, to, message }`.

There is no server-side id: the UI's row key is `` `${partner_id}:${product_id}:${regulation}` ``.

### 7.2 `Requirement` — one in-force EU obligation (`types.ts`)

From `GET :8081/requirements`. Key fields: `update_id`, `celex`, `title`, `summary`,
`regulation_family`, `published_date`, `effective_date`, `deadline_date`, `severity`,
`action_required`, **`source_url`**, `scope { categories, substances, markets, conditions }`,
`change_type`, `corrects`.

- `scope.categories` is either the literal string `"all"` or an array of category keys — always
  narrow the union before mapping over it.
- `RegulationFamily` must stay in sync with the extraction service's enum. It currently covers the
  classic product families plus the digital ones: `ai_act`, `cyber_resilience`, `data_act`, `nis2`,
  `product_liability`, `data_protection`.

### 7.3 `PortfolioCompany` / `PortfolioProduct` (`portfolio.ts`)

Not a wire type — the derived tree described in §6.4. `PortfolioCompany` carries `partnerId`,
`company`, `products[]`, `findingCount`, `worstSeverity` (a `SEVERITY_ORDER` rank, lower = worse),
`nextDeadline`, `overdueCount`, `contact`, `channel`. Use `severityLabel(rank)` to turn a rank back
into `"high" | "medium" | "low"`.

---

## 8. Design system (`src/index.css`)

Single stylesheet, plain class names, CSS custom properties at `:root`. **Add styles there, not as
inline `style={{}}` or a new CSS file.** (Existing inline styles for severity/substance badges are
data-driven — leave them.)

- **Primary: `--accent: #0dbba6`** (teal), with a ramp: `--accent-hi`, `--accent-dark`,
  `--accent-ink`, `--accent-ink-strong`, `--accent-soft`, `--accent-soft-2`, `--accent-border`,
  `--accent-grad`. **There is no blue in this UI** — never reintroduce one.
- **Severity colours are semantic and fixed**: high `#dc2626`, medium `#d97706`, low `#6b7280`
  (`SEVERITY_COLORS` / `SEVERITY_BG` in `types.ts`, mirrored by `--sev-*` tokens). Do not re-theme these.
- The navbar is `#0dbba6` with **deep-teal ink text**, not white — white on this mint fails contrast
  (~2.4:1). Small pills (active tabs/chips) use `--accent-grad` with white text.
- **Layout is horizontal**: teal navbar → sticky one-row filter bar → segmented tabs + KPI strip →
  content cards. **There is no sidebar** (removed); filters go in `FilterBar`.
- Panels are cards: 1px border, `--radius` 8px, `--shadow-sm`, and a 3px `--accent` left edge on the
  primary panel (`.ft-root`, `.cv-product-group`).

---

## 9. Conventions

- Function components + hooks. Local `useState`; `useMemo` for derived lists keyed on their inputs.
- **All HTTP goes through `src/api.ts`; all base URLs and timeouts through `src/config.ts`.** No
  `fetch` and no service literal in a component.
- Types in `src/types.ts` mirror the backend contract. If the contract changes, update `types.ts` in
  the **same** change.
- Import types with `import type { … }` (`verbatimModuleSyntax`-friendly).
- Keep the file-tree comment banners (`// ─── Section ───`) — they're the house style.
- Never introduce a regulation-family string that the extraction service's enum doesn't define.
- Don't add dependencies casually: the app currently ships **only** `react` + `react-dom`.
- Two buttons run different pipelines and must not be conflated: the header's **Notify all**
  (`POST :8083/refresh`) re-extracts, re-assesses, and notifies; the Communication Tracker's
  **Send all alerts** (`POST :8083/dispatch`) only dispatches alerts for findings already stored.

---

## 10. Known stale docs & loose ends

Fix or delete these rather than trusting them:

- **`DASHBOARD.md` is obsolete** — it specifies a Streamlit `dashboard/app.py` (`st.dataframe`,
  `@st.cache_data`, `httpx`, `uv run streamlit`) that was replaced by this React app. Its §4/§5 data
  shapes and §8 sorting rules are still accurate; everything about Streamlit is not. It also
  documents `GET /alerts`, which is really `GET /alerts/log`.
- **`README.md` is an empty stub** despite older references to it as "the challenge brief".
- **Root `package-lock.json` is a stray** — there is no `package.json` at that level.
- **`.gitignore` still targets the old Python layout** (`__pycache__`, `.ruff_cache`, `.venv`,
  `build_dataset.py`). Harmless, just noise.
- **No ESLint config** → `npm run lint` fails (§3). **No tests** of any kind.
- **There is no `GET /partners` endpoint.** Adding one (shape: the old `partners.json` — products
  with category/substances/streams, contacts, `compliance_status`) is the single change that would
  let the Category filter, substance/stream tags, and certs/known-gaps panels come back. See §6.4.
- Files referenced by the pre-2026-07 AGENTS.md that **do not exist in this repo**: `SOURCES.md`,
  `DATASET_README.md`, `dataset/`, `contracts/`, `taxonomy.json`, `regulatory_updates.json`,
  `pyproject.toml`, `docker-compose.yml`, `orchestrator/`, `.bob/`.

---

## 11. Working with Claude Code in this repo

- **Plan first** for anything touching more than one component or the API layer; implement directly
  for contained UI edits.
- Point at files with `@` mentions — `@dashboard/src/api.ts`, `@dashboard/src/types.ts` — instead of
  pasting large files into the prompt.
- After UI changes, run `npm run typecheck` and `npm run build`; describe visual changes explicitly
  since screenshots aren't available in this environment.
- Project-wide rules and permissions belong in `.claude/settings.json`; reusable workflows belong in
  `.claude/skills/`. Neither directory exists yet — create them only when there's something real to put in.
- Re-run `/init` after adding a service or restructuring, then re-check §5 and §10 by hand.
