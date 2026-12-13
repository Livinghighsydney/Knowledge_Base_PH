"""KB home layout — ordered list of heading + card items for the knowledge base grid."""
import uuid
from fastapi import APIRouter, Depends

from app.dependencies.auth import get_current_user, require_admin
from app.models.app_setting import AppSetting
from app.models.user import User

router = APIRouter()
_KEY = "kb_home_layout"


@router.get("")
async def get_kb_layout(_: User = Depends(get_current_user)):
    setting = await AppSetting.get_or_none(key=_KEY)
    return setting.value if setting else {"items": []}


@router.put("")
async def save_kb_layout(body: dict, _: User = Depends(require_admin)):
    raw = body.get("items") if isinstance(body.get("items"), list) else []
    clean = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        t = item.get("type")
        item_id = str(item.get("id") or uuid.uuid4())[:64]
        if t == "heading":
            text = str(item.get("text") or "")[:200].strip()
            color = str(item.get("color") or "default")[:20]
            if color not in ("default", "blue", "green", "orange", "purple", "red"):
                color = "default"
            size = str(item.get("size") or "md")[:5]
            if size not in ("sm", "md", "lg"):
                size = "md"
            dropdown = bool(item.get("dropdown"))
            clean.append({"id": item_id, "type": "heading", "text": text, "color": color, "size": size, "dropdown": dropdown})
        elif t == "card":
            kind = item.get("kind")
            ref = str(item.get("ref") or "")[:64]
            if kind in ("module", "dept") and ref:
                clean.append({"id": item_id, "type": "card", "kind": kind, "ref": ref})
    await AppSetting.update_or_create(defaults={"value": {"items": clean}}, key=_KEY)
    return {"items": clean}
