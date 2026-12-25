#!/usr/bin/env python3
"""Serve the Forma Wi-Fi Lab locally. Read only the associated Wi-Fi RSSI."""
import argparse
import hmac
import ipaddress
import json
import re
import secrets
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

PAGE = Path(__file__).with_name("wifi.html")


def command(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL, timeout=3)


def read_signal(iface):
    try:
        output = command("iw", "dev", iface, "link")
        match = re.search(r"^\s*signal:\s*(-?\d+(?:\.\d+)?)\s*dBm", output, re.M)
        if not match:
            return None
        value = float(match.group(1))
        return value if -130 <= value <= 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


def local_addresses(iface):
    try:
        output = command("ip", "-4", "-o", "addr", "show", "dev", iface)
        addresses = []
        for value in re.findall(r"\binet\s+([\d.]+)/", output):
            addr = ipaddress.ip_address(value)
            if addr.is_private and not addr.is_loopback and not addr.is_link_local:
                addresses.append(value)
        return addresses
    except (OSError, ValueError, subprocess.SubprocessError):
        return []


def make_handler(iface, token):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def send_data(self, status, content_type, data):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def send_json(self, status, data):
            self.send_data(status, "application/json; charset=utf-8", json.dumps(data).encode())

        def do_GET(self):
            path = urlsplit(self.path).path
            if path in ("/", "/wifi.html"):
                self.send_data(200, "text/html; charset=utf-8", PAGE.read_bytes())
                return
            if path == "/api/signal":
                if not hmac.compare_digest(self.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()):
                    self.send_json(401, {"error": "unauthorized"})
                    return
                dbm = read_signal(iface)
                self.send_json(200 if dbm is not None else 503, {"dbm": dbm})
                return
            self.send_json(404, {"error": "not found"})

    return Handler


def main():
    parser = argparse.ArgumentParser(description="Monitor local da intensidade Wi-Fi (RSSI).")
    parser.add_argument("--interface", default="wlan0", help="Interface Wi-Fi conectada (padrão: wlan0)")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--lan", action="store_true", help="Permitir conexões na própria rede privada")
    args = parser.parse_args()
    if not PAGE.is_file():
        parser.error("wifi.html não foi encontrado ao lado deste script.")
    if not re.fullmatch(r"[a-zA-Z0-9_.-]+", args.interface):
        parser.error("Nome de interface inválido.")
    token = secrets.token_urlsafe(24)
    addresses = local_addresses(args.interface) if args.lan else ["127.0.0.1"]
    if not addresses:
        parser.error("Nenhum endereço IPv4 privado na interface. Conecte o notebook ao seu Wi-Fi.")
    # Bind only the selected private Wi-Fi address, not every network interface.
    bind = addresses[0]
    if read_signal(args.interface) is None:
        print("Aviso: nenhuma leitura RSSI. Confira se a interface está conectada.")
    server = ThreadingHTTPServer((bind, args.port), make_handler(args.interface, token))
    print("Forma — Wi-Fi Lab")
    print("Abra este endereço completo no navegador:")
    print(f"http://{bind}:{server.server_port}/wifi.html#key={token}")
    print("Use apenas uma rede privada de confiança. Não compartilhe a chave. Ctrl+C para encerrar.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
