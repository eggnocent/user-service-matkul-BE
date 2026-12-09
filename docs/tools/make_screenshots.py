#!/usr/bin/env python3
"""Merender screenshot laporan (terminal & editor) secara headless.

Menjalankan user-service dan product-service dari hasil build, mengeksekusi
skenario cURL, lalu menulis PNG ke docs/screenshots/.

Pemakaian:
    source ~/.nvm/nvm.sh && nvm use 22
    python3 docs/tools/make_screenshots.py
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pygments import lex
from pygments.lexers import (
    BashLexer,
    JsonLexer,
    TextLexer,
    TypeScriptLexer,
)
from pygments.styles import get_style_by_name
from pygments.util import ClassNotFound

BASE = Path(__file__).resolve().parents[2]
OUT = BASE / "docs" / "screenshots"
FONT_REGULAR = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
FONT_SIZE = 17
LINE_HEIGHT = 26
PAD = 22
TITLE_HEIGHT = 38

STYLE = get_style_by_name("monokai")
EDITOR_BG = "#1f1f1f"
TERM_BG = "#11111b"
WINDOW_BG = "#1e1e2e"
TITLE_BG = "#181825"
GUTTER_BG = "#181818"
TEXT = "#cdd6f4"
MUTED = "#7f849c"

font = ImageFont.truetype(FONT_REGULAR, FONT_SIZE)
font_bold = ImageFont.truetype(FONT_BOLD, FONT_SIZE)
font_title = ImageFont.truetype(FONT_REGULAR, 14)

ANSI = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")


def strip_ansi(text: str) -> str:
    return ANSI.sub("", text)


def text_width(value: str, use_bold: bool = False) -> int:
    return int(
        (font_bold if use_bold else font).getlength(value)
    )


def window_size(lines: list[str], minimum_width: int = 760, maximum: int = 1600):
    longest = max((text_width(line) for line in lines), default=0)
    width = max(minimum_width, longest + PAD * 2)
    width = min(width, maximum)
    height = TITLE_HEIGHT + PAD + max(len(lines), 1) * LINE_HEIGHT + PAD
    return width, height


def draw_chrome(draw: ImageDraw.ImageDraw, width: int, title: str) -> None:
    draw.rounded_rectangle(
        (0, 0, width - 1, TITLE_HEIGHT + PAD + 400),
        radius=12,
        fill=WINDOW_BG,
    )
    draw.rounded_rectangle((0, 0, width - 1, TITLE_HEIGHT), radius=12, fill=TITLE_BG)
    draw.rectangle((0, TITLE_HEIGHT - 12, width - 1, TITLE_HEIGHT), fill=TITLE_BG)
    for index, color in enumerate(("#f38ba8", "#f9e2af", "#a6e3a1")):
        cx = 20 + index * 20
        draw.ellipse((cx - 6, 14, cx + 6, 26), fill=color)
    draw.text((96, 11), title, font=font_title, fill=MUTED)


def token_color(token) -> str:
    entry = STYLE.style_for_token(token)
    return f"#{entry['color']}" if entry.get("color") else TEXT


def render_terminal(lines: list[str], title: str, path: Path) -> None:
    width, height = window_size(lines)
    image = Image.new("RGB", (width, height), TERM_BG)
    draw = ImageDraw.Draw(image)
    draw_chrome(draw, width, title)
    draw.rounded_rectangle(
        (0, TITLE_HEIGHT, width - 1, height - 1), radius=12, fill=TERM_BG
    )
    draw.rectangle((0, TITLE_HEIGHT, width - 1, TITLE_HEIGHT + 12), fill=TERM_BG)

    y = TITLE_HEIGHT + PAD // 2 + 6
    for line in lines:
        color = TEXT
        use_bold = False
        if line.startswith("$ "):
            color = "#89b4fa"
            use_bold = True
        elif line.startswith("HTTP "):
            status = line[5:8]
            color = (
                "#a6e3a1"
                if status.startswith("2")
                else "#f9e2af"
                if status.startswith("4")
                else "#f38ba8"
            )
            use_bold = True
        draw.text(
            (PAD, y),
            line,
            font=font_bold if use_bold else font,
            fill=color,
        )
        y += LINE_HEIGHT

    image.save(path)


def render_editor(path: Path, title: str, output: Path) -> None:
    source = path.read_text()
    raw_lines = source.rstrip("\n").split("\n")
    try:
        lexer = {
            ".ts": TypeScriptLexer,
            ".json": JsonLexer,
            ".sh": BashLexer,
        }.get(path.suffix, TextLexer)()
    except ClassNotFound:
        lexer = TextLexer()

    gutter_width = 10 + len(str(len(raw_lines))) * 10
    code_lines = [line.replace("\t", "  ") for line in raw_lines]
    longest = max((text_width(line) for line in code_lines), default=0)
    width = max(760, gutter_width + longest + PAD * 2)
    height = TITLE_HEIGHT + PAD + len(code_lines) * LINE_HEIGHT + PAD

    image = Image.new("RGB", (width, height), EDITOR_BG)
    draw = ImageDraw.Draw(image)
    draw_chrome(draw, width, title)
    draw.rectangle((0, TITLE_HEIGHT, gutter_width + PAD, height), fill=GUTTER_BG)

    y = TITLE_HEIGHT + PAD // 2 + 6
    for number, line in enumerate(code_lines, start=1):
        draw.text(
            (PAD, y), str(number).rjust(len(str(len(code_lines)))), font=font, fill=MUTED
        )
        x = gutter_width + PAD
        for token, value in lex(line, lexer):
            value = value.replace("\n", "")
            if not value:
                continue
            draw.text((x, y), value, font=font, fill=token_color(token))
            x += text_width(value)
        y += LINE_HEIGHT

    image.save(output)


def run(command: list[str], cwd: Path, env: dict[str, str]) -> str:
    result = subprocess.run(
        command,
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    return strip_ansi(result.stdout + result.stderr)


def wait_until_up(url: str, timeout: float = 20.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1):
                return
        except (urllib.error.URLError, ConnectionError):
            time.sleep(0.2)
    raise RuntimeError(f"Service tidak merespons: {url}")


def curl(
    method: str,
    url: str,
    body: dict | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, str]:
    with tempfile.NamedTemporaryFile(delete=False) as handle:
        body_path = handle.name

    command = ["curl", "-sS", "-o", body_path, "-w", "%{http_code}", "-X", method]
    for key, value in (headers or {}).items():
        command += ["-H", f"{key}: {value}"]
    if body is not None:
        command += ["-H", "Content-Type: application/json", "-d", json.dumps(body)]
    command.append(url)

    status = int(subprocess.run(command, capture_output=True, text=True).stdout or 0)
    raw = Path(body_path).read_text()
    os.unlink(body_path)

    try:
        pretty = json.dumps(json.loads(raw), indent=2, ensure_ascii=False)
    except json.JSONDecodeError:
        pretty = raw
    return status, pretty


def curl_screenshot(
    code: str,
    label: str,
    method: str,
    path: str,
    body: dict | None = None,
    headers: dict[str, str] | None = None,
) -> None:
    base = "http://localhost:3001" if path.startswith(("/users", "/auth")) else "http://localhost:3002"
    status, pretty = curl(method, base + path, body, headers)

    lines = [f"$ curl -X {method} {base}{path}"]
    if headers:
        for key, value in headers.items():
            lines.append(f"    -H '{key}: {value}'")
    lines.append("")
    lines.extend(pretty.split("\n"))
    lines.append("")
    lines.append(f"HTTP {status}")

    render_terminal(lines, f"Terminal — {label}", OUT / f"{code}.png")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    node_bin = str(Path(sys.executable).parent)
    env = {**os.environ, "PATH": f"{node_bin}:{os.environ['PATH']}"}

    # Pastikan dist/ mutakhir sebelum service dijalankan.
    for service in ("user-service", "product-service"):
        run(["npm", "run", "build"], BASE / service, env)

    # ---------- screenshot kode & struktur ----------
    for service in ("user-service", "product-service"):
        tree = run(
            [
                "tree",
                "-a",
                "-L",
                "3",
                "-I",
                "node_modules|dist|*.tsbuildinfo|package-lock.json|.git",
                service,
            ],
            BASE,
            env,
        )
        render_terminal(
            tree.rstrip("\n").split("\n"),
            f"Terminal — struktur direktori {service}",
            OUT / f"3.1-struktur-{service}.png",
        )

    render_editor(
        BASE / "user-service/src/users/dto/create-user.dto.ts",
        "user-service — create-user.dto.ts",
        OUT / "3.2-dto-create-user.png",
    )
    render_editor(
        BASE / "user-service/src/users/dto/user-response.dto.ts",
        "user-service — user-response.dto.ts",
        OUT / "3.2-dto-user-response.png",
    )
    render_editor(
        BASE / "product-service/src/products/dto/create-product.dto.ts",
        "product-service — create-product.dto.ts",
        OUT / "3.2-dto-create-product.png",
    )

    render_editor(
        BASE / "user-service/src/users/users.controller.ts",
        "user-service — users.controller.ts",
        OUT / "3.3-controller-users.png",
    )
    render_editor(
        BASE / "product-service/src/products/products.controller.ts",
        "product-service — products.controller.ts",
        OUT / "3.3-controller-products.png",
    )

    render_editor(
        BASE / "user-service/src/common/interceptors/transform.interceptor.ts",
        "user-service — transform.interceptor.ts",
        OUT / "3.4-interceptor-transform.png",
    )
    render_editor(
        BASE / "user-service/src/common/interceptors/logging.interceptor.ts",
        "user-service — logging.interceptor.ts",
        OUT / "3.4-interceptor-logging.png",
    )
    render_editor(
        BASE / "user-service/src/common/guards/roles.guard.ts",
        "user-service — roles.guard.ts",
        OUT / "3.4-guard-roles.png",
    )

    git_log = run(
        ["git", "log", "--oneline", "--graph", "--decorate", "--all"],
        BASE,
        env,
    )
    render_terminal(
        git_log.rstrip("\n").split("\n"),
        "Terminal — git log",
        OUT / "3.5-git-log.png",
    )

    # ---------- automated test ----------
    for service in ("user-service", "product-service"):
        unit = run(["npm", "test"], BASE / service, env)
        e2e = run(["npm", "run", "test:e2e"], BASE / service, env)
        keep = [
            line.replace(str(BASE), ".")
            for line in unit.splitlines() + e2e.splitlines()
            if line.strip().startswith("RUN")
            or "Test Files" in line
            or re.match(r"\s*Tests\s", line)
            or "Duration" in line
            or "FAIL" in line
        ]
        render_terminal(
            keep,
            f"Terminal — npm test & test:e2e ({service})",
            OUT / f"4.1-test-{service}.png",
        )

    # ---------- jalankan service & ambil screenshot cURL ----------
    logs = {}
    processes = []
    for service in ("user-service", "product-service"):
        log_path = OUT / f".{service}.log"
        handle = open(log_path, "w")
        processes.append(
            (
                subprocess.Popen(
                    ["node", "dist/main.js"],
                    cwd=BASE / service,
                    env=env,
                    stdout=handle,
                    stderr=subprocess.STDOUT,
                ),
                handle,
            )
        )
        logs[service] = log_path

    try:
        wait_until_up("http://localhost:3001/users")
        wait_until_up("http://localhost:3002/products")

        curl_screenshot(
            "4.2-create-user",
            "Create user",
            "POST",
            "/users",
            {"name": "Andi", "email": "andi@example.com", "password": "password123"},
        )
        curl_screenshot(
            "4.3-validation-error",
            "Validation error",
            "POST",
            "/users",
            {"name": "Andi", "email": "invalid-email", "password": "123"},
        )
        curl_screenshot("4.4-not-found", "Not found", "GET", "/users/999")
        curl_screenshot(
            "4.5-transform-response", "TransformInterceptor", "GET", "/users"
        )
        curl_screenshot(
            "4.6-login",
            "Login",
            "POST",
            "/auth/login",
            {"email": "admin@example.com", "password": "admin12345"},
        )
        curl_screenshot("4.7-guard-403", "Guard tanpa role", "PUT", "/users/2", {"name": "Andi Wijaya"})
        curl_screenshot(
            "4.7-guard-200",
            "Guard dengan admin",
            "PUT",
            "/users/2",
            {"name": "Andi Wijaya"},
            {"x-user-role": "admin"},
        )
        curl_screenshot(
            "4.8-filter-products",
            "Filter produk",
            "GET",
            "/products?category=electronics&minPrice=100000",
        )
        curl_screenshot(
            "4.9-inter-service-ok",
            "createdBy valid",
            "POST",
            "/products",
            {
                "name": "Keyboard",
                "slug": "keyboard",
                "price": 500000,
                "stock": 25,
                "category": "electronics",
                "createdBy": 2,
            },
        )
        curl_screenshot(
            "4.9-inter-service-missing",
            "createdBy tidak ada",
            "POST",
            "/products",
            {
                "name": "Mouse",
                "slug": "mouse",
                "price": 150000,
                "stock": 10,
                "createdBy": 999,
            },
        )
        curl_screenshot("4.10-delete-403", "Hapus tanpa role", "DELETE", "/products/2")
        curl_screenshot(
            "4.10-delete-204",
            "Hapus dengan admin",
            "DELETE",
            "/products/2",
            headers={"x-user-role": "admin"},
        )
    finally:
        for process, handle in processes:
            process.terminate()
            process.wait(timeout=10)
            handle.close()

    user_log = strip_ansi(logs["user-service"].read_text())
    relevant = [line for line in user_log.splitlines() if "GET /users/" in line]
    if relevant:
        render_terminal(
            relevant,
            "User Service — log panggilan antar-service",
            OUT / "4.9-inter-service-log.png",
        )
    logs["user-service"].unlink()
    logs["product-service"].unlink()

    print(f"Selesai. {len(list(OUT.glob('*.png')))} screenshot di {OUT}")


if __name__ == "__main__":
    main()
