import pathlib, sys, json
from playwright.sync_api import sync_playwright
page = pathlib.Path(sys.argv[1]).resolve(); js = sys.argv[2]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width":1440,"height":900})
    pg.goto(page.as_uri(), wait_until="networkidle"); pg.wait_for_timeout(2500)
    print(json.dumps(pg.evaluate(js), ensure_ascii=False, indent=1)); b.close()
