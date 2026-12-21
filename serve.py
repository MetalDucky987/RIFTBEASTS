import os
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


WEB_DIRECTORY = os.path.dirname(os.path.abspath(__file__))
PORT = 8000


class BrowserGameHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIRECTORY, **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), BrowserGameHandler)
    url = f"http://127.0.0.1:{PORT}/"
    print(f"RIFTBEASTS browser edition: {url}")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nBrowser server stopped.")
    finally:
        server.server_close()
