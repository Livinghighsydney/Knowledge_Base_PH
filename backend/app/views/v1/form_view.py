"""Form submission endpoint — emails collected responses to the configured address."""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr

from app.dependencies.auth import get_current_user
from app.models.user import User
from app.services.email_service import is_configured, send_form_response_email

router = APIRouter(tags=["forms"])


class FormFieldResponse(BaseModel):
    label: str
    value: str


class FormSubmitRequest(BaseModel):
    response_email: EmailStr
    form_title: str = ""
    responses: list[FormFieldResponse]


@router.post("/submit", status_code=status.HTTP_202_ACCEPTED)
async def submit_form(
    body: FormSubmitRequest,
    background_tasks: BackgroundTasks,
    _current_user: User = Depends(get_current_user),
) -> dict:
    if not is_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email delivery is not configured on this server.",
        )
    background_tasks.add_task(
        send_form_response_email,
        str(body.response_email),
        body.form_title,
        [r.model_dump() for r in body.responses],
    )
    return {"ok": True}
