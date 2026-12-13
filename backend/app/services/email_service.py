"""Email delivery for invitations — Resend (HTTP API) preferred, SMTP fallback.

If neither is configured, `is_configured()` is False and callers fall back to
showing the invite link in the dashboard.
"""
import asyncio
import smtplib
from datetime import date
from email.message import EmailMessage

import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)

RESEND_ENDPOINT = "https://api.resend.com/emails"


def is_configured() -> bool:
    return bool(settings.resend_api_key or (settings.smtp_host and settings.email_from))


async def send_invite_email(to: str, invite_link: str, role: str) -> None:
    subject = "You're invited to Living High Ops"
    html = _invite_html(invite_link, role)
    text = _invite_text(invite_link, role)

    if settings.resend_api_key:
        await _send_resend(to, subject, html, text)
    else:
        await _send_smtp(to, subject, html, text)
    logger.info("Invite email sent to %s", to)


async def send_form_response_email(to: str, form_title: str, responses: list[dict]) -> None:
    subject = f"Form response: {form_title or 'Untitled form'}"
    html = _form_response_html(form_title, responses)
    text = _form_response_text(form_title, responses)
    if settings.resend_api_key:
        await _send_resend(to, subject, html, text)
    else:
        await _send_smtp(to, subject, html, text)
    logger.info("Form response email sent to %s", to)


async def send_password_reset_email(to: str, reset_link: str) -> None:
    subject = "Reset your Living High Ops password"
    html = _reset_html(reset_link)
    text = _reset_text(reset_link)

    if settings.resend_api_key:
        await _send_resend(to, subject, html, text)
    else:
        await _send_smtp(to, subject, html, text)
    logger.info("Password-reset email sent to %s", to)


def _role_label(role: str) -> str:
    """`super_admin` -> `Super Admin`, `gm` -> `GM`, etc."""
    role = (role or "").strip()
    if role.lower() == "gm":
        return "GM"
    return role.replace("_", " ").title() or "Team Member"


# Brand palette — mirrors the app's "Aqua Glass" design tokens (tokens.css).
# Inline styles + tables only: email clients (esp. Outlook) ignore <style>,
# gradients and backdrop-filter, so every colour has a solid fallback.
_DEEP = "#101d38"          # dark chrome (--grad-deep midpoint)
_DEEP_GRAD = "linear-gradient(160deg,#16233d 0%,#0d1526 55%,#101d38 100%)"
_BLUE = "#2559d9"          # --blue-600 (button solid fallback)
_BLUE_GRAD = "linear-gradient(135deg,#3b78ec 0%,#1e46b0 100%)"  # --grad-primary
_PAGE_BG = "#e9eef7"       # --bg
_STRONG = "#18212f"        # --text-strong
_TEXT = "#3a465b"          # --text
_MUTED = "#6a7891"         # --text-muted
_LINE = "#dae2ee"          # --line-strong-ish


