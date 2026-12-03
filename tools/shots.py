"""Скриншоты сайта в разных положениях скролла.

usage: python shots.py <page.html> <out_dir> [desktop|mobile] [y1 y2 ...]
y — доля высоты страницы (0..1) или «#id» секции, или «px:1234».
Печатает ошибки консоли страницы.
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}, device_scale_factor=1),
    "mobile": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
}


def main():
    page_path = pathlib.Path(sys.argv[1]).resolve()
    out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    kind = sys.argv[3] if len(sys.argv) > 3 else "desktop"
    marks = sys.argv[4:] or ["0"]
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(**VIEWPORTS[kind])
        pg = ctx.new_page()
        errors = []
        pg.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        pg.goto(page_path.as_uri(), wait_until="networkidle")
        pg.wait_for_timeout(2600)
        for i, m in enumerate(marks):
            if m.startswith("#"):
                y = pg.evaluate(f"document.querySelector('{m}').getBoundingClientRect().top + scrollY")
            elif m.startswith("px:"):
                y = float(m[3:])
            else:
                y = pg.evaluate(f"(document.documentElement.scrollHeight - innerHeight) * {float(m)}")
            pg.evaluate(f"window.scrollTo(0, {y})")
            pg.wait_for_timeout(1500)
            name = out / f"{kind}-{i:02d}.png"
            pg.screenshot(path=str(name))
            print(name, int(y))
        h = pg.evaluate("document.documentElement.scrollHeight")
        print("page height", h)
        for e in errors:
            print(e)
        b.close()


if __name__ == "__main__":
    main()
