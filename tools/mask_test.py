import pathlib
from playwright.sync_api import sync_playwright
site = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
cases = [("89171234567", "+7 (917) 123-45-67"), ("9171234567", "+7 (917) 123-45-67"),
         ("88442505050", "+7 (844) 250-50-50"), ("+79171234567", "+7 (917) 123-45-67")]
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.goto(site); pg.wait_for_timeout(1500)
    for typed, want in cases:
        pg.fill("#f-phone", ""); pg.click("#f-phone"); pg.keyboard.press("Control+A"); pg.keyboard.press("Delete")
        pg.keyboard.type(typed); got = pg.input_value("#f-phone")
        print("OK  " if got == want else "FAIL", typed, "->", got)
    pg.fill("#f-phone", ""); pg.click("#f-phone"); pg.keyboard.press("Control+A")
    pg.evaluate("navigator.clipboard") ; b.close()
