#!/usr/bin/env python3
"""Serves test fixtures with explicit content types so every extraction path of
the extension gets exercised. Routes:
  /xml/<name>    -> application/xml
  /textxml/<name>-> text/xml
  /plain/<name>  -> text/plain  (fallback extraction path)
Usage: python3 serve-fixtures.py [port]
"""
import http.server
import pathlib
import sys

FIXTURE_DIR = pathlib.Path(__file__).parent
PREFIX_TYPES = {
    "xml": "application/xml",
    "textxml": "text/xml",
    "plain": "text/plain",
}


class FixtureHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        parts = self.path.strip("/").split("/", 1)
        if len(parts) != 2 or parts[0] not in PREFIX_TYPES:
            self.send_error(404, "use /xml/<file>, /textxml/<file> or /plain/<file>")
            return
        target = (FIXTURE_DIR / parts[1]).resolve()
        if FIXTURE_DIR.resolve() not in target.parents or not target.is_file():
            self.send_error(404)
            return
        body = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", PREFIX_TYPES[parts[0]] + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        # Screenshot upload path for containerized browsers that cannot write
        # to the host filesystem: POST /upload/<name>.png with the image body.
        parts = self.path.strip("/").split("/", 1)
        if len(parts) != 2 or parts[0] != "upload" or "/" in parts[1] or ".." in parts[1]:
            self.send_error(404)
            return
        out_dir = FIXTURE_DIR.parent / "store" / "screenshots"
        out_dir.mkdir(parents=True, exist_ok=True)
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        (out_dir / parts[1]).write_bytes(body)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")

    def log_message(self, *args):
        pass  # keep test output clean


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
    host = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    print(f"serving fixtures on http://{host}:{port}")
    # Threading avoids wedging on stalled keep-alive connections from
    # containerized browser clients.
    http.server.ThreadingHTTPServer((host, port), FixtureHandler).serve_forever()
