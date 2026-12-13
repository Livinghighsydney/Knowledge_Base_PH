# ROADMAP — Living High KB (Philippines)

Legend: `[x]` done · `[ ]` to do · `[~]` in progress · **(you)** = needs your account access or a decision

Decisions confirmed (2026-12-13): "Suburb" becomes **Area** in the UI; all module and department layouts **empty**; **MCP off**; Property Handbooks keeps its group-by-area layout; carry over all modules **except** Room Price Calculator and Inspection Application.

---

## Phase 0 — Setup docs
- [x] Create `D:\Living High KB PH`
- [x] Write `CLAUDE.md` (rules, AU vs PH differences, hosting, cost profile)
- [x] Write `ROADMAP.md` (this file)

## Phase 1 — Clean copy of the codebase
- [x] Copy `backend/` and `frontend/` source from AU (no `.env`, `venv`, `node_modules`, `__pycache__`, `dist`). Git-tracked files from the AU working tree only (244 files)
- [x] Leave out AU data and one-off files: `convos.json`, KB snapshots, invoice PDF, HAR, screenshots, `backups/`, `restore_test/`, `analytics/`, `recordings/`, Papyrs and Cloudinary migration scripts and their progress JSON (also excluded: `backend/scripts/`, `backend/app/services/papyrs/`, `backend/seed.py`, `papyrs-migration-CLAUDE.md`)
- [x] Copy the GitHub backup workflows (already fixed for pg_dump 18 + R2) and point them at PH prefixes: DB dumps → `db-backups/ph-kb/`, assets → R2 under `ph-kb/` (new `R2_PREFIX` in `sync_assets_r2.py`), schedules at 2am Manila, AU-only legacy-purge step dropped
- [x] `git init` with fresh history (no AU history; nothing committed yet)
- [x] `.gitignore`, `.env.example` files with PH defaults

