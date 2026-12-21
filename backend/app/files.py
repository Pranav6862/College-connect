"""
Evidence file storage.

Validates and stores uploaded bytes outside the web root, then serves them back
only to a viewer allowed to see the parent record. File keys are opaque and
unpredictable. Downloads are streamed with a safe content type.

Uploads are scanned for malware before the bytes are written to disk, and a
file marked infected can never be downloaded. See scanner.py: without
CLAMAV_HOST the scan is skipped and behaviour is unchanged.
"""
import os
import secrets
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from . import scanner
from .auth import user
from .db import connection
from .profiles import owns_post

router = APIRouter(prefix="/api", tags=["Evidence files"])
ROOT = Path(os.getenv("EVIDENCE_STORAGE", str(Path(__file__).resolve().parents[2] / "evidence-files"))).resolve()
LIMIT = 10 * 1024 * 1024


def valid_content(content, mime):
    if mime == "application/pdf":
        return content.startswith(b"%PDF-")
    if mime == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if mime == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if mime == "image/webp":
        return content.startswith(b"RIFF") and content[8:12] == b"WEBP"
    if mime == "video/mp4":
        return content[4:8] == b"ftyp"
    if mime == "text/plain":
        try:
            content.decode("utf-8")
            return b"\x00" not in content
        except UnicodeDecodeError:
            return False
    return False


@router.post("/posts/{pid}/files", status_code=201)
async def upload(pid: int, file: UploadFile = File(...), current=Depends(user)):
    with connection() as db:
        owns_post(db, pid, current)
    data = await file.read(LIMIT + 1)
    await file.close()
    if not data or len(data) > LIMIT:
        raise HTTPException(413, "File must be between 1 byte and 10 MB")
    mime = file.content_type or ""
    if not valid_content(data, mime):
        raise HTTPException(415, "Unsupported file type or invalid content")
    # Scan before anything is written to disk, so infected bytes are never
    # stored in the first place. Returns 'skipped' when ClamAV is not set up.
    scan_status, scan_detail = scanner.scan(data)
    if scan_status == scanner.INFECTED:
        raise HTTPException(400, "File rejected: malware detected")
    ROOT.mkdir(parents=True, exist_ok=True)
    key = secrets.token_hex(24)
    destination = ROOT / key
    destination.write_bytes(data)
    destination.chmod(0o600)
    try:
        with connection() as db:
            owns_post(db, pid, current, lock=True)
            return db.execute(
                "INSERT INTO files(owner_id,post_id,storage_key,original_name,mime,size,scan_status,scan_detail) VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id,post_id,original_name,mime,size",
                (
                    current["id"],
                    pid,
                    key,
                    Path(file.filename or "evidence").name[:180],
                    mime,
                    len(data),
                    scan_status,
                    scan_detail or None,
                ),
            ).fetchone()
    except Exception:
        destination.unlink(missing_ok=True)
        raise


@router.get("/files/{fid}")
def download(fid: int, current=Depends(user)):
    with connection() as db:
        file = db.execute(
            "SELECT f.* FROM files f JOIN posts p ON p.id=f.post_id JOIN users u ON u.id=p.author_id WHERE NOT p.moderation_hidden AND f.id=%s AND u.college_id=%s AND (p.visibility='campus' OR p.author_id=%s)",
            (fid, current["college_id"], current["id"]),
        ).fetchone()
    if not file:
        raise HTTPException(404, "File not found")
    # Defence in depth: an infected file is refused even if its bytes are
    # still on disk. 'skipped' and 'error' downloads stay allowed so a
    # scanner outage never locks users out of their own evidence.
    if file["scan_status"] == scanner.INFECTED:
        raise HTTPException(403, "This file is blocked and cannot be downloaded")
    if not (ROOT / file["storage_key"]).is_file():
        raise HTTPException(410, "Evidence file is no longer available")
    return FileResponse(
        ROOT / file["storage_key"],
        filename=file["original_name"],
        media_type="application/octet-stream",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.delete("/files/{fid}")
def remove(fid: int, current=Depends(user)):
    with connection() as db:
        file = db.execute(
            "DELETE FROM files WHERE id=%s AND owner_id=%s RETURNING *",
            (fid, current["id"]),
        ).fetchone()
        if not file:
            raise HTTPException(404, "File not found")
    (ROOT / file["storage_key"]).unlink(missing_ok=True)
    return {"ok": True}
