"""Delete backup objects older than RETAIN_DAYS under db-backups/<BACKUP_PREFIX>/.

Only ever touches the `db-backups` bucket (never the live `kb-assets` bucket).
Safety rails:
  - lists every object (paginated), not just the first 100
  - keeps at least MIN_KEEP of the newest backups no matter how old they are,
    so a streak of failed runs can't prune away the last good copies
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

BUCKET   = 'db-backups'
base_url = os.environ['SUPABASE_URL'].rstrip('/')
key      = os.environ['SUPABASE_SERVICE_ROLE_KEY']
prefix   = os.environ['BACKUP_PREFIX'].strip('/')
days     = int(os.environ.get('RETAIN_DAYS', '7'))
min_keep = int(os.environ.get('MIN_KEEP', '3'))
headers  = {'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'}
cutoff   = datetime.now(timezone.utc) - timedelta(days=days)

if not prefix:
    raise SystemExit('BACKUP_PREFIX must not be empty')


def _request(url, data=None, method='GET'):
    req = urllib.request.Request(url, data=data, method=method)
    for k, v in headers.items():
        req.add_header(k, v)
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = resp.read()
    return json.loads(body) if body else None


def list_objects():
    objs, offset, limit = [], 0, 1000
    while True:
        payload = json.dumps({
            'prefix': f'{prefix}/', 'limit': limit, 'offset': offset,
            'sortBy': {'column': 'name', 'order': 'asc'},
        }).encode()
        items = _request(f'{base_url}/storage/v1/object/list/{BUCKET}', payload, 'POST')
        # Folders come back with metadata=None — only real files are pruned.
        objs.extend(i for i in items if i.get('metadata') is not None)
        if len(items) < limit:
            return objs
        offset += limit


objects = list_objects()
objects.sort(key=lambda o: o['created_at'] or o['updated_at'], reverse=True)
protected = {o['name'] for o in objects[:min_keep]}

deleted = 0
for obj in objects:
    stamp = datetime.fromisoformat((obj['created_at'] or obj['updated_at']).replace('Z', '+00:00'))
    if stamp >= cutoff or obj['name'] in protected:
        continue
    path = urllib.parse.quote(f'{prefix}/{obj["name"]}')
    _request(f'{base_url}/storage/v1/object/{BUCKET}/{path}', method='DELETE')
    print(f'Deleted: {prefix}/{obj["name"]}')
    deleted += 1

print(f'Pruned {deleted} of {len(objects)} object(s) under {prefix}/ '
      f'(cutoff {cutoff:%Y-%m-%d}, always keeping newest {min_keep})')