## Phase 2 — PH localisation (config only)
- [x] Region constants: backend `APP_TIMEZONE` (Asia/Manila) + `BRAND_TAGLINE` + `ANALYTICS_EXCLUDED_EMAILS` in `config.py`; frontend `src/constants/region.js` (timezone, locale `en-PH`, `AREA_LABEL`, email domain, brand words)
- [x] Analytics time zone Sydney → Asia/Manila (backend + "Sydney time" labels in UI). Also fixed: day buckets and "Today" started at UTC midnight (8am Manila) → now local midnight
- [x] Date formatting `en-AU` → `en-PH` (via `LOCALE`)
- [x] "Suburb" → **"Area"** in every UI label, placeholder and message (DB field unchanged): area picker, page facts, module description, tour text
- [x] Brand text: login brand panel + email footers ("Sydney co-living" → Philippines)
- [x] Email placeholders `@livinghigh.com.au` → `@livinghigh.com.ph` (login, forgot password, invite, page builder)
- [x] Onboarding demo data: region-neutral places ("12 Park Lane", Riverside…) and region-domain emails
- [x] Config defaults: CORS / frontend origin / WordPress URL → `.com.ph`
- [x] Remove AU-only references (analytics excluded-email list now env-driven and empty; AU seed email)
- [x] MCP off by default (`MCP_ENABLED=false`)
- [x] Papyrs off: `/migrations` router mounts only if `app/services/papyrs/` exists (it doesn't in PH)

## Phase 3 — Empty data, same structure
- [x] Startup seeding matches AU's grid: Property Handbooks, Departments, Archive visible; Company / Employees / Policies seeded as removed (`BUILTIN_MODULES_REMOVED` setting)
- [x] Department tiles match AU: Directors, Marketing, Helpdesk ("Helpdesk Management"), Accounting visible; Leasing, Cleaning, Maintenance, Leadership, Onshore, Offshore hidden; **all layouts empty**
- [x] Home grid layout (`kb_home_layout`) = AU's, minus Room Price Calculator and Inspection Application cards (Properties, Helpdesk, Marketing, Accounting, Directors)
- [x] Config read **read-only** from AU (READ ONLY transaction, config columns only) into the reviewed seed file `backend/app/cli/structure_seed.json`. AU's two removed test modules ("test 1", "test 2") left out
- [x] Idempotent seed command: `python -m app.cli.seed_structure` (`--dry-run`, `--force`)
- [~] First super admin via `python -m app.cli.seed_admin --email … --role super_admin` (new `--role` option; password prompted) **(you: which email?)**

## Phase 4 — Database & cost optimisation
- [x] Pin exact dependency versions from the working AU environment (`sentry-sdk` pinned in Phase 5: not installed in AU's venv). Dropped never-imported `pgvector`, `anthropic`, `psycopg2-binary`
- [x] `WEB_CONCURRENCY=1` default in Dockerfile
- [x] Neon pool: `DB_POOL_MIN_SIZE=0`, `DB_POOL_MAX_SIZE=5` (allows scale-to-zero). **Bug fixed:** `_with_pool_size` forced `minsize ≥ 1`, so 0 was ignored and one idle connection kept Neon awake. Idle connections now close after `DB_POOL_IDLE_SECONDS=60`
- [x] Review indexes against the real query paths: all hot paths covered (pages by category + partial active index, `page_views.viewed_at`, `audit_logs.created_at`, `refresh_tokens.jti`). Found 5 plain indexes duplicating UNIQUE constraints (modules.slug, department_sections.department, migration_jobs.kind, refresh_tokens.jti, users.email) and a few unindexed FKs; negligible at PH table sizes, so **no schema change** (keeps migrations identical to AU). Candidate cleanup for both copies later
- [x] Retention purges (audit 7d, views 30d, expired refresh tokens), hourly-throttled: already present; they run on writes, never on a timer, so they don't wake an idle DB
- [x] Long cache headers on proxied media: uuid-named uploads/avatars → `private, max-age=31536000, immutable`; anything else keeps 10 min
- [ ] Neon console settings **(you)**: Singapore region, 0.25 CU min/max, autosuspend 5 min, history retention ≤ 1 day

## Phase 5 — Local verification
- [x] Fresh Postgres 18 (Docker) → `aerich upgrade` builds the full schema from zero (all 29 migrations)
- [x] Backend boots, seeds structure, health check OK (local + production Docker image on Python 3.12 with 1 worker; MCP and `/migrations` not mounted)
- [x] Frontend builds; empty KB API returns the same cards and tiles as AU (Properties, Departments, Archive; Directors, Marketing, Helpdesk Management, Accounting; home grid of 5). Bundle has no AU strings. *Visual click-through in a browser not done yet: do it on the Vercel preview in Phase 7*
- [x] Create area + property (new area "Makati" appears as its own group), department doc, upload image (S3 stand-in; proxy serves it with immutable cache), invite + accept user (staff view correct), archive, audit log → test DB, storage and image wiped

## Phase 6 — Provision hosting **(you: accounts)**
- [x] GitHub repo `Livinghighsydney/Knowledge_Base_PH` + push (initial commit `cc973a1`)
- [ ] Neon project (Singapore) → `DATABASE_URL` **(blocked: needs a Neon API key; AU .env only holds AU's DB URL)**
- [ ] Supabase project (Singapore) → private bucket `kb-assets` + S3 keys **(blocked: needs a Supabase access token; AU .env only holds AU's project keys)**
- [~] Railway project `living-high-kb-ph` created (workspace "livinghighsydney's Projects", id `2e7d7888-…`). Still to do: service from `backend/`, Singapore region, env vars, `api.livinghigh.com.ph` (after Neon + Supabase)
- [x] Vercel project `living-high-kb-ph` (team Livinghigh, separate from AU's `living-high-kb`): root `frontend`, Vite, Node 24, Git-connected to `Livinghighsydney/Knowledge_Base_PH` (main). Env vars `VITE_API_BASE`, `VITE_APP_TIMEZONE`, `VITE_APP_LOCALE`. Domain `kb.livinghigh.com.ph` added
- [~] DNS at Porkbun (API access on for livinghigh.com.ph only). Resend records added (DKIM `resend._domainkey`, MX + SPF TXT `send`, CNAME `rsend`). `kb` CNAME → Vercel added. Still to add: `api` (Railway). The default parking ALIAS and wildcard CNAME are still in place.
- [~] Resend: domain `livinghigh.com.ph` added (Tokyo region). DNS is published and verification is triggered; waiting on Resend. Separate PH key, sending-only, restricted to that domain (stored in gitignored `backend/.env.production.local`)
- [ ] GitHub secrets for backups (Neon URL, Supabase, R2, Slack)
- First super admin: `zunair@livinghigh.com.au` (seed after Neon is up)

## Phase 7 — Go-live checks
- [ ] Seed structure + super admin on production
- [ ] End-to-end: login, invite, accept invite, create area/property, upload, archive, audit log
- [ ] Run both backup workflows once manually
- [ ] Hand-over notes

---

## Changes to port between AU ⇄ PH
_(Record any shared-code fix made in one copy that the other also needs.)_
- PH → AU candidates: region constants (timezone/locale), `DB_POOL_MIN_SIZE=0`, `WEB_CONCURRENCY=1`, pinned requirements, media cache headers.
- PH → AU (bug fix): `analytics_controller.get_summary` used UTC midnight for the range start and UTC dates for day buckets while views were bucketed by local date. AU loses ~10–11 h of "Today" and mis-buckets early-morning views. Fixed here with local-midnight `since` and local-date buckets.
- PH → AU: `views/v1/router.py` mounts `/migrations` only when `app.services.papyrs` exists (harmless in AU).
- PH → AU (cost bug): `core/database._with_pool_size` clamps `minsize` to ≥ 1; PH allows 0 and adds `max_inactive_connection_lifetime` (`DB_POOL_IDLE_SECONDS`).
- PH → AU: immutable `Cache-Control` for uuid-named media in `media_view.serve_file`.
- PH → AU: email footer text via `settings.brand_tagline`; analytics exclusions via `ANALYTICS_EXCLUDED_EMAILS` (AU sets its dev email there); `backup` R2 sync supports `R2_PREFIX`.