def _invite_html(invite_link: str, role: str) -> str:
    role_label = _role_label(role)
    year = date.today().year
    font = ("'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,"
            "'Segoe UI',Roboto,Helvetica,Arial,sans-serif")
    return f"""\
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>You're invited to Living High Ops</title>
</head>
<body style="margin:0;padding:0;background-color:{_PAGE_BG};">
  <!-- preheader (hidden) -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
    Set your password and get started in Living High Ops.
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
         style="background-color:{_PAGE_BG};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"
               style="width:560px;max-width:100%;background-color:#ffffff;border:1px solid {_LINE};
                      border-radius:22px;overflow:hidden;box-shadow:0 20px 46px -24px rgba(16,36,78,0.28);">

          <!-- Header: dark aqua-glass chrome -->
          <tr>
            <td style="background-color:{_DEEP};background-image:{_DEEP_GRAD};padding:30px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="46" height="46" align="center" valign="middle"
                            style="background-color:{_BLUE};background-image:{_BLUE_GRAD};
                                   border-radius:13px;color:#ffffff;font-family:{font};
                                   font-weight:800;font-size:17px;letter-spacing:0.02em;">LH</td>
                        <td style="padding-left:14px;font-family:{font};">
                          <div style="color:#eaf1fb;font-size:17px;font-weight:700;
                                      letter-spacing:-0.01em;line-height:1.1;">Living High</div>
                          <div style="color:rgba(206,220,240,0.62);font-size:11px;font-weight:600;
                                      letter-spacing:0.16em;text-transform:uppercase;margin-top:3px;">
                            Internal Operations</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:38px 36px 30px;font-family:{font};">
              <h1 style="margin:0 0 14px;color:{_STRONG};font-size:23px;font-weight:800;
                         letter-spacing:-0.02em;line-height:1.25;">
                You're invited to Living High Ops
              </h1>
              <p style="margin:0 0 18px;color:{_TEXT};font-size:15px;line-height:1.65;">
                You've been invited to join the Living High team workspace as
                <strong style="color:{_STRONG};">{role_label}</strong>.
                Set your password to activate your account and get started.
              </p>

              <!-- CTA -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;">
                <tr>
                  <td align="center" bgcolor="{_BLUE}"
                      style="background-color:{_BLUE};background-image:{_BLUE_GRAD};border-radius:12px;">
                    <a href="{invite_link}"
                       style="display:inline-block;padding:14px 30px;font-family:{font};font-size:15px;
                              font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;
                              letter-spacing:-0.01em;">Accept invitation</a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 6px;color:{_MUTED};font-size:12.5px;line-height:1.5;">
                Or paste this link into your browser:
              </p>
              <p style="margin:0;word-break:break-all;">
                <a href="{invite_link}" style="color:{_BLUE};font-size:12.5px;
                   font-family:{font};text-decoration:underline;">{invite_link}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 36px 26px;border-top:1px solid {_LINE};font-family:{font};">
              <p style="margin:0;color:{_MUTED};font-size:12px;line-height:1.6;">
                If you weren't expecting this invitation, you can safely ignore this email.
              </p>
              <p style="margin:8px 0 0;color:#93a1b8;font-size:11.5px;">
                &copy; {year} Living High &middot; {settings.brand_tagline}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _invite_text(invite_link: str, role: str) -> str:
    year = date.today().year
    return (
        "You're invited to Living High Ops\n\n"
        f"You've been invited to join the Living High team workspace as {_role_label(role)}.\n"
        "Set your password to activate your account and get started:\n\n"
        f"{invite_link}\n\n"
        "If you weren't expecting this invitation, you can safely ignore this email.\n"
        f"© {year} Living High · {settings.brand_tagline}"
    )


def _reset_html(reset_link: str) -> str:
    """Password-reset email — same brand chrome as the invite, different copy."""
    year = date.today().year
    font = ("'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,"
            "'Segoe UI',Roboto,Helvetica,Arial,sans-serif")
    return f"""\
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Reset your Living High Ops password</title>
</head>
<body style="margin:0;padding:0;background-color:{_PAGE_BG};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
    Reset your Living High Ops password — this link expires soon.
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
         style="background-color:{_PAGE_BG};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"
               style="width:560px;max-width:100%;background-color:#ffffff;border:1px solid {_LINE};
                      border-radius:22px;overflow:hidden;box-shadow:0 20px 46px -24px rgba(16,36,78,0.28);">

          <!-- Header: dark aqua-glass chrome -->
          <tr>
            <td style="background-color:{_DEEP};background-image:{_DEEP_GRAD};padding:30px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="46" height="46" align="center" valign="middle"
                            style="background-color:{_BLUE};background-image:{_BLUE_GRAD};
                                   border-radius:13px;color:#ffffff;font-family:{font};
                                   font-weight:800;font-size:17px;letter-spacing:0.02em;">LH</td>
                        <td style="padding-left:14px;font-family:{font};">
                          <div style="color:#eaf1fb;font-size:17px;font-weight:700;
                                      letter-spacing:-0.01em;line-height:1.1;">Living High</div>
                          <div style="color:rgba(206,220,240,0.62);font-size:11px;font-weight:600;
                                      letter-spacing:0.16em;text-transform:uppercase;margin-top:3px;">
                            Internal Operations</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:38px 36px 30px;font-family:{font};">
              <h1 style="margin:0 0 14px;color:{_STRONG};font-size:23px;font-weight:800;
                         letter-spacing:-0.02em;line-height:1.25;">
                Reset your password
              </h1>
              <p style="margin:0 0 18px;color:{_TEXT};font-size:15px;line-height:1.65;">
                We received a request to reset the password for your Living High Ops
                account. Click the button below to choose a new one. This link
                expires in a couple of hours.
              </p>

              <!-- CTA -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;">
                <tr>
                  <td align="center" bgcolor="{_BLUE}"
                      style="background-color:{_BLUE};background-image:{_BLUE_GRAD};border-radius:12px;">
                    <a href="{reset_link}"
                       style="display:inline-block;padding:14px 30px;font-family:{font};font-size:15px;
                              font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;
                              letter-spacing:-0.01em;">Reset password</a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 6px;color:{_MUTED};font-size:12.5px;line-height:1.5;">
                Or paste this link into your browser:
              </p>
              <p style="margin:0;word-break:break-all;">
                <a href="{reset_link}" style="color:{_BLUE};font-size:12.5px;
                   font-family:{font};text-decoration:underline;">{reset_link}</a>
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 36px 26px;border-top:1px solid {_LINE};font-family:{font};">
              <p style="margin:0;color:{_MUTED};font-size:12px;line-height:1.6;">
                If you didn't request a password reset, you can safely ignore this
                email — your password won't change.
              </p>
              <p style="margin:8px 0 0;color:#93a1b8;font-size:11.5px;">
                &copy; {year} Living High &middot; {settings.brand_tagline}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _reset_text(reset_link: str) -> str:
    year = date.today().year
    return (
        "Reset your Living High Ops password\n\n"
        "We received a request to reset your password. Open the link below to "
        "choose a new one (it expires in a couple of hours):\n\n"
        f"{reset_link}\n\n"
        "If you didn't request a password reset, you can safely ignore this "
        "email — your password won't change.\n"
        f"© {year} Living High · {settings.brand_tagline}"
    )


