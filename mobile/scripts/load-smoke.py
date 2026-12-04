"""Small opt-in read-only smoke, NOT a massive-student capacity certification."""
import argparse, concurrent.futures, json, os, time, urllib.request, urllib.error
p = argparse.ArgumentParser()
p.add_argument('--base', required=True)
p.add_argument('--requests', type=int, default=100)
p.add_argument('--concurrency', type=int, default=8)
p.add_argument('--endpoint', choices=['/api/health', '/api/projects', '/api/students'], default='/api/health')
a = p.parse_args()
assert os.environ.get('ALLOW_LOAD_TEST') == 'true', 'Only target an authorized isolated/staging deployment; set ALLOW_LOAD_TEST=true'
assert 1 <= a.requests <= 500 and 1 <= a.concurrency <= 32, 'Keep this smoke bounded'
assert a.base.startswith(('https://', 'http://127.0.0.1:', 'http://localhost:'))
headers = {}
if os.environ.get('LOAD_TEST_COOKIE'): headers['Cookie'] = os.environ['LOAD_TEST_COOKIE']
def call(_):
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(urllib.request.Request(a.base.rstrip('/') + a.endpoint, headers=headers), timeout=20) as r:
            # Consume in chunks; never retain names/private bodies in reports.
            count = 0
            while chunk := r.read(65536): count += len(chunk)
            status = r.status
    except urllib.error.HTTPError as e: status, count = e.code, 0
    except Exception: status, count = 0, 0
    return {'ms': (time.perf_counter()-start)*1000, 'status': status, 'bytes': count}
start=time.perf_counter()
with concurrent.futures.ThreadPoolExecutor(max_workers=a.concurrency) as executor: rows=list(executor.map(call, range(a.requests)))
times=sorted(row['ms'] for row in rows)
print(json.dumps({'scope':'Read-only synthetic small smoke, not representative student load', 'requests':a.requests,'concurrency':a.concurrency,'endpoint':a.endpoint,'seconds':round(time.perf_counter()-start,3),'p50_ms':round(times[len(times)//2],2),'p95_ms':round(times[min(len(times)-1,int(len(times)*.95))],2),'errors':sum(row['status'] != 200 for row in rows),'max_response_bytes':max(row['bytes'] for row in rows)},indent=2))
if any(row['status'] != 200 for row in rows): raise SystemExit(1)
