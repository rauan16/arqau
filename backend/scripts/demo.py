"""Start ARQAU on this computer for a live demonstration.

    python -m scripts.demo --reset     fresh sample company, then start
    python -m scripts.demo             start again with the existing data

Always uses its own database file, backend/demo.db, whatever backend/.env says.
From .env it takes only the AI settings. Both servers listen on this computer only.
Emails are never sent: they are captured and shown at /dev/emails.
"""

import argparse
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import time
import webbrowser
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import httpx
from dotenv import dotenv_values

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
DATABASE = BACKEND / "demo.db"
LOGIN = BACKEND / ".demo-login"
API = "http://127.0.0.1:8000"
WEB = "http://localhost:3000"
OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1017"  # as in render.yaml
EMAILS = f"{API}/dev/emails"
AI_SETTINGS = ("OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_BASE_URL", "OPENAI_MAX_TOKENS")


def require_packages() -> None:
    """A wrong AI client version fails on every call and looks like an outage."""
    pinned = dict(re.findall(r"^([\w-]+)==([\w.]+)", (BACKEND / "requirements.txt").read_text(encoding="utf-8"), re.M))
    for name in ("openai", "httpx", "fastapi", "sqlalchemy"):
        wanted = pinned.get(name) or pinned.get("SQLAlchemy", "")
        try:
            installed = version(name)
        except PackageNotFoundError:
            installed = "none"
        if installed != wanted:
            sys.exit(
                f"This Python has {name} {installed}, but the project needs {wanted}.\n"
                "In the backend folder run:\n"
                "  python -m venv .venv\n"
                "  .venv\\Scripts\\python -m pip install -r requirements.txt\n"
                "and start again with .venv\\Scripts\\python instead of python."
            )


def backend_env(password: str, secret_key: str) -> dict[str, str]:
    saved = dotenv_values(BACKEND / ".env")
    ai = {name: (os.getenv(name) or saved.get(name) or "").strip() for name in AI_SETTINGS}
    if ai["OPENAI_API_KEY"].startswith("sk-or-") and not ai["OPENAI_MODEL"]:
        ai["OPENAI_MODEL"] = OPENROUTER_MODEL
    ai["OPENAI_MODEL"] = ai["OPENAI_MODEL"] or "gpt-4o-mini"
    ai["OPENAI_MAX_TOKENS"] = ai["OPENAI_MAX_TOKENS"] or "900"
    return {
        **os.environ,
        **ai,
        "APP_ENV": "development",
        "SECRET_KEY": secret_key,
        "DATABASE_URL": f"sqlite+aiosqlite:///{DATABASE.as_posix()}",
        "CORS_ORIGINS": WEB,
        "AI_CALLS_PER_HOUR": "200",
        # Whatever the computer has configured, a demonstration sends nothing.
        "EMAIL_PROVIDER": "log",
        "RESEND_API_KEY": "",
        "EMAIL_PREVIEW": "true",
        "DEMO_ENABLED": "true",
        "APP_PUBLIC_URL": WEB,
        "TRUSTED_PROXY_COUNT": "0",
        "DEMO_PASSWORD": password,
        "PYTHONIOENCODING": "utf-8",
    }


def frontend_env() -> dict[str, str]:
    """The website never receives the AI key or any other backend secret."""
    hidden = {*AI_SETTINGS, "SECRET_KEY", "DATABASE_URL", "RESEND_API_KEY"}
    kept = {name: value for name, value in os.environ.items() if name not in hidden}
    return {**kept, "NEXT_PUBLIC_APP_URL": WEB, "NEXT_PUBLIC_API_URL": API, "API_URL": API}


