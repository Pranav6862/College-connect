"""Bounded single-process throttling for this development API, not a distributed limiter."""

import time
from collections import deque
from threading import Lock

from fastapi import HTTPException

_lock = Lock()
_buckets = {}


def check(key, limit, window):
    now = time.monotonic()
    with _lock:
        if len(_buckets) > 5000:
            for old in list(_buckets):
                if not _buckets[old] or now - _buckets[old][-1] > 900:
                    _buckets.pop(old, None)
            if len(_buckets) > 5000:
                raise HTTPException(429, "Server busy. Try again later.")
        hits = _buckets.setdefault(key, deque())
        while hits and now - hits[0] > window:
            hits.popleft()
        if len(hits) >= limit:
            raise HTTPException(
                429,
                "Too many requests. Try again later.",
                headers={"Retry-After": str(window)},
            )
        hits.append(now)


def address(request):
    return request.client.host if request.client else "unknown"
