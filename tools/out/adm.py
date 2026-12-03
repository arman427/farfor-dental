import pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parents[2]
out = root/"tools/out/adm"; out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width":360,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); pg.goto((root/"admin.html").as_uri())
    pg.fill("[name=login]","admin"); pg.fill("[name=password]","farfor"); pg.click("[data-login-form] button"); pg.wait_for_timeout(400)
    pg.click("[data-seed]"); pg.wait_for_timeout(4200)
    for v in ["requests","prices","doctors","settings"]:
        pg.evaluate(f"location.hash='#{v}'"); pg.wait_for_timeout(600)
        sw = pg.evaluate("document.documentElement.scrollWidth")
        print(v, "scrollWidth", sw)
        pg.screenshot(path=str(out/f"{v}.png"))
    b.close()