def run(title: str, command: list[str], cwd: Path, env: dict[str, str]) -> None:
    print(f"{title}...", flush=True)
    done = subprocess.run(command, cwd=cwd, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if done.returncode:
        sys.exit(f"{title} failed:\n{(done.stdout + done.stderr)[-3000:]}")


def wait_for(url: str, process: subprocess.Popen, log: Path) -> None:
    for _ in range(120):
        if process.poll() is not None:
            break
        try:
            if httpx.get(url, timeout=2).status_code < 500:
                return
        except httpx.HTTPError:
            pass
        time.sleep(0.5)
    sys.exit(f"{url} did not start. See {log}")


def credit_warning(env: dict[str, str]) -> str:
    """Why OpenRouter may refuse questions (HTTP 402), or "". Never shows the key."""
    if not env["OPENAI_API_KEY"].startswith("sk-or-"):
        return ""
    try:
        reply = httpx.get("https://openrouter.ai/api/v1/credits", timeout=10,
                          headers={"Authorization": f"Bearer {env['OPENAI_API_KEY']}"})
        if reply.status_code == 401:
            return "OpenRouter does not accept the key in backend/.env. Answers will be calculated, without AI."
        data = reply.json()["data"]
        left = float(data["total_credits"]) - float(data["total_usage"])
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        return ""  # Only a hint; the demonstration works without it.
    if left < 0.10:
        return f"OpenRouter credit is ${left:.2f}. Some answers will be calculated, without AI, until credit is added."
    return ""


def main() -> None:
    parser = argparse.ArgumentParser(description="Start the local ARQAU demonstration.")
    parser.add_argument("--reset", action="store_true", help="delete the sample data and create it again")
    parser.add_argument("--skip-build", action="store_true", help="use the website built by the previous start")
    parser.add_argument("--open", action="store_true", help="open the demo page, which needs no password, in the browser")
    options = parser.parse_args()
    require_packages()

    for port in (8000, 3000):
        for host in ("127.0.0.1", "::1"):
            with socket.socket(socket.AF_INET6 if ":" in host else socket.AF_INET) as probe:
                probe.settimeout(0.5)
                if probe.connect_ex((host, port)) == 0:
                    sys.exit(f"Port {port} is in use. Close the program that uses it and start again.")
    node = shutil.which("node")
    next_cli = ROOT / "node_modules/next/dist/bin/next"
    if not node or not next_cli.exists():
        sys.exit("Node.js or the website packages are missing. Run `npm ci` in the project folder first.")

    fresh = options.reset or not DATABASE.exists() or not LOGIN.exists()
    # The key is kept too: captured invitations could not show their links with another one.
    saved = [] if fresh else LOGIN.read_text(encoding="utf-8").split()
    password = saved[0] if saved else secrets.token_urlsafe(9)
    secret_key = saved[1] if len(saved) > 1 else secrets.token_urlsafe(48)
    env = backend_env(password, secret_key)
    if fresh:
        for suffix in ("", "-wal", "-shm", "-journal"):
            Path(f"{DATABASE}{suffix}").unlink(missing_ok=True)
    run("Preparing the sample database", [sys.executable, "-m", "alembic", "upgrade", "head"], BACKEND, env)
    if fresh:
        run("Creating the sample company", [sys.executable, "-m", "scripts.seed_demo"], BACKEND, env)
    LOGIN.write_text(f"{password}\n{secret_key}\n", encoding="utf-8")
    if not options.skip_build:
        generated = ROOT / "next-env.d.ts"  # tracked, but rewritten by every build
        before = generated.read_bytes() if generated.exists() else None
        try:
            run("Building the website", [node, str(next_cli), "build"], ROOT, frontend_env())
        finally:
            if before is not None:
                generated.write_bytes(before)

    processes: list[subprocess.Popen] = []
    logs = [BACKEND / "demo-api.log", BACKEND / "demo-web.log"]
    try:
        commands = (
            ([sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], BACKEND, env),
            ([node, str(next_cli), "start", "-H", "127.0.0.1", "-p", "3000"], ROOT, frontend_env()),
        )
        for (command, cwd, process_env), log in zip(commands, logs):
            with log.open("w", encoding="utf-8") as output:
                processes.append(subprocess.Popen(command, cwd=cwd, env=process_env, stdout=output, stderr=output))
        wait_for(f"{API}/health", processes[0], logs[0])
        wait_for("http://127.0.0.1:3000/login", processes[1], logs[1])

        login = httpx.post(f"{API}/auth/login", json={"email": "demo.employee@example.com", "password": password}, timeout=20)
        login.raise_for_status()
        wages = httpx.get(f"{API}/ewa/calculation", timeout=20,
                          headers={"Authorization": f"Bearer {login.json()['access_token']}"}).json()
        available = wages["max_requestable_amount_minor"] // 100
        ai = f"on, model {env['OPENAI_MODEL']}" if env["OPENAI_API_KEY"] else "OFF: no OPENAI_API_KEY in backend/.env. Answers are calculated, not written by AI"
        print(
            f"\nARQAU is ready. Open {WEB}/demo and choose a role: no password is needed.\n\n"
            f"Accounts for {WEB}/login\n"
            f"  Employer      demo.employer@example.com\n"
            f"  Employee      demo.employee@example.com\n"
            f"  Manager       demo.colleague@example.com\n"
            f"  To be invited demo.newcomer@example.com\n"
            f"  Password      {password}  (the same for all)\n"
            f"  Emails        {EMAILS}  (captured here, never sent)\n"
            f"  AI            {ai}\n"
            f"  Early wages   {available:,.0f} KZT can be requested today", flush=True)
        if warning := credit_warning(env):
            print(f"  WARNING: {warning}", flush=True)
        if available < 20_000:
            print("  WARNING: too little is earned so far this month to show the 20,000 KZT request.", flush=True)
        print("Press Ctrl+C to stop.", flush=True)
        if options.open:
            webbrowser.open(f"{WEB}/demo")
        while all(process.poll() is None for process in processes):
            time.sleep(1)
        print(f"A server stopped unexpectedly. See {logs[0]} and {logs[1]}")
    except KeyboardInterrupt:
        print("Stopping.")
    finally:
        for process in processes:
            process.terminate()


if __name__ == "__main__":
    main()
