#!/usr/bin/env python3
"""Idempotently sync static header/footer HTML into placeholder divs and keep mirrors in sync.

Uses balanced <div> depth tracking plus explicit marker comments so repeated runs
never nest or duplicate markup.
"""
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[2]
HEADER_HTML = (ROOT / "header.html").read_text(encoding="utf-8").strip()
FOOTER_HTML = (ROOT / "footer.html").read_text(encoding="utf-8").strip()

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

DIV_TOKEN_RE = re.compile(r"<div\b[^>]*>|</div>", re.IGNORECASE)


def replace_placeholder_div(html: str, element_id: str, inner_html: str) -> str:
    open_tag = f'<div id="{element_id}">'
    start = html.find(open_tag)
    if start == -1:
        return html

    depth = 0
    end = -1
    for m in DIV_TOKEN_RE.finditer(html, start):
        tok = m.group(0).lower()
        if tok.startswith("<div"):
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                end = m.end()
                break

    if end == -1:
        raise ValueError(f"Unbalanced <div> starting at {open_tag}")

    replacement = f"{open_tag}\n{inner_html}\n</div>"
    return html[:start] + replacement + html[end:]


def main() -> None:
    updated = []
    for rel in TARGET_PAGES:
        p = ROOT / rel
        if not p.exists():
            continue
        original = p.read_text(encoding="utf-8")
        content = replace_placeholder_div(original, "header-placeholder", HEADER_HTML)
        content = replace_placeholder_div(content, "footer-placeholder", FOOTER_HTML)
        if content != original:
            p.write_text(content, encoding="utf-8")
            updated.append(rel)

    src_guide = ROOT / "atar-english-guide.html"
    dst_guide = ROOT / "atar-english-guide" / "index.html"
    if src_guide.exists() and dst_guide.parent.exists():
        if not dst_guide.exists() or src_guide.read_bytes() != dst_guide.read_bytes():
            shutil.copyfile(src_guide, dst_guide)
            updated.append("atar-english-guide/index.html")

    print(f"Synced {len(updated)} files: {', '.join(updated) if updated else '(already up to date)'}")


if __name__ == "__main__":
    main()
