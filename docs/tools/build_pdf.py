#!/usr/bin/env python3
"""Membangun docs/laporan.pdf sesuai format laporan praktikum.

Format yang dipakai:
- Kertas A4, margin atas 2,5 cm, bawah 2,5 cm, kiri 3 cm, kanan 2,5 cm.
- Font Arial (Liberation Sans) 11 pt, spasi 1,15, rata kiri.
- Judul BAB 14 pt bold kapital rata tengah; sub-bab 11 pt bold.
- Tabel memakai spasi 1,0.
- Daftar isi dengan nomor halaman otomatis (target-counter).

Alur kerja:
1. Blok ```mermaid dirender menjadi SVG memakai Chrome headless
   (sekali saja; hasilnya disimpan di docs/assets/diagrams/).
2. Markdown -> HTML (tabel, code block, daftar isi otomatis).
3. HTML dicetak ke PDF memakai WeasyPrint.

Pemakaian: python3 docs/tools/build_pdf.py
"""

from __future__ import annotations

import hashlib
import html as html_lib
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

import markdown
from weasyprint import HTML

BASE = Path(__file__).resolve().parents[2]
DOCS = BASE / "docs"
SOURCE = DOCS / "laporan.md"
OUTPUT = DOCS / "laporan.pdf"
DIAGRAMS = DOCS / "assets" / "diagrams"
MERMAID_JS = Path(tempfile.gettempdir()) / "opencode" / "mermaid.min.js"
MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"
CHROME = "google-chrome"

CSS = """
@page {
  size: A4;
  margin: 2.5cm 2.5cm 2.5cm 3cm;
  @top-right {
    content: counter(page);
    font-family: "Liberation Sans", Arial, sans-serif;
    font-size: 9pt;
    color: #000;
  }
}
@page:first {
  @top-right { content: none; }
}

html {
  font-family: "Liberation Sans", Arial, sans-serif;
  font-size: 11pt;
  color: #000;
}
body { margin: 0; line-height: 1.15; text-align: left; }

p { margin: 0 0 6pt; line-height: 1.15; text-align: left; }

h1 {
  font-size: 14pt;
  font-weight: bold;
  text-transform: uppercase;
  text-align: center;
  line-height: 1.15;
  margin: 0 0 12pt;
  page-break-before: always;
  page-break-after: avoid;
}
h2 {
  font-size: 11pt;
  font-weight: bold;
  line-height: 1.15;
  margin: 8pt 0 6pt;
  page-break-after: avoid;
}

ul, ol { margin: 0 0 6pt; padding-left: 18pt; }
li { margin: 0 0 2pt; line-height: 1.15; text-align: left; }

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11pt;
  line-height: 1.0;
  margin: 4pt 0 8pt;
  text-align: left;
}
th, td {
  border: 0.5pt solid #000;
  padding: 2pt 4pt;
  vertical-align: top;
  text-align: left;
  line-height: 1.0;
}
th { font-weight: bold; background: #efefef; }
tr { page-break-inside: avoid; }

code {
  font-family: "DejaVu Sans Mono", "Liberation Mono", monospace;
  font-size: 9.5pt;
}
pre {
  font-family: "DejaVu Sans Mono", "Liberation Mono", monospace;
  font-size: 8.5pt;
  line-height: 1.2;
  background: #f7f7f7;
  border: 0.5pt solid #cfcfcf;
  padding: 5pt;
  margin: 4pt 0 8pt;
  white-space: pre-wrap;
  word-wrap: break-word;
  page-break-inside: avoid;
  text-align: left;
}
pre code { font-size: 8.5pt; background: none; }

a { color: #000; text-decoration: none; }

img {
  max-width: 100%;
  max-height: 20.5cm;
  display: block;
  margin: 6pt auto 2pt;
  page-break-inside: avoid;
}
figure.diagram {
  margin: 6pt 0 10pt;
  text-align: center;
  page-break-inside: avoid;
}
figure.diagram img {
  width: auto;
  max-width: 100%;
  max-height: 21cm;
  margin: 0 auto;
}

em { font-style: italic; }
strong { font-weight: bold; }

/* ---------- cover ---------- */
.cover { page-break-after: always; text-align: center; }
.cover-title {
  font-size: 14pt;
  font-weight: bold;
  text-transform: uppercase;
  text-align: center;
  line-height: 1.3;
  margin: 1.6cm 0 0;
}
.nowrap { white-space: nowrap; }
.cover-logo { width: 5.2cm; margin: 2.0cm auto 0; }
.cover-lecturer { text-align: center; margin: 2.2cm 0 0; }
.cover-author-label { text-align: center; margin: 2.0cm 0 2pt; }
.cover-author { text-align: center; margin: 0; }
.cover-institution {
  text-align: center;
  margin: 3.4cm 0 0;
  line-height: 1.3;
}
.cover-institution p { text-align: center; margin: 0; }

/* ---------- daftar isi ---------- */
.toc-heading {
  page-break-before: always;
  margin: 0 0 12pt;
}
.toc ul { list-style: none; margin: 0; padding: 0; }
.toc ul ul { margin-left: 0.8cm; }
.toc li { margin: 0 0 3pt; line-height: 1.15; }
.toc > ul > li { margin-top: 8pt; }
.toc a { color: #000; text-decoration: none; }
.toc a::after {
  content: leader('.') target-counter(attr(href), page);
}
"""