async def _send_resend(to: str, subject: str, html: str, text: str) -> None:
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(
            RESEND_ENDPOINT,
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            json={
                "from": settings.email_from,
                "to": [to],
                "subject": subject,
                "html": html,
                "text": text,
            },
        )
    if not resp.is_success:
        raise RuntimeError(f"Resend {resp.status_code}: {resp.text[:200]}")


def _form_response_html(form_title: str, responses: list[dict]) -> str:
    year = date.today().year
    font = ("'Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,"
            "'Segoe UI',Roboto,Helvetica,Arial,sans-serif")
    rows_html = "".join(
        f"""<tr>
              <td style="padding:10px 14px;font-family:{font};font-size:13.5px;
                         color:{_MUTED};font-weight:600;white-space:nowrap;
                         border-bottom:1px solid {_LINE};width:30%;">{r.get('label','')}</td>
              <td style="padding:10px 14px;font-family:{font};font-size:13.5px;
                         color:{_STRONG};border-bottom:1px solid {_LINE};">{r.get('value','')}</td>
            </tr>"""
        for r in responses
    )
    return f"""\
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Form response: {form_title or 'Untitled form'}</title>
</head>
<body style="margin:0;padding:0;background-color:{_PAGE_BG};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
         style="background-color:{_PAGE_BG};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"
               style="width:560px;max-width:100%;background-color:#ffffff;border:1px solid {_LINE};
                      border-radius:22px;overflow:hidden;box-shadow:0 20px 46px -24px rgba(16,36,78,0.28);">

          <tr>
            <td style="background-color:{_DEEP};background-image:{_DEEP_GRAD};padding:26px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="42" height="42" align="center" valign="middle"
                      style="background-color:{_BLUE};background-image:{_BLUE_GRAD};
                             border-radius:11px;color:#ffffff;font-family:{font};
                             font-weight:800;font-size:15px;">LH</td>
                  <td style="padding-left:13px;font-family:{font};">
                    <div style="color:#eaf1fb;font-size:16px;font-weight:700;">Living High</div>
                    <div style="color:rgba(206,220,240,0.62);font-size:11px;font-weight:600;
                                letter-spacing:0.16em;text-transform:uppercase;margin-top:2px;">
                      Internal Operations</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:32px 36px 12px;font-family:{font};">
              <h1 style="margin:0 0 6px;color:{_STRONG};font-size:20px;font-weight:800;
                         letter-spacing:-0.02em;">New form response</h1>
              <p style="margin:0 0 20px;color:{_MUTED};font-size:13.5px;">
                {form_title or 'Untitled form'}
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                     style="border:1px solid {_LINE};border-radius:10px;overflow:hidden;">
                {rows_html}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 36px 26px;border-top:1px solid {_LINE};font-family:{font};">
              <p style="margin:0;color:#93a1b8;font-size:11.5px;">
                &copy; {year} Living High &middot; {settings.brand_tagline}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _form_response_text(form_title: str, responses: list[dict]) -> str:
    year = date.today().year
    lines = [f"New form response — {form_title or 'Untitled form'}", ""]
    for r in responses:
        lines.append(f"{r.get('label','')}: {r.get('value','')}")
    lines += ["", f"© {year} Living High · {settings.brand_tagline}"]
    return "\n".join(lines)


async def _send_smtp(to: str, subject: str, html: str, text: str) -> None:
    def _sync() -> None:
        msg = EmailMessage()
        msg["From"] = settings.email_from
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(text)
        msg.add_alternative(html, subtype="html")
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            if settings.smtp_use_tls:
                server.starttls()
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)

    await asyncio.to_thread(_sync)
