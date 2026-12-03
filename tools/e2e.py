"""Сквозная проверка: форма сайта -> заявка в админке; цена в админке -> сайт.
usage: python e2e.py <out_dir>
"""
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "out"); OUT.mkdir(parents=True, exist_ok=True)
site = (ROOT / "index.html").as_uri()
admin = (ROOT / "admin.html").as_uri()
errors = []


def check(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond:
        errors.append(msg)


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(f"pageerror site: {e}"))
    pg.goto(site, wait_until="networkidle"); pg.wait_for_timeout(2200)
    pg.evaluate("localStorage.clear()"); pg.reload(wait_until="networkidle"); pg.wait_for_timeout(2200)

    # 1. Валидация пустой формы
    pg.evaluate("document.querySelector('#appointment').scrollIntoView()"); pg.wait_for_timeout(800)
    pg.click("[data-form] button[type=submit]"); pg.wait_for_timeout(300)
    check(pg.inner_text("[data-err=name]") != "", "пустое имя -> ошибка")
    check(pg.inner_text("[data-err=phone]") != "", "пустой телефон -> ошибка")

    # 2. Маска телефона и отправка
    pg.fill("#f-name", "Тестовый Пациент")
    pg.click("#f-phone"); pg.keyboard.type("89171234567")
    check(pg.input_value("#f-phone") == "+7 (917) 123-45-67", "маска телефона: " + pg.input_value("#f-phone"))
    pg.select_option("[data-sel-service]", label="Имплантация")
    pg.select_option("[data-sel-doctor]", label="Артём Белов")
    pg.click(".chips label:nth-of-type(3)")
    pg.click(".consent")
    pg.click("[data-form] button[type=submit]"); pg.wait_for_timeout(1300)
    check("sent" in pg.get_attribute("[data-form]", "class"), "форма показала «Заявка принята»")
    pg.screenshot(path=str(OUT / "e2e-form-sent.png"))

    # 3. Админка: вход, заявка видна
    ad = ctx.new_page()
    ad.on("pageerror", lambda e: errors.append(f"pageerror admin: {e}"))
    ad.goto(admin, wait_until="networkidle")
    ad.fill("[name=login]", "admin"); ad.fill("[name=password]", "wrong"); ad.click("[data-login-form] button")
    check(ad.inner_text("[data-login-err]") != "", "неверный пароль -> ошибка")
    ad.fill("[name=password]", "farfor"); ad.click("[data-login-form] button"); ad.wait_for_timeout(500)
    rows = ad.inner_text("[data-rows]")
    check("Тестовый Пациент" in rows and "Имплантация" in rows and "Артём Белов" in rows and "Вечер" in rows,
          "заявка с сайта есть в админке")

    # 4. Живое обновление: вторая заявка с сайта появляется без перезагрузки админки
    pg.click("[data-form-again]"); pg.wait_for_timeout(400)
    pg.fill("#f-name", "Вторая Заявка"); pg.click("#f-phone"); pg.keyboard.type("9270001122")
    pg.click(".consent"); pg.click("[data-form] button[type=submit]"); pg.wait_for_timeout(1300)
    ad.wait_for_timeout(600)
    check("Вторая Заявка" in ad.inner_text("[data-rows]"), "новая заявка появилась в админке сама")
    check(ad.inner_text("[data-new-badge]") == "2", "бейдж новых = 2")

    ad.click("[data-seed]"); ad.wait_for_timeout(400)
    ad.screenshot(path=str(OUT / "admin-requests.png"))

    # 5. Статус
    ad.select_option("[data-rows] tr:first-child .status", "confirmed"); ad.wait_for_timeout(300)
    check(ad.get_attribute("[data-rows] tr:first-child .status", "data-s") == "confirmed", "смена статуса")

    # 6. Цены: меняем цену имплантата и сохраняем
    ad.click("[data-view-link=prices]"); ad.wait_for_timeout(500)
    inp = ad.locator("[data-ci='3'] [data-ii='0'] [data-k=price]")
    inp.fill("35000"); ad.wait_for_timeout(200)
    check("show" in ad.get_attribute("[data-savebar]", "class"), "появилась панель сохранения")
    ad.screenshot(path=str(OUT / "admin-prices.png"))
    ad.click("[data-save]"); ad.wait_for_timeout(500)
    pg.wait_for_timeout(600)
    check(pg.inner_text("[data-price='impl-osstem']") == "от 35 000 ₽" or "35" in pg.inner_text("[data-price='impl-osstem']"),
          "цена на сайте обновилась: " + pg.inner_text("[data-price='impl-osstem']"))

    # 7. Врачи: скрыть одного
    ad.click("[data-view-link=doctors]"); ad.wait_for_timeout(500)
    ad.click("[data-di='3'] .switch"); ad.click("[data-save]"); ad.wait_for_timeout(500)
    pg.wait_for_timeout(500)
    check(pg.locator("[data-doctors] .dr").count() == 3, "скрытый врач пропал с сайта")

    # 7б. Врачи: добавить нового с фото
    ad.click("[data-add-doc]"); ad.wait_for_timeout(200)
    ad.fill("[data-di='4'] [data-k=name]", "Ольга Новикова")
    ad.fill("[data-di='4'] [data-k=role]", "Детский стоматолог")
    ad.set_input_files("[data-di='4'] [data-photo]", str(ROOT / "img" / "dr-3.webp")); ad.wait_for_timeout(800)
    check(ad.locator("[data-di='4'] .doc-ph img").count() == 1, "фото нового врача загрузилось в админке")
    ad.click("[data-add-doc]"); ad.wait_for_timeout(200)   # пустая карточка не должна сохраниться
    ad.click("[data-save]"); ad.wait_for_timeout(500); pg.wait_for_timeout(500)
    check("Ольга Новикова" in pg.inner_text("[data-doctors]"), "новый врач появился на сайте")
    check(pg.locator("[data-doctors] .dr").count() == 4, "пустая карточка без имени не сохранилась")
    check("Ольга Новикова" in pg.inner_text("[data-sel-doctor]"), "новый врач есть в форме записи")
    ad.screenshot(path=str(OUT / "admin-doctors.png"))

    # 7в. Услуги и цены: вкладки и запись на направление
    pg.click(".cat-tab[data-cat=implant]"); pg.wait_for_timeout(500)
    check(pg.inner_text("[data-cat-name]") == "Имплантация", "вкладка «Имплантация» открылась")
    check("Straumann" in pg.inner_text("[data-cat-items]"), "подуслуги имплантации видны")
    check("svc-implant" in (pg.get_attribute("[data-cat-img]", "src") or ""), "фото сменилось на имплантацию")
    pg.click("[data-cat-book]"); pg.wait_for_timeout(1500)
    check(pg.input_value("[data-sel-service]") == "Имплантация", "«Записаться» подставило направление в форму")

    # 8. Настройки: телефон и Telegram
    ad.click("[data-view-link=settings]"); ad.wait_for_timeout(500)
    ad.fill("[name=telegram]", "https://t.me/example_bot"); ad.fill("[name=phone]", "+7 (8442) 11-22-33")
    ad.click("[data-save]"); ad.wait_for_timeout(500); pg.wait_for_timeout(500)
    check(pg.get_attribute("[data-tg]", "href") == "https://t.me/example_bot", "ссылка Telegram на сайте")
    check(not pg.locator(".cta-alt [data-tg]").is_hidden(), "кнопка Telegram показана")
    check("11-22-33" in pg.inner_text(".hdr-phone"), "телефон в шапке обновился")
    ad.screenshot(path=str(OUT / "admin-settings.png"))

    # 9. Мобильная админка
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True)
    mp = m.new_page(); mp.goto(admin, wait_until="networkidle")
    mp.fill("[name=login]", "admin"); mp.fill("[name=password]", "farfor"); mp.click("[data-login-form] button")
    mp.evaluate("""() => { const all = JSON.parse(localStorage.getItem('farfor:v1:requests')||'[]');
      all.push({id:'m1',created:new Date().toISOString(),name:'Мобильный Тест',phone:'+7 (900) 000-00-00',service:'Хирургия',doctor:'Любой',time:'Утро',status:'new'});
      localStorage.setItem('farfor:v1:requests', JSON.stringify(all)); }""")
    mp.reload(); mp.wait_for_timeout(600)
    mp.screenshot(path=str(OUT / "admin-mobile.png"))

    # 10. Мобильное меню сайта
    sp = m.new_page(); sp.on("pageerror", lambda e: errors.append(f"pageerror mobile: {e}"))
    sp.goto(site, wait_until="networkidle"); sp.wait_for_timeout(800)
    bars = sp.evaluate("[...document.querySelectorAll('.burger span')].map(s => s.getBoundingClientRect().height)")
    check(len(set(bars)) == 1, f"палочки бургера одинаковые: {bars}")
    sp.click("[data-burger]"); sp.wait_for_timeout(400)
    check(sp.evaluate("getComputedStyle(document.querySelector('.menu')).opacity") == "1", "меню открылось")
    sp.screenshot(path=str(OUT / "site-menu-mobile.png"))
    sp.click(".menu nav a[href='#doctors']"); sp.wait_for_timeout(1800)
    check(sp.evaluate("getComputedStyle(document.querySelector('.menu')).visibility") == "hidden", "меню закрылось по ссылке")
    check(abs(sp.evaluate("document.querySelector('#doctors').getBoundingClientRect().top")) < 120, "прокрутило к врачам")

    pg.evaluate("localStorage.clear()")
    b.close()

print("\nERRORS:" if errors else "\nвсе проверки пройдены")
for e in errors:
    print(" -", e)
