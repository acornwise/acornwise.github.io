#!/usr/bin/env python3
"""Sync static header/footer HTML into placeholder divs and keep mirror pages in sync.

Ensures non-JS search and AI crawlers see the complete navigation link graph in
initial HTML while remaining fully compatible with main.js.
"""
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[2]
HEADER_HTML = (ROOT / "header.html").read_text(encoding="utf-8").strip()
FOOTER_HTML = (ROOT / "footer.html").read_text(encoding="utf-8").strip()

HEADER_RE = re.compile(
    r'(<div id="header-placeholder">)(.*?)(</div>)',
    re.DOTALL,
)
FOOTER_RE = re.compile(
    r'(<div id="footer-placeholder">)(.*?)(</div>)',
    re.DOTALL,
)

TARGET_PAGES = [
    "index.html",
    "daily_challenge.html",
    "python-practice-topics.html",
    "naplan-writing-practice.html",
    "vce-english-vocabulary.html",
    "courses.html",
    "resources.html",
    "practice_problems.html",
    "online_editor.html",
    "cheat_sheet.html",
    "subscription.html",
    "timetable.html",
    "contact.html",
    "installation.html",
    "unlock_credits.html",
]


def sync_placeholder(html: str, pattern: re.Pattern, replacement_inner: str) -> str:
    def _sub(match: re.Match) -> str:
        return f"{match.group(1)}\n{replacement_inner}\n{match.group(3)}"
    return pattern.sub(_sub, html, count=1)


def main() -> None:
    updated = []
    for rel in TARGET_PAGES:
        p = ROOT / rel
        if not p.exists():
            continue
        original = p.read_text(encoding="utf-8")
        content = original
        if HEADER_RE.search(content):
            content = sync_placeholder(content, HEADER_RE, HEADER_HTML)
        if FOOTER_RE.search(content):
            content = sync_placeholder(content, FOOTER_RE, FOOTER_HTML)
        if content != original:
            p.write_text(content, encoding="utf-8")
            updated.append(rel)

    # Keep atar-english-guide/index.html identical to atar-english-guide.html
    src_guide = ROOT / "atar-english-guide.html"
    dst_guide = ROOT / "atar-english-guide" / "index.html"
    if src_guide.exists() and dst_guide.parent.exists():
        shutil.copyfile(src_guide, dst_guide)
        updated.append("atar-english-guide/index.html")

    print(f"Synced {len(updated)} files: {', '.join(updated)}")


if __name__ == "__main__":
    main()
