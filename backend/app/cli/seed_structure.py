"""Seed the knowledge-base STRUCTURE (no content) from structure_seed.json.

Sets up the modules grid, the Departments tiles and the KB home layout so a
fresh, empty database looks like the reviewed seed file: same cards, same
tiles, same access rules, all page-builder layouts empty. It never creates
pages, users or files.

    python -m app.cli.seed_structure            # apply once (no-op afterwards)
    python -m app.cli.seed_structure --dry-run  # show what would change
    python -m app.cli.seed_structure --force    # re-apply, overwriting edits

Idempotent: the first run records `structure_seeded` in app_settings, and later
runs do nothing unless --force is given, so admins' later edits are kept.
"""
import argparse
import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path

from tortoise import Tortoise

from app.core.database import TORTOISE_ORM
from app.core.logging import get_logger, setup_logging
from app.models.app_setting import AppSetting
from app.models.department_section import DepartmentSection
from app.models.enums import Department
from app.models.module import Module

logger = get_logger(__name__)

SEED_FILE = Path(__file__).with_name("structure_seed.json")
MARKER_KEY = "structure_seeded"
HOME_KEY = "kb_home_layout"

_MODULE_FIELDS = (
    "label", "icon", "order", "is_builtin", "grouping", "default_type",
    "hidden", "removed", "staff_access", "allowed_teams", "layout",
)
_DEPT_FIELDS = ("label", "icon", "order", "hidden", "staff_access", "allowed_teams", "layout")


def load_seed() -> dict:
    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    valid_depts = set(Department._value2member_map_)
    slugs = {m["slug"] for m in data["modules"]}
    for d in data["department_sections"]:
        if d["department"] not in valid_depts:
            raise SystemExit(f"Seed error: unknown department {d['department']!r}")
    for item in data["kb_home_layout"]["items"]:
        if item.get("type") != "card":
            continue
        ok = item["ref"] in slugs if item["kind"] == "module" else item["ref"] in valid_depts
        if not ok:
            raise SystemExit(f"Seed error: home card points at unknown {item['kind']} {item['ref']!r}")
    return data


async def apply(data: dict, dry_run: bool) -> None:
    for spec in data["modules"]:
        values = {k: spec[k] for k in _MODULE_FIELDS}
        row = await Module.get_or_none(slug=spec["slug"])
        action = "update" if row else "create"
        logger.info("module %-12s %s (removed=%s)", spec["slug"], action, values["removed"])
        if dry_run:
            continue
        if row:
            await row.update_from_dict(values).save()
        else:
            await Module.create(slug=spec["slug"], **values)

    for spec in data["department_sections"]:
        values = {k: spec[k] for k in _DEPT_FIELDS}
        row = await DepartmentSection.get_or_none(department=spec["department"])
        action = "update" if row else "create"
        logger.info("dept   %-12s %s (hidden=%s)", spec["department"], action, values["hidden"])
        if dry_run:
            continue
        if row:
            await row.update_from_dict(values).save()
        else:
            await DepartmentSection.create(department=spec["department"], **values)

    logger.info("home layout: %d item(s)", len(data["kb_home_layout"]["items"]))
    if dry_run:
        return
    await AppSetting.update_or_create(defaults={"value": data["kb_home_layout"]}, key=HOME_KEY)
    await AppSetting.update_or_create(
        defaults={"value": {"at": datetime.now(timezone.utc).isoformat()}}, key=MARKER_KEY
    )


async def seed_structure(force: bool, dry_run: bool) -> None:
    data = load_seed()
    await Tortoise.init(config=TORTOISE_ORM)
    try:
        if not force and await AppSetting.exists(key=MARKER_KEY):
            logger.info("Structure already seeded; nothing to do (use --force to re-apply).")
            return
        await apply(data, dry_run)
        logger.info("Dry run: nothing written." if dry_run else "Structure seeded.")
    finally:
        await Tortoise.close_connections()


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed KB structure (modules, departments, home grid).")
    parser.add_argument("--force", action="store_true", help="Re-apply even if already seeded")
    parser.add_argument("--dry-run", action="store_true", help="Show changes without writing")
    args = parser.parse_args()
    setup_logging()
    asyncio.run(seed_structure(args.force, args.dry_run))


if __name__ == "__main__":
    main()