def ensure_mermaid_js() -> str:
    if not MERMAID_JS.exists():
        MERMAID_JS.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(MERMAID_URL, MERMAID_JS)
    return MERMAID_JS.read_text()


def trim_whitespace(path: Path) -> None:
    """Memangkas area putih di sekitar diagram dan menambah padding tipis."""
    from PIL import Image, ImageChops

    image = Image.open(path).convert("RGB")
    background = Image.new("RGB", image.size, (255, 255, 255))
    box = ImageChops.difference(image, background).getbbox()
    if not box:
        return
    pad = 24
    box = (
        max(box[0] - pad, 0),
        max(box[1] - pad, 0),
        min(box[2] + pad, image.width),
        min(box[3] + pad, image.height),
    )
    image.crop(box).save(path)


def fit_svg(svg: str) -> tuple[str, int, int]:
    """Menyesuaikan ukuran svg mermaid agar seluruh node ikut tercetak.

    Mermaid kadang menetapkan tinggi svg lebih pendek dari isi sebenarnya,
    sehingga baris node terakhir terpotong. Bbox dihitung ulang dari posisi
    dan ukuran rect tiap node, lalu dipakai sebagai viewBox baru.
    """
    boxes = []
    pattern = re.compile(
        r'<g class="node[^"]*"[^>]*?transform="translate\(([-\d.]+),\s*([-\d.]+)\)"'
    )
    for match in pattern.finditer(svg):
        center_x, center_y = float(match.group(1)), float(match.group(2))
        rect = re.search(r"<rect[^>]*>", svg[match.end() : match.end() + 800])
        if not rect:
            continue
        attrs = dict(re.findall(r'([a-zA-Z-]+)="([^"]+)"', rect.group(0)))
        width = float(attrs.get("width", 0))
        height = float(attrs.get("height", 0))
        left = center_x + float(attrs.get("x", -width / 2))
        top = center_y + float(attrs.get("y", -height / 2))
        boxes.append((left, top, left + width, top + height))

    opening = re.search(r"<svg[^>]*>", svg).group(0)

    if boxes:
        pad = 44
        x0 = min(0.0, min(box[0] for box in boxes) - pad)
        y0 = min(0.0, min(box[1] for box in boxes) - pad)
        x1 = max(box[2] for box in boxes) + pad
        y1 = max(box[3] for box in boxes) + pad
        view_box = f"{x0:g} {y0:g} {x1 - x0:g} {y1 - y0:g}"
    else:
        # Sequence diagram tidak memakai g.node: pakai viewBox mermaid.
        existing = re.search(r'viewBox="([^"]+)"', opening)
        if not existing:
            return svg, 0, 0
        numbers = [float(value) for value in existing.group(1).split()]
        view_box = existing.group(1)
        x0, y0 = numbers[0], numbers[1]
        x1, y1 = numbers[0] + numbers[2], numbers[1] + numbers[3]

    new_opening = re.sub(r'\s(style|width|height)="[^"]*"', "", opening)
    new_opening = new_opening.replace(
        "<svg", f'<svg width="{x1 - x0:g}" height="{y1 - y0:g}"', 1
    )
    if 'viewBox=' in new_opening:
        new_opening = re.sub(r'viewBox="[^"]*"', f'viewBox="{view_box}"', new_opening)
    else:
        new_opening = new_opening.replace("<svg", f'<svg viewBox="{view_box}"', 1)

    return svg.replace(opening, new_opening, 1), round(x1 - x0), round(y1 - y0)


