"""Incremental off-site backup: Supabase `kb-assets` bucket -> Cloudflare R2.

Replaces the old weekly full tar.gz that was re-uploaded into the *same*
Supabase project (which doubled storage and wasn't off-site). This copies only
files that are new or whose size changed since the last run, so after the first
run each sync moves just a handful of files.

Safety:
  - The Supabase source is READ-ONLY here: we only list and download.
  - Nothing is ever deleted from R2 either. A file removed from the knowledge
    base stays in the backup, so an accidental delete is recoverable.
  - One failed file does not abort the run; failures are listed and the job
    exits non-zero at the end so the workflow (and Slack alert) flags it.

Restore: every object keeps its original key under R2_PREFIX, e.g.
`ph-kb/pages/12/abc.webp`, so copying that prefix back into `kb-assets`
(minus the prefix) restores it 1:1.
"""
import json
import os
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import boto3
from botocore.config import Config

TIMEOUT = 120
WORKERS = 8

src_base = os.environ['SUPABASE_URL'].rstrip('/')
src_key  = os.environ['SUPABASE_SERVICE_ROLE_KEY']
bucket   = os.environ.get('ASSET_BUCKET', 'kb-assets')

r2 = boto3.client(
    's3',
    endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
    aws_access_key_id=os.environ['R2_ACCESS_KEY_ID'],
    aws_secret_access_key=os.environ['R2_SECRET_ACCESS_KEY'],
    region_name='auto',
    config=Config(retries={'max_attempts': 5, 'mode': 'standard'}),
)
dst_bucket = os.environ['R2_BUCKET']
# Key prefix inside the R2 bucket, e.g. 'ph-kb/'. Empty = bucket root.
dst_prefix = os.environ.get('R2_PREFIX', '').strip('/')
dst_prefix = f'{dst_prefix}/' if dst_prefix else ''


def list_source(prefix=''):
    """Recursively list {path: size} for every file in the Supabase bucket."""
    out, offset, limit = {}, 0, 1000
    while True:
        payload = json.dumps({'prefix': prefix, 'limit': limit, 'offset': offset,
                              'sortBy': {'column': 'name', 'order': 'asc'}}).encode()
        req = urllib.request.Request(f'{src_base}/storage/v1/object/list/{bucket}',
                                     data=payload, method='POST')
        req.add_header('Authorization', f'Bearer {src_key}')
        req.add_header('Content-Type', 'application/json')
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            items = json.loads(resp.read())
        for item in items:
            full = f"{prefix}{item['name']}"
            meta = item.get('metadata')
            if meta is not None:
                out[full] = int(meta.get('size') or meta.get('contentLength') or -1)
            else:
                out.update(list_source(f'{full}/'))
        if len(items) < limit:
            return out
        offset += limit


def list_dest():
    out = {}
    pages = r2.get_paginator('list_objects_v2').paginate(Bucket=dst_bucket, Prefix=dst_prefix)
    for page in pages:
        for obj in page.get('Contents', []):
            out[obj['Key'][len(dst_prefix):]] = obj['Size']
    return out


def copy(path):
    url = f'{src_base}/storage/v1/object/{bucket}/{urllib.parse.quote(path)}'
    req = urllib.request.Request(url)
    req.add_header('Authorization', f'Bearer {src_key}')
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        ctype = resp.headers.get('Content-Type') or 'application/octet-stream'
        r2.upload_fileobj(resp, dst_bucket, f'{dst_prefix}{path}', ExtraArgs={'ContentType': ctype})


print(f'Listing source bucket {bucket} ...', flush=True)
src = list_source()
print(f'Listing destination R2 bucket {dst_bucket}/{dst_prefix} ...', flush=True)
dst = list_dest()

todo = [p for p, size in src.items() if dst.get(p) != size]
total_mb = sum(max(s, 0) for s in src.values()) / 1024 / 1024
print(f'Source: {len(src)} files ({total_mb:.0f} MB). Already backed up: '
      f'{len(src) - len(todo)}. To copy: {len(todo)}.', flush=True)

failures = []
with ThreadPoolExecutor(max_workers=WORKERS) as pool:
    futures = {pool.submit(copy, p): p for p in todo}
    for i, fut in enumerate(as_completed(futures), 1):
        if fut.exception():
            failures.append((futures[fut], fut.exception()))
        if i % 100 == 0 or i == len(todo):
            print(f'  {i}/{len(todo)}', flush=True)

print(f'Copied {len(todo) - len(failures)} file(s); {len(failures)} failed.', flush=True)
for path, exc in failures[:50]:
    print(f'  FAILED {path}: {exc}', file=sys.stderr)
sys.exit(1 if failures else 0)
