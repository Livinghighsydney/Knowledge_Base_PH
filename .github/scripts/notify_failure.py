"""Post a short failure alert to Slack. No-op (exit 0) if no webhook is set."""
import json
import os
import sys
import urllib.request

webhook = os.environ.get('SLACK_WEBHOOK_URL', '').strip()
name = sys.argv[1] if len(sys.argv) > 1 else 'Backup workflow'
if not webhook:
    print('SLACK_WEBHOOK_URL not set — skipping alert')
    sys.exit(0)

text = f':rotating_light: *{name}* failed. Logs: {os.environ.get("RUN_URL", "(no link)")}'
req = urllib.request.Request(webhook, data=json.dumps({'text': text}).encode(),
                             method='POST', headers={'Content-Type': 'application/json'})
try:
    urllib.request.urlopen(req, timeout=20)
    print('Slack alert sent')
except Exception as exc:  # noqa: BLE001 — an alert failure must not mask the real one
    print(f'Slack alert failed: {exc}')
