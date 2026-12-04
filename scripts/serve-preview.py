"""Serve the built demonstration UI and proxy same-origin API requests.

Standard-library preview server only; not a production HTTP/TLS deployment.
Run `npm run serve` after starting the API on port 8000.
"""
import os
from http.client import HTTPConnection
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / "dist"
PORT = int(os.getenv("PORT", "8080"))
API_PORT = int(os.getenv("API_PORT", "8000"))


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def proxy(self):
        upstream = HTTPConnection("127.0.0.1", API_PORT, timeout=180)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > 12 * 1024 * 1024:
                self.send_error(413, "Request body exceeds preview limit")
                return
            body = self.rfile.read(length)
            headers = {
                key: value
                for key, value in self.headers.items()
                if key.lower() not in ("host", "connection", "transfer-encoding")
            }
            upstream.request(self.command, self.path, body=body, headers=headers)
            response = upstream.getresponse()
            data = response.read()
            self.send_response(response.status)
            for key, value in response.getheaders():
                if key.lower() not in ("connection", "transfer-encoding", "content-length"):
                    self.send_header(key, value)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
        except (OSError, ValueError):
            self.send_error(502, "API unavailable")
        finally:
            upstream.close()

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self.proxy()
        path = urlsplit(self.path).path
        if not (ROOT / path.lstrip("/")).is_file() and not Path(path).suffix:
            self.path = "/index.html"
        return super().do_GET()

    def do_HEAD(self):
        if self.path.startswith("/api/"):
            return self.proxy()
        return super().do_HEAD()

    do_POST = do_PUT = do_PATCH = do_DELETE = proxy


if __name__ == "__main__":
    if not (ROOT / "index.html").is_file():
        raise SystemExit("Build the frontend first: npm run build")
    print(f"College Connect built preview: port {PORT}; API upstream: port {API_PORT}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), PreviewHandler).serve_forever()