def render_diagram(code: str) -> Path:
    """Merender satu blok mermaid menjadi PNG memakai Chrome headless.

    SVG dari mermaid memakai CSS internal yang tidak dirender sempurna oleh
    WeasyPrint, sehingga diagram dirasterisasi menjadi PNG lebih dulu. Supaya
    hasilnya utuh, ukuran svg dinormalkan di Python lalu dicetak lewat halaman
    statis tanpa menunggu JavaScript.
    """
    DIAGRAMS.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha1(code.encode()).hexdigest()[:10]
    target = DIAGRAMS / f"diagram-{digest}.png"
    if target.exists():
        return target

    page = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  html, body {{ margin: 0; padding: 0; background: #fff; }}
  #diagram {{ padding: 12px; }}
  #diagram svg {{ display: block; }}
</style>
<script>{ensure_mermaid_js()}</script></head>
<body>
<div id="diagram"><pre class="mermaid">{html_lib.escape(code)}</pre></div>
<script>
  mermaid.initialize({{
    startOnLoad: true,
    theme: 'neutral',
    securityLevel: 'loose',
    flowchart: {{ htmlLabels: false, useMaxWidth: false }},
    sequence: {{ useMaxWidth: false }},
  }});
</script>
</body></html>"""

    with tempfile.TemporaryDirectory() as folder:
        page_path = Path(folder) / "diagram.html"
        page_path.write_text(page)
        base = [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            "--virtual-time-budget=20000",
        ]

        dom = subprocess.run(
            base + ["--dump-dom", page_path.as_uri()],
            capture_output=True,
            text=True,
        )

        # DOM hasil dump juga memuat kode mermaid.js yang berisi literal
        # "<svg"; ambil elemen svg hasil render yang sebenarnya.
        match = re.search(r'<svg id="mermaid[\s\S]*?</svg>', dom.stdout)
        if not match:
            print(dom.stderr, file=sys.stderr)
            sys.exit("Gagal merender diagram Mermaid")

        svg, width, height = fit_svg(match.group(0))
        if not width or not height:
            sys.exit("Ukuran diagram Mermaid tidak ditemukan")

        # Rasterisasi lewat halaman statis: svg yang sudah berukuran benar
        # langsung dicetak tanpa JavaScript, sehingga hasilnya utuh.
        static_path = Path(folder) / "static.html"
        static_path.write_text(
            '<!DOCTYPE html><html><head><meta charset="utf-8">'
            "<style>html, body { margin: 0; padding: 0; background: #fff; }"
            " #wrap { padding: 12px; width: max-content; }</style></head>"
            f'<body><div id="wrap">{svg}</div></body></html>'
        )
        shot = subprocess.run(
            base
            + [
                f"--window-size={width + 48},{height + 48}",
                f"--screenshot={target}",
                static_path.as_uri(),
            ],
            capture_output=True,
            text=True,
        )

    if not target.exists():
        print(shot.stderr, file=sys.stderr)
        sys.exit("Gagal membuat screenshot diagram Mermaid")

    trim_whitespace(target)
    return target


def replace_mermaid(source: str) -> str:
    pattern = re.compile(r"```mermaid\n([\s\S]*?)```")

    def repl(match: re.Match[str]) -> str:
        svg_path = render_diagram(match.group(1).strip())
        relative = svg_path.relative_to(DOCS).as_posix()
        return f'\n<figure class="diagram"><img src="{relative}" alt="Diagram"></figure>\n'

    return pattern.sub(repl, source)


def build_html() -> str:
    source = replace_mermaid(SOURCE.read_text())

    converter = markdown.Markdown(
        extensions=["tables", "fenced_code", "sane_lists", "toc"],
        extension_configs={"toc": {"toc_depth": "1-2"}},
    )
    body = converter.convert(source)

    toc = f"""<section class="toc-page">
<h1 class="toc-heading">DAFTAR ISI</h1>
<div class="toc">{converter.toc}</div>
</section>"""
    body = body.replace("<!-- TOC -->", toc)

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Praktikum Backend Development — Pertemuan 8</title>
<style>{CSS}</style>
</head>
<body>
{body}
</body>
</html>
"""


def main() -> None:
    HTML(string=build_html(), base_url=str(DOCS)).write_pdf(OUTPUT)
    size = OUTPUT.stat().st_size / 1024
    print(f"PDF dibuat: {OUTPUT} ({size:.0f} KB)")


if __name__ == "__main__":
    main()
