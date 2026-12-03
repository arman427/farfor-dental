import pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parents[2]
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in (360, 390):
        ctx = b.new_context(viewport={"width":w,"height":780}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); pg.goto((root/"admin.html").as_uri())
        pg.fill("[name=login]","admin"); pg.fill("[name=password]","farfor"); pg.click("[data-login-form] button")
        pg.evaluate("location.hash='#doctors'"); pg.wait_for_timeout(500)
        pg.click("[data-add-doc]"); pg.wait_for_timeout(1200)
        r = pg.evaluate("(()=>{const r=document.querySelector('[data-savebar]').getBoundingClientRect();return [r.left,r.right,innerWidth,document.documentElement.scrollWidth]})()")
        print(w, r)
        pg.screenshot(path=str(root/f"tools/out/sb{w}.png"))
    b.close()
