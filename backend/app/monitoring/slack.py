import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

_EMOJI = {
    "create": ":sparkles:",
    "update": ":pencil2:",
    "delete": ":wastebasket:",
    "login": ":key:",
    "logout": ":door:",
    "merge": ":twisted_rightwards_arrows:",
    "invite": ":email:",
    "archive": ":file_cabinet:",
    "restore": ":inbox_tray:",
    "orphan_children": ":scissors:",
}

_COLOR = {
    "create": "#2ecc71",
    "update": "#3498db",
    "delete": "#e74c3c",
    "login": "#9b59b6",
}


async def _actor_name(actor_id: int | None) -> str:
    if actor_id is None:
        return "system"
    try:
        from app.models.user import User
        user = await User.get_or_none(id=actor_id)
        if user:
            return user.display_name or user.email
    except Exception:  # noqa: BLE001
        pass
    return f"user#{actor_id}"


async def notify(entry) -> None:
    url = settings.slack_webhook_url
    if not url:
        return
    emoji = _EMOJI.get(entry.action, ":notepad_spiral:")
    color = _COLOR.get(entry.action, "#95a5a6")
    actor = await _actor_name(entry.actor_id)
    text = f"{emoji} *{entry.action}* `{entry.entity_type}#{entry.entity_id}` by *{actor}*"
    payload = {
        "attachments": [{
            "color": color,
            "text": text,
            "footer": entry.created_at.strftime("%Y-%m-%d %H:%M:%S UTC"),
        }]
    }
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            resp = await client.post(url, json=payload)
            if not resp.is_success:
                logger.warning("Slack notify failed: HTTP %s", resp.status_code)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Slack notify error: %s", exc)
