#!/usr/bin/env python3
"""Membangun docs/laporan.pdf dari docs/laporan.md.

- Markdown -> HTML (tabel, code block).
- Blok ```mermaid dirender oleh mermaid.js di Chrome headless.
- HTML dicetak ke PDF A4.

Pemakaian: python3 docs/tools/build_pdf.py
"""

from __future__ import annotations

import html
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

import markdown

BASE = Path(__file__).resolve().parents[2]
DOCS = BASE / "docs"
SOURCE = DOCS / "laporan.md"
OUTPUT = DOCS / "laporan.pdf"
MERMAID_JS = Path(tempfile.gettempdir()) / "opencode" / "mermaid.min.js"
MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"

CSS = """
@page { size: A4; margin: 18mm 16mm 20mm; }
* { box-sizing: border-box; }
body {
  font-family: "Liberation Serif", "DejaVu Serif", serif;
  font-size: 10.8pt; line-height: 1.55; color: #111; margin: 0;
}
h1, h2, h3, h4 { font-family: "Liberation Sans", "DejaVu Sans", sans-serif;
  color: #111; line-height: 1.25; page-break-after: avoid; }
h1 { font-size: 20pt; text-align: center; margin: 18mm 0 4mm; }
h2 { font-size: 15pt; margin: 0 0 4mm; padding-bottom: 2mm;
     border-bottom: 1.5pt solid #333; page-break-before: always; }
h2:first-of-type { page-break-before: auto; border-bottom: none;
     font-size: 14pt; text-align: center; margin-top: 2mm; }
h3 { font-size: 12.5pt; margin: 6mm 0 2.5mm; }
h4 { font-size: 11pt; margin: 4mm 0 2mm; }
p { margin: 0 0 2.5mm; text-align: justify; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin-bottom: 1.2mm; }
a { color: #0b4f9c; text-decoration: none; }
hr { border: none; border-top: 1pt solid #ccc; margin: 6mm 0; }
table { width: 100%; border-collapse: collapse; margin: 3mm 0 5mm;
  font-family: "Liberation Sans", "DejaVu Sans", sans-serif; font-size: 8.8pt; }
th, td { border: 0.6pt solid #999; padding: 1.6mm 2mm; vertical-align: top;
  text-align: left; }
th { background: #ececec; font-weight: bold; }
tr { page-break-inside: avoid; }
code { font-family: "DejaVu Sans Mono", monospace; font-size: 8.6pt;
  background: #f2f2f2; padding: 0.3mm 1mm; border-radius: 1mm; }
pre { background: #f6f6f6; border: 0.6pt solid #ddd; border-radius: 1.5mm;
  padding: 3mm; margin: 2mm 0 4mm; white-space: pre-wrap; word-break: break-word;
  page-break-inside: avoid; }
pre code { background: none; padding: 0; font-size: 8.2pt; line-height: 1.4; }
img { max-width: 100%; max-height: 218mm; width: auto; height: auto;
  display: block; margin: 3mm auto 1mm;
  border: 0.6pt solid #ccc; page-break-inside: avoid; }
em { color: #333; }
figure, .mermaid { margin: 3mm 0 4mm; text-align: center;
  page-break-inside: avoid; }
.mermaid svg { max-width: 100%; max-height: 218mm; width: auto !important;
  height: auto !important; }
.cover-meta td:first-child { width: 34%; font-weight: bold; }
"""


def ensure_mermaid() -> str:
    if not MERMAID_JS.exists():
        MERMAID_JS.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(MERMAID_URL, MERMAID_JS)
    return MERMAID_JS.read_text()


def build_html() -> str:
    source = SOURCE.read_text()
    body = markdown.markdown(
        source,
        extensions=["tables", "fenced_code", "sane_lists"],
    )

    def render_mermaid(match: re.Match[str]) -> str:
        code = html.unescape(match.group(1))
        return f'<div class="mermaid">\n{code}\n</div>'

    body = re.sub(
        r'<pre><code class="language-mermaid">([\s\S]*?)</code></pre>',
        render_mermaid,
        body,
    )

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Praktikum Backend Development — Pertemuan 8</title>
<style>{CSS}</style>
<script>{ensure_mermaid()}</script>
</head>
<body>
{body}
<script>
  mermaid.initialize({{
    startOnLoad: true,
    theme: 'neutral',
    flowchart: {{ useMaxWidth: true, htmlLabels: true }},
    securityLevel: 'loose',
  }});
</script>
</body>
</html>
"""


def main() -> None:
    html_path = DOCS / ".laporan.tmp.html"
    html_path.write_text(build_html())

    command = [
        "google-chrome",
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--no-pdf-header-footer",
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=20000",
        f"--print-to-pdf={OUTPUT}",
        html_path.as_uri(),
    ]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0 or not OUTPUT.exists():
        print(result.stdout)
        print(result.stderr, file=sys.stderr)
        sys.exit("Gagal membuat PDF")

    html_path.unlink()
    size = OUTPUT.stat().st_size / 1024
    print(f"PDF dibuat: {OUTPUT} ({size:.0f} KB)")


if __name__ == "__main__":
    main()
