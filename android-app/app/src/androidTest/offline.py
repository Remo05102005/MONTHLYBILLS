"""Opens the app without internet, with the sw.js of the web app and a small page, and looks whether a new version still arrives.
Usage: offline.py <folder for the pictures>. run.sh has installed the app with this computer as its server."""
import http.server
import json
import pathlib
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET

APP = "com.remo.aadhayavyaya.widget"
pictures = sys.argv[1]
worker = (pathlib.Path(__file__).resolve().parents[4] / "public/sw.js").read_bytes()
live = "one"


class Server(http.server.BaseHTTPRequestHandler):
    """Nothing may be kept but by sw.js, so that the web view's own memory cannot stand in for it."""

    def do_GET(self):
        script = f"/static/js/main.{live}.js"
        status = 200
        if self.path == "/sw.js":
            kind, body = "text/javascript", worker
        elif self.path == "/asset-manifest.json":
            kind, body = "application/json", json.dumps({"files": {"main.js": script}}).encode()
        elif self.path == script:
            kind, body = "text/javascript", (
                f"document.getElementById('root').textContent = 'Version {live}';"
                "navigator.serviceWorker.register('/sw.js');"
            ).encode()
        elif self.path == "/":
            kind, body = "text/html", f'<!doctype html><title>page</title><div id="root">Empty</div><script src="{script}"></script>'.encode()
        else:
            kind, body, status = "application/json", b"null", 200 if "widget-api" in self.path else 404
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def adb(*command):
    return subprocess.run(["adb", *command], capture_output=True, text=True, timeout=60).stdout


def internet(on):
    word = "enable" if on else "disable"
    adb("shell", f"svc wifi {word}; svc data {word}")
    adb("reverse", *(["tcp:8099", "tcp:8099"] if on else ["--remove", "tcp:8099"]))
    time.sleep(8)


def texts():
    adb("shell", "uiautomator dump /sdcard/window.xml")
    try:
        nodes = ET.fromstring(adb("exec-out", "cat /sdcard/window.xml")).iter("node")
    except ET.ParseError:
        return ""
    return " | ".join(n.get("text") or n.get("content-desc") or "" for n in nodes)


def opens(name, expected):
    """A fresh start, as after the phone has ended the app."""
    adb("shell", f"am force-stop {APP}")
    adb("shell", f"am start -W -n {APP}/.AppActivity")
    end = time.time() + 40
    seen = ""
    while time.time() < end:
        seen = texts()
        if expected in seen or "too old" in seen:
            break
        time.sleep(1)
    with open(f"{pictures}/{name}.png", "wb") as file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=file, timeout=60)
    if "too old" in seen:
        print("The web view of this emulator is too old for the app, so there is nothing to test.")
        sys.exit(0)
    if expected not in seen:
        sys.exit(f"{name}: expected {expected!r}, on the screen: {seen!r}")
    time.sleep(8)  # sw.js saves the page


threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8099), Server).serve_forever, daemon=True).start()
try:
    internet(True)
    opens("offline-1-first-start", "Version one")
    internet(False)
    opens("offline-2-no-internet", "Version one")
    live = "two"
    internet(True)
    opens("offline-3-new-version", "Version two")
    internet(False)
    opens("offline-4-new-version-no-internet", "Version two")
finally:
    internet(True)
print("The app opens without internet, and a new version still arrives.")
