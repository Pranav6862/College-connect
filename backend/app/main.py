"""
Application entry point.

Wires the FastAPI app together: the database schema migration on startup, the
request body limit, security headers, error handling, and every domain router
(auth, profiles, projects, learning, reports, AI, files, notifications).

Read this file first to see which module owns which URL prefix. Business rules
live in the routers themselves, not here.
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from psycopg import IntegrityError, OperationalError
from psycopg_pool import PoolTimeout, TooManyRequests

from . import ai, auth, files, github, learning, profiles, projects, reports
from .db import close_pool, connection, migrate


@asynccontextmanager
async def lifespan(app):
    try:
        migrate()
        yield
    finally:
        close_pool()


app = FastAPI(title="College Connect API", version="0.1.0", lifespan=lifespan)
for module in [auth, profiles, projects, learning, files, reports, ai, github]:
    app.include_router(module.router)


@app.get("/api/health")
def health():
    with connection() as db:
        db.execute("SELECT 1")
    return {
        "status": "ok",
        "database": "PostgreSQL",
        "recommendations": "Python hybrid; all-MiniLM-L6-v2, 384 dimensions",
        "authentication": "opaque HttpOnly sessions + CSRF",
    }


@app.exception_handler(IntegrityError)
async def integrity(request, exc):
    return JSONResponse(
        status_code=409,
        content={"detail": "Record conflicts with an existing record or relationship"},
    )


@app.exception_handler(PoolTimeout)
@app.exception_handler(TooManyRequests)
async def database_busy(request, exc):
    return JSONResponse(status_code=503, content={"detail": "Server is busy. Please retry shortly."}, headers={"Retry-After": "5"})


@app.exception_handler(OperationalError)
async def database_unavailable(request, exc):
    logging.error("Database operation failed: %s", type(exc).__name__)
    return JSONResponse(
        status_code=503, content={"detail": "Database temporarily unavailable"}
    )


@app.middleware("http")
async def safety(request: Request, call_next):
    length = request.headers.get("content-length")
    if length and (not length.isdigit() or int(length) > 11 * 1024 * 1024):
        return JSONResponse(status_code=413, content={"detail": "Request too large"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    # The API serves JSON and downloadable files, never a rendered document.
    # Evidence files are sent with Content-Disposition: attachment by files.py,
    # so nothing here is ever displayed inside the API's own origin, and the
    # strictest policy is also the correct one.
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    )
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response
