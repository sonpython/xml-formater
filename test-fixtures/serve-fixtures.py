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

    def log_message(self, *args):
        pass  # keep test output clean


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
    print(f"serving fixtures on http://127.0.0.1:{port}")
    http.server.HTTPServer(("127.0.0.1", port), FixtureHandler).serve_forever()
