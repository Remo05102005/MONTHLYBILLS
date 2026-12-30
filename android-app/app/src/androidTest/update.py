"""Updates the app on the emulator from inside the app, as a person does, and looks whether everything is still there.
Usage: update.py <the newer app> <folder for the pictures>. run.sh has installed the older one."""
import http.server
import re
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET

APP = "com.remo.aadhayavyaya.widget"
apk = open(sys.argv[1], "rb").read()
pictures = sys.argv[2]


class Server(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        kind, body = {
            "/download/version.json": ("application/json", b'{"versionCode":9999,"versionName":"9.9"}'),
            "/download/aadhayavyaya-widget.apk": ("application/vnd.android.package-archive", apk),
            "/": ("text/html", b"<!doctype html><title>page</title><h1>Page</h1>"),
        }.get(self.path, ("application/json", b"null"))
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def adb(*command):
    return subprocess.run(["adb", *command], capture_output=True, text=True, timeout=60).stdout


def picture(name):
    with open(f"{pictures}/{name}.png", "wb") as file:
        subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=file, timeout=60)


def tap(*names, seconds=40, needed=True):
    """Taps the first button that says one of the names."""
    end = time.time() + seconds
    seen = []
    while time.time() < end:
        adb("shell", "uiautomator dump /sdcard/window.xml")
        text = adb("exec-out", "cat /sdcard/window.xml")
        try:
            nodes = list(ET.fromstring(text).iter("node"))
        except ET.ParseError:
            nodes = []
        seen = [n.get("text") for n in nodes if n.get("text")]
        for node in nodes:
            if (node.get("text") or "").lower() in names and node.get("enabled") == "true":
                left, top, right, bottom = map(int, re.findall(r"\d+", node.get("bounds")))
                adb("shell", f"input tap {(left + right) // 2} {(top + bottom) // 2}")
                return True
        time.sleep(1)
    if needed:
        picture("failed-update")
        sys.exit(f"No button {names}. On the screen: {seen}")
    return False


def version():
    return int(re.search(r"versionCode=(\d+)", adb("shell", f"dumpsys package {APP}")).group(1))


def kept():
    """The key of the widget and a file beside the queue: what an update must never touch."""
    return adb("shell", f"run-as {APP} cat shared_prefs/widget.xml files/kept | grep -E 'name=.key|here'")


threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8099), Server).serve_forever, daemon=True).start()
sdk = int(adb("shell", "getprop ro.build.version.sdk"))
adb("reverse", "tcp:8099", "tcp:8099")
adb("shell", f"appops set {APP} REQUEST_INSTALL_PACKAGES default")
adb("shell", f"am force-stop {APP}")
adb("shell", f"am start -W -n {APP}/.AppActivity")
adb("shell", f"run-as {APP} sh -c 'echo here > files/kept'")
time.sleep(3)
before = kept()
assert version() < 9999 and before.count("\n") == 2, before

adb("shell", f"am start -W -n {APP}/.AppActivity -a android.intent.action.VIEW -d aadhayavyaya://update")
tap("allow")
time.sleep(3)
picture("update-4-settings")
adb("shell", f"appops set {APP} REQUEST_INSTALL_PACKAGES allow")
adb("shell", "input keyevent BACK")  # back in the app, it goes on by itself
if sdk < 31:
    tap("install", "update")

end = time.time() + 90
while version() != 9999:
    if time.time() > end:
        picture("failed-update")
        sys.exit("The new version is not installed.")
    if sdk >= 31 and tap("install", "update", seconds=1, needed=False):
        print("Android asked once more.")
    time.sleep(1)
time.sleep(4)
picture("update-5-done")
after = kept()
if after != before:
    sys.exit(f"Not everything was kept: {before!r}, now {after!r}")
adb("shell", f"am start -W -n {APP}/.AppActivity")
time.sleep(4)
picture("update-6-new-version")
if not adb("shell", f"pidof {APP}").strip():
    sys.exit("The new version does not run.")
print("Updated from inside the app; everything was kept.")
