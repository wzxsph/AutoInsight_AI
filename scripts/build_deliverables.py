#!/usr/bin/env python3
"""Build the public Markdown reports and HTML slides into PDFs."""

from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

import markdown
from weasyprint import HTML


ROOT = Path(__file__).resolve().parents[1]
DELIVERABLES = ROOT / "docs" / "deliverables"
OUTPUT = ROOT / "output" / "pdf"
CSS_PATH = DELIVERABLES / "assets" / "report.css"

REPORTS = (
    {
        "source": DELIVERABLES / "AutoInsight_AI_Product_Solution.md",
        "html": DELIVERABLES / "AutoInsight_AI_Product_Solution.html",
        "pdf": OUTPUT / "AutoInsight_AI_Product_Solution.pdf",
        "title": "AutoInsight AI｜完整产品方案",
        "description": "自动驾驶单 Case 证据审查与复核任务交接工作台产品方案",
    },
    {
        "source": DELIVERABLES / "AutoInsight_AI_User_Guide.md",
        "html": DELIVERABLES / "AutoInsight_AI_User_Guide.html",
        "pdf": OUTPUT / "AutoInsight_AI_User_Guide.pdf",
        "title": "AutoInsight AI｜产品使用指南与演示导览",
        "description": "AutoInsight AI 使用流程、异常恢复、演示导览与产品边界",
    },
)


def build_report(config: dict[str, Path | str], css: str) -> None:
    source = Path(config["source"])
    html_path = Path(config["html"])
    pdf_path = Path(config["pdf"])
    if not source.exists():
        raise FileNotFoundError(f"Missing report source: {source}")

    content = markdown.markdown(
        source.read_text(encoding="utf-8"),
        extensions=["extra", "sane_lists", "toc"],
        output_format="html5",
    )
    document = f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="{config['description']}">
  <title>{config['title']}</title>
  <style>{css}</style>
</head>
<body>
  <main class="report">{content}</main>
</body>
</html>
"""
    html_path.write_text(document, encoding="utf-8")

    # Keep relative navigation in the browsable HTML, but do not turn it into
    # absolute file:// annotations in the externally shared PDF.
    pdf_document = re.sub(
        r'\s+href="(?!https?://|mailto:|#)[^"]+"',
        "",
        document,
        flags=re.IGNORECASE,
    )
    HTML(string=pdf_document, base_url=str(html_path.parent)).write_pdf(str(pdf_path))
    print(f"built {html_path.relative_to(ROOT)}")
    print(f"built {pdf_path.relative_to(ROOT)}")


def build_slides_pdf() -> None:
    slides = DELIVERABLES / "AutoInsight_AI_Overview_Slides.html"
    target = OUTPUT / "AutoInsight_AI_Overview_Slides.pdf"
    if not slides.exists():
        raise FileNotFoundError(f"Missing slides source: {slides}")

    chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
    if chrome is None:
        raise RuntimeError("Chrome/Chromium is required to print the HTML slides")

    subprocess.run(
        [
            chrome,
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-pdf-header-footer",
            f"--print-to-pdf={target}",
            slides.resolve().as_uri(),
        ],
        check=True,
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    print(f"built {target.relative_to(ROOT)}")


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    css = CSS_PATH.read_text(encoding="utf-8")
    for report in REPORTS:
        build_report(report, css)
    build_slides_pdf()


if __name__ == "__main__":
    main()
