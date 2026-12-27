"""Optional local service; use a separately configured HTTPS reverse proxy for remote access."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playlist_share import handle_playlist_share

class Handler(BaseHTTPRequestHandler):
    def dispatch(self):
        if not handle_playlist_share(self):
            self.send_error(404)
    do_GET = dispatch
    do_POST = dispatch

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8080), Handler).serve_forever()
