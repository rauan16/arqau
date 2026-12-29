"""Install, start and open the ARQAU demo on this computer with one command.

    python start.py            Windows, macOS, Linux. Needs Python 3.12+ and Node.js 20.9+

The first start downloads the packages and builds the website, which takes a few minutes.
No account, password, AI key or database is needed. Everything stays inside this folder:
the Python packages in backend/.venv, the sample data in backend/demo.db.
Options such as --reset or --skip-build go to backend/scripts/demo.py.
"""

import hashlib
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
VENV = BACKEND / ".venv"
PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def run(title: str, command: list[str], cwd: Path) -> None:
    print(f"{title}...", flush=True)
    if subprocess.run(command, cwd=cwd).returncode:
        sys.exit(f"{title} failed. The reason is in the lines above.")


def main() -> None:
    if sys.version_info < (3, 12):
        sys.exit(f"ARQAU needs Python 3.12 or newer, this is {sys.version.split()[0]}. Get it at https://www.python.org/downloads/")
    node, npm = shutil.which("node"), shutil.which("npm")
    found = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip() if node else ""
    numbers = tuple(int(part) for part in re.findall(r"\d+", found)[:2])
    if not npm or numbers < (20, 9):
        sys.exit(f"ARQAU needs Node.js 20.9 or newer, found: {found or 'none'}. Get it at https://nodejs.org/")

    # Packages are installed again only when their list has changed.
    wanted = hashlib.sha256((BACKEND / "requirements.txt").read_bytes()).hexdigest()
    stamp = VENV / "arqau-installed.txt"
    if not PYTHON.exists():
        run("Creating a private Python environment", [sys.executable, "-m", "venv", str(VENV)], BACKEND)
    if not stamp.exists() or stamp.read_text(encoding="utf-8") != wanted:
        run("Installing the server packages", [str(PYTHON), "-m", "pip", "install", "-q", "--disable-pip-version-check", "-r", "requirements.txt"], BACKEND)
        stamp.write_text(wanted, encoding="utf-8")
    if not (ROOT / "node_modules/next/dist/bin/next").exists():
        run("Installing the website packages", [npm, "ci", "--no-audit", "--no-fund"], ROOT)

    try:
        sys.exit(subprocess.run([str(PYTHON), "-m", "scripts.demo", "--open", *sys.argv[1:]], cwd=BACKEND).returncode)
    except KeyboardInterrupt:
        pass  # the servers have received the same Ctrl+C


if __name__ == "__main__":
    main()
