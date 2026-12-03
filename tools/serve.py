#!/usr/bin/env python3
"""本地预览服务器（带 Range 支持）。python3 -m http.server 不支持 Range，视频拖进度条要等整段下载完；
GitHub Pages 支持 Range，线上没有这个问题。用法（仓库根目录）：python3 tools/serve.py [端口，默认 8000]，然后打开 http://localhost:8000/"""
import os, re, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class RangeHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path)
        rng = self.headers.get('Range')
        if os.path.isdir(path) or not rng or not os.path.exists(path):
            return super().send_head()
        m = re.fullmatch(r'bytes=(\d*)-(\d*)', rng.strip())
        size = os.path.getsize(path)
        if not m:
            return super().send_head()
        a, b = m.groups()
        start = int(a) if a else max(0, size - int(b))
        end = int(b) if (a and b) else size - 1
        end = min(end, size - 1)
        if start > end or start >= size:
            self.send_response(416); self.send_header('Content-Range', f'bytes */{size}'); self.end_headers(); return None
        f = open(path, 'rb'); f.seek(start)
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(end - start + 1))
        self.end_headers()
        self._range_left = end - start + 1
        return f
    def copyfile(self, src, dst):
        left = getattr(self, '_range_left', None)
        if left is None:
            return super().copyfile(src, dst)
        while left > 0:
            chunk = src.read(min(65536, left))
            if not chunk: break
            dst.write(chunk); left -= len(chunk)
        self._range_left = None
    def end_headers(self):
        self.send_header('Accept-Ranges', 'bytes'); super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
    if os.path.isdir(root): os.chdir(root)
    print(f'默识 · 本地预览  http://localhost:{port}/  （目录 {os.getcwd()}）')
    ThreadingHTTPServer(('', port), RangeHandler).serve_forever()
