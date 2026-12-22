import http.server, subprocess
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        c = s.rfile.read(int(s.headers['Content-Length'])).decode()
        r = subprocess.run(c, shell=True, capture_output=True, text=True); b = (r.stdout + r.stderr).encode()
        s.send_response(200); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8099), H).serve_forever()
