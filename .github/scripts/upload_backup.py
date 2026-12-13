import os
import sys
import urllib.request
import urllib.error

filename = os.environ['FILENAME']
base_url = os.environ['SUPABASE_URL'].rstrip('/')
key      = os.environ['SUPABASE_SERVICE_ROLE_KEY']
prefix   = os.environ['BACKUP_PREFIX']

url = f'{base_url}/storage/v1/object/db-backups/{prefix}/{filename}'
print(f'Uploading {filename} ({os.path.getsize(filename) // 1024} KB) → db-backups/{prefix}/{filename}')

with open(filename, 'rb') as f:
    data = f.read()

req = urllib.request.Request(url, data=data, method='POST')
req.add_header('Authorization', f'Bearer {key}')
req.add_header('Content-Type', 'application/octet-stream')

try:
    with urllib.request.urlopen(req) as resp:
        print(f'Upload successful: HTTP {resp.status}')
except urllib.error.HTTPError as e:
    body = e.read().decode()
    print(f'Upload failed: HTTP {e.code} — {body}', file=sys.stderr)
    sys.exit(1)
