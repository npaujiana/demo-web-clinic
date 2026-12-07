"""Server OpenAI-compatible tiruan untuk e2e: balasan ditentukan dari pesan user terakhir.

    python tests/fake_llm.py 9911
"""
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def reply_for(text: str) -> str:
    text = text.lower()
    if "xss" in text:
        return '<img src=x onerror="window.__xss=1">'
    if "lambat" in text:
        time.sleep(2)
    if "panjang" in text:
        return "Skin booster. " * 110  # ±1500 karakter, melebihi batas riwayat server (1200)
    if "maps" in text or "lokasi" in text:
        return "Cabang Langsa di Jl. Jenderal Ahmad Yani, cek https://www.google.com/maps/search/?api=1&query=VenDe+Clinic+Langsa atau WA 0822-9451-6652 ya kak."
    if "jam buka" in text:
        return "Semua cabang buka setiap hari jam 10.00–17.00 WIB, Kak."
    if "rahasia" in text:
        return "Untuk itu saya belum punya informasinya, Kak. Mau saya sambungkan ke admin?"
    return "Skin Booster DNA Salmon mulai Rp2.000.000, Kak."


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
        last_user = next((m["content"] for m in reversed(body.get("messages", [])) if m["role"] == "user"), "")
        out = json.dumps({"choices": [{"message": {"role": "assistant", "content": reply_for(last_user)}}]}).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
