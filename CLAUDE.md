# Living High KB — Philippines (PH)

The **Philippines instance** of Living High's internal knowledge base, served at **kb.livinghigh.com.ph** (API at **api.livinghigh.com.ph**).

It is a configuration-only copy of the Australian KB (`D:\Living High DB`, live at kb.livinghigh.com.au). Same code, same design, same features, roles and modules. Only region settings differ, and it starts with **no data**: PH staff fill in areas, properties and documents themselves.

> Progress and checklists live in [ROADMAP.md](ROADMAP.md). Keep it updated: tick items as they're done.

---

## Ground rules (do not break)

1. **Never modify the AU system.** Don't touch the AU repo, Neon DB, Supabase bucket, Railway or Vercel. The only allowed AU access is **read-only** reads of module/department *configuration* (never pages, users, files or analytics).
2. **No shared infrastructure.** PH has its own Neon project, Supabase project, Railway project, Vercel project, GitHub repo and secrets (`JWT_SECRET` etc.). AU and PH users and data can never see each other.
3. **Same code as AU.** Region differences are expressed through **env vars / a small set of region constants**, not forked logic. Then a bug fix in one copy can be applied to the other with a plain diff. If you change shared behaviour here, note it in ROADMAP.md so it can be ported to AU (and vice versa).
4. **No AU data in this repo.** No page content, snapshots, conversation logs, invoices, HAR files or `.env` files. The git history starts fresh.
5. **Cost first.** Every infra and DB choice favours the cheapest option that stays fast for a small internal team (see "Cost & performance profile").

---

## What's different from AU

| Area | AU | PH |
|---|---|---|
| Domain | kb.livinghigh.com.au | kb.livinghigh.com.ph / api.livinghigh.com.ph |
| Time zone (analytics) | Australia/Sydney | Asia/Manila (`APP_TIMEZONE` / `VITE_APP_TIMEZONE`) |
| Date locale | en-AU | en-PH |
| "Suburb" label (UI only) | Suburb | **Area** (DB column stays `suburb` so code is identical) |
| Brand/footer text | "Sydney co-living" | Philippines wording |
| Email placeholders / sender | @livinghigh.com.au | @livinghigh.com.ph |
| Modules | Property Handbooks, Departments, Archive, Room Price Calculator, Inspection Application | Property Handbooks, Departments, Archive *(calculator & inspection apps not carried over)* |
| Module / department page-builder layouts | populated | **empty** |
| MCP connector (Claude) | on | **off** (not mounted: `MCP_ENABLED=false`) |
| Chatbot sync / Papyrs migration / Google import | configured | off (env left empty) |
| Weekly digest | removed | not present |

**Property Handbooks keeps its special layout:** it groups properties by **Area** (`Module.grouping = "suburb"`). Staff add an Area simply by creating a property with a new area value ("+ Add new area…"), and the area then appears as its own group.

**Departments** keeps AU's tile setup: Directors, Marketing, Helpdesk ("Helpdesk Management") and Accounting are visible, and the rest are hidden, all with empty layouts.

---

## Architecture (same as AU)

- **Backend:** FastAPI + Tortoise ORM + Aerich migrations (`backend/`), Gunicorn/Uvicorn.
- **Frontend:** React + Vite + Tiptap (`frontend/`).
- **DB:** Neon Postgres. **Storage:** Supabase Storage private bucket `kb-assets`, served via the backend proxy `/api/v1/media/file`.
- **Access model:** global role (super_admin / admin / gm / staff) + team memberships + per-page visibility (general / staff_only / team / restricted) + per-page assignments. Enforced server-side in `page_controller._restrict_for` / `_may_see_normal`.
- **Modules:** DB rows (`modules` table). The six built-ins are re-seeded on startup. In PH, *Company / General*, *Employees & HR* and *Policies* are seeded as `removed=true`, matching AU's current grid.

For the full feature description see the AU repo's CLAUDE.md. Behaviour is identical.

---

## Hosting (all in Singapore, the region closest to Manila)

| Service | PH setup |
|---|---|
| Neon | New project, region `aws-ap-southeast-1` (Singapore), PostgreSQL 18, pooled connection string |
| Supabase | New project, Singapore, private bucket `kb-assets` (Storage only, no Supabase DB used) |
| Railway | New project, Singapore region, root dir `backend`, `WEB_CONCURRENCY=1` |
| Vercel | New project, root dir `frontend`, `VITE_API_BASE=https://api.livinghigh.com.ph` |
| Email | Resend, verified domain `livinghigh.com.ph` |
| Backups | GitHub Actions: daily `pg_dump` → Supabase `db-backups/ph-kb/`; weekly incremental asset sync → R2 |

Co-locating all four in one region matters: AU loses ~400 ms per request to cross-region DB/storage hops.

---

## Cost & performance profile

- **One worker** (`WEB_CONCURRENCY=1`). This halves RAM on Railway and keeps the in-process WS hub, rate limiter and caches correct.
- **Neon scales to zero.** `DB_POOL_MIN_SIZE=0`, `DB_POOL_MAX_SIZE=5`, so no idle connections keep compute awake. Smallest compute (0.25 CU), autosuspend 5 min, short history retention.
- **Lean tables.** Retention purges run at most hourly: audit log 7 days, page views 30 days, expired refresh tokens.
- **Pinned dependencies** (`backend/requirements.txt`), so deploys are reproducible.
- **Immutable media caching.** Uploaded files have unique names, so the proxy serves them with long cache headers (less Supabase egress).
- **Unused features are off.** No MCP, chatbot sync, Papyrs or Google import code paths are active.

---

## Working conventions (inherited from AU)

- Routers per domain; Pydantic schemas separate from Tortoise models.
- Every mutating endpoint writes an `AuditLog` row.
- New DB changes = a new Aerich migration (copy the same migration to AU if the change is shared).
- Region-specific values: `backend/app/core/config.py` (env) and `frontend/src/constants/region.js` (Vite env). Nowhere else.
