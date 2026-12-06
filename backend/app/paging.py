"""
Paging helpers for the list endpoints.

Two routers list collections that can grow (projects, notifications), and both
need the same three decisions: how big a page may be, how to skip rows, and how
to tell the client the real total. Keeping that in one small module means the
two endpoints cannot drift apart.

`limit=0` means "the whole collection". That is the shape the existing frontend
expects, so it stays the default and nothing already working changes.
"""

from __future__ import annotations

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

# A single page may not exceed this. The number is a guard against one request
# loading an entire college, not a product decision.
MAX_PAGE = 200


def window(limit: int, offset: int) -> tuple[int, int]:
    """Clamp the requested window to something a single page may return.

    A limit above MAX_PAGE is reduced here and then reported back in the
    X-Page-Limit header, so a client can see the real page size instead of
    silently receiving fewer rows than it asked for.
    """
    limit = max(0, int(limit))
    if limit > MAX_PAGE:
        limit = MAX_PAGE
    return limit, max(0, int(offset))


def sql_limit(limit: int, offset: int) -> str:
    """The LIMIT/OFFSET fragment, or an empty string for an unpaged request.

    The values are already integers built by `window()`, never user text, so
    interpolating them here cannot inject anything.
    """
    return f" LIMIT {int(limit)} OFFSET {int(offset)}" if limit else ""


def page(rows, total: int, limit: int = 0, offset: int = 0):
    """Return a JSON list with the paging headers the client reads.

    X-Total-Count is always sent so a caller can build a pager without a second
    request. X-Page-Limit is sent only when the request was actually paged, and
    it reports the limit that was applied rather than the one requested.
    """
    headers = {"X-Total-Count": str(int(total))}
    if limit:
        headers["X-Page-Limit"] = str(int(limit))
        headers["X-Page-Offset"] = str(int(offset))
    return JSONResponse(jsonable_encoder(rows), headers=headers)
