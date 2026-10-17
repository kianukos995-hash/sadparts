#!/usr/bin/env python3
"""Минимальный веб-интерфейс для Claude Code. Без внешних зависимостей.
Запуск: python3 server.py [порт]  ->  http://127.0.0.1:8765
"""
import json, os, subprocess, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
MODES = {"plan", "default", "acceptEdits", "bypassPermissions"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            with open(os.path.join(HERE, "index.html"), "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path == "/api/cwd":
            self.send_json({"cwd": os.getcwd()})
        else:
            self.send_error(404)

    def send_json(self, obj):
        body = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/run":
            return self.send_error(404)
        n = int(self.headers.get("Content-Length", 0))
        req = json.loads(self.rfile.read(n) or b"{}")
        prompt = (req.get("prompt") or "").strip()
        mode = req.get("mode", "plan")
        cwd = req.get("cwd") or os.getcwd()
        sid = req.get("session_id")
        if not prompt or mode not in MODES or not os.path.isdir(cwd):
            return self.send_error(400, "bad request")

        cmd = ["claude", "-p", prompt, "--output-format", "stream-json",
               "--verbose", "--permission-mode", mode]
        if sid:
            cmd += ["--resume", sid]

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()

        def emit(obj):
            self.wfile.write(b"data: " + json.dumps(obj, ensure_ascii=False).encode() + b"\n\n")
            self.wfile.flush()

        try:
            proc = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE,
                                    stderr=subprocess.PIPE, text=True, bufsize=1)
        except FileNotFoundError:
            emit({"type": "error", "message": "Команда `claude` не найдена. Установите Claude Code и проверьте PATH."})
            return
        try:
            for line in proc.stdout:
                line = line.strip()
                if line:
                    try:
                        emit(json.loads(line))
                    except json.JSONDecodeError:
                        pass
            proc.wait()
            if proc.returncode:
                emit({"type": "error", "message": (proc.stderr.read() or f"Код выхода {proc.returncode}")[-2000:]})
            emit({"type": "done"})
        except (BrokenPipeError, ConnectionResetError):
            proc.kill()  # вкладку закрыли или нажали «Стоп»


if __name__ == "__main__":
    print(f"Claude Code UI: http://127.0.0.1:{PORT}  (папка по умолчанию: {os.getcwd()})")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
