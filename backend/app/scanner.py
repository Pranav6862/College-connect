"""
Malware scanning for uploaded evidence files.

Talks to a ClamAV daemon (clamd) over its TCP socket. The scanner is
optional: when CLAMAV_HOST is not set nothing is scanned and every upload
behaves exactly as it did before, so local development needs no daemon and
no extra package.

Configuration:

    CLAMAV_HOST   clamd host, e.g. 127.0.0.1   (unset = scanning disabled)
    CLAMAV_PORT   clamd port, default 3310
    CLAMAV_TIMEOUT seconds to wait, default 10

A scan returns one of the statuses stored on files.scan_status:

    skipped   ClamAV is not configured
    clean     scanned, no threat found
    infected  scanned, threat found
    error     configured but the daemon could not answer
"""
import os
import socket

CLEAN = "clean"
INFECTED = "infected"
SKIPPED = "skipped"
ERROR = "error"

# ClamAV's own "stream" pseudo-name for data sent with INSTREAM.
_STREAM = "stream"


def configured():
    """True when a ClamAV host has been supplied."""
    return bool(os.getenv("CLAMAV_HOST"))


def scan(data: bytes):
    """Scan bytes and return (status, detail).

    Never raises: a missing or broken scanner reports `error` instead, so an
    outage cannot take an upload or the whole application down.
    """
    if not configured():
        return SKIPPED, "ClamAV not configured"

    host = os.environ["CLAMAV_HOST"]
    port = int(os.getenv("CLAMAV_PORT", "3310"))
    timeout = float(os.getenv("CLAMAV_TIMEOUT", "10"))

    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            # 'z' = null-terminated command. INSTREAM uploads the bytes to the
            # daemon in 4-byte length-prefixed chunks, finished by a zero chunk.
            sock.sendall(b"zINSTREAM\0")
            sock.sendall(len(data).to_bytes(4, "big") + data)
            sock.sendall((0).to_bytes(4, "big"))
            response = _read_response(sock)
    except OSError as exc:
        return ERROR, f"ClamAV unreachable: {exc}"

    return _interpret(response)


def _read_response(sock):
    """Read until clamd answers with a 1: status line."""
    buffer = b""
    while b"\n" not in buffer:
        chunk = sock.recv(4096)
        if not chunk:
            break
        buffer += chunk
    return buffer.decode("utf-8", "replace").strip()


def _interpret(response):
    if not response:
        return ERROR, "ClamAV returned no response"
    # "1:OK" success, "1:stream: <sig> FOUND" infected, "1:... ERROR" failure.
    if response.startswith("1:OK"):
        return CLEAN, ""
    if response.endswith("FOUND"):
        signature = response.split(":", 2)[-1].replace(" FOUND", "").strip()
        return INFECTED, signature or _STREAM
    return ERROR, response
