/* Фарфор — поведение публичного сайта.
   Без фреймворков: один rAF-цикл считает прогресс скролл-сцен и пишет transform/clip-path.
   Lenis (если загрузился с CDN) даёт инерционный скролл; без него всё работает на нативном. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeInOut = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  var root = document.documentElement;
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // телефон/планшет: без закреплённого hero, параллакса и инерционного скролла — иначе лагает
  var LITE = window.matchMedia('(max-width: 899px), (hover: none)').matches;
  if (LITE) root.classList.add('lite');
  var S = window.Farfor;
  var vw = window.innerWidth, vh = window.innerHeight;

  /* ------------------------------------------------------------------
     1. Данные из «админки» (localStorage)
     ------------------------------------------------------------------ */
  function renderSettings() {
    var s = S.settings();
    $$('[data-bind]').forEach(function (el) {
      var v = s[el.dataset.bind];
      if (typeof v === 'string' && v) el.textContent = v;
    });
    $$('[data-tel]').forEach(function (a) { a.href = S.telHref(s.phone); });
    $$('[data-tg]').forEach(function (a) {
      if (s.telegram) { a.href = s.telegram; a.hidden = false; }
      else { a.hidden = true; }
    });
    var hours = $('[data-hours]');
    if (hours) {
      hours.innerHTML = s.hours.map(function (h) {
        return '<div><dt>' + esc(h[0]) + '</dt><dd>' + esc(h[1]) + '</dd></div>';
      }).join('');
    }
    // строка в шапке экрана: если время одинаковое во всех строках графика — «Ежедневно …», иначе первая строка с подписью
    var heroHours = $('[data-hero-hours]');
    if (heroHours && s.hours && s.hours.length) {
      var same = s.hours.every(function (h) { return h[1] === s.hours[0][1]; });
      heroHours.textContent = same && s.hours.length > 1 ? 'Ежедневно ' + s.hours[0][1] : s.hours[0][0] + ' ' + s.hours[0][1];
    }
    $$('[data-map-link]').forEach(function (mapLink) { mapLink.href = 'https://yandex.ru/maps/?rtext=~' + s.lat + ',' + s.lon + '&rtt=auto'; });
  }

  /* Услуги и цены: вкладки-направления, справа фото, описание и подуслуги с ценами */
  var catTabs = $('[data-cat-tabs]'), catPanel = $('[data-cat-panel]'), curCat = null;

  function renderPrices() {
    $$('[data-price]').forEach(function (el) { el.textContent = S.priceLabel(S.findPrice(el.dataset.price)); });
    if (!catTabs) return;
    var cats = S.categories();
    if (!cats.some(function (c) { return c.id === curCat; })) curCat = cats[0] ? cats[0].id : null;
    catTabs.innerHTML = cats.map(function (c) {
      var on = c.id === curCat;
      return '<button class="cat-tab' + (on ? ' on' : '') + '" type="button" role="tab" data-cat="' + esc(c.id) + '"' +
        ' aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '">' + esc(c.name) + '<sup>' + c.items.length + '</sup></button>';
    }).join('');
    fillPanel(false);
  }

  function fillPanel(animate) {
    var c = S.categories().filter(function (x) { return x.id === curCat; })[0];
    if (!c || !catPanel) return;
    var apply = function () {
      var img = $('[data-cat-img]', catPanel);
      if (c.img && img.getAttribute('src') !== c.img) img.src = c.img;
      img.alt = c.name;
      $('[data-cat-name]', catPanel).textContent = c.name;
      $('[data-cat-desc]', catPanel).textContent = c.desc || '';
      $('[data-cat-count]', catPanel).textContent = c.items.length + ' ' + plural(c.items.length, 'услуга', 'услуги', 'услуг');
      $('[data-cat-items]', catPanel).innerHTML = c.items.map(function (it) {
        var free = +it.price === 0;
        return '<li class="cat-item"><span>' + esc(it.name) + '</span><b' + (free ? ' class="free"' : '') + '>' +
          (free ? 'бесплатно' : 'от ' + S.money(+it.price)) + '</b></li>';
      }).join('');
      $('[data-cat-book]', catPanel).dataset.service = c.name;
      catPanel.classList.remove('swap');
      if (lenis) lenis.resize();
    };
    if (!animate || RM) { apply(); return; }
    catPanel.classList.add('swap');
    setTimeout(apply, 180);
  }

  function selectCat(id, focus) {
    if (id === curCat) return;
    curCat = id;
    $$('.cat-tab', catTabs).forEach(function (b) {
      var on = b.dataset.cat === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: RM ? 'auto' : 'smooth' });
    });
    fillPanel(true);
  }

  if (catTabs) {
    catTabs.addEventListener('click', function (e) {
      var b = e.target.closest('.cat-tab');
      if (b) selectCat(b.dataset.cat);
    });
    catTabs.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var tabs = $$('.cat-tab', catTabs), i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      selectCat(n.dataset.cat, true);
    });
  }

  function renderDoctors() {
    var grid = $('[data-doctors]');
    if (!grid) return;
    var docs = S.doctors().filter(function (d) { return d.visible !== false; });
    grid.innerHTML = docs.map(function (d, i) {
      var initials = String(d.name || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2);
      var ph = d.img ? '<img src="' + esc(d.img) + '" alt="' + esc(d.name) + '" loading="lazy" data-par="7">'
        : '<span class="dr-initials" aria-hidden="true">' + esc(initials) + '</span>';
      return '<article class="dr" data-reveal style="--delay:' + (i * .08) + 's">' +
        '<div class="dr-ph">' + ph +
        '<button class="dr-book" type="button" data-book-doctor="' + esc(d.id) + '">Записаться к врачу' +
        '<span class="btn-arr"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg></span></button></div>' +
        '<div class="dr-info"><div><h3 class="dr-name">' + esc(d.name) + '</h3><p class="dr-role">' + esc(d.role) + '</p></div>' +
        '<span class="dr-exp">' + d.exp + ' ' + plural(+d.exp, 'год', 'года', 'лет') + '</span></div></article>';
    }).join('');
    $$('[data-reveal]', grid).forEach(observe);
  }

  function renderSelects() {
    var svc = $('[data-sel-service]'), doc = $('[data-sel-doctor]');
    if (svc) {
      var cur = svc.value;
      svc.innerHTML = '<option value="Нужна консультация">Нужна консультация</option>' +
        S.categories().map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>'; }).join('');
      if (cur) svc.value = cur;
    }
    if (doc) {
      var curD = doc.value;
      doc.innerHTML = '<option value="">Любой свободный</option>' +
        S.doctors().filter(function (d) { return d.visible !== false; })
          .map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>'; }).join('');
      if (curD) doc.value = curD;
    }
  }

  function renderAll() { renderSettings(); renderPrices(); renderDoctors(); renderSelects(); }

  // правки в админке в соседней вкладке сразу видны на сайте
  window.addEventListener('storage', function (e) {
    if (e.key && e.key.indexOf(S.PREFIX) === 0 && e.key.indexOf('requests') === -1) { renderAll(); measure(); }
  });

  /* ------------------------------------------------------------------
     2. Разбивка текста для анимаций
     ------------------------------------------------------------------ */
  function splitWords(el) {
    var k = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
        if (ch.nodeType === 3) {
          var frag = document.createDocumentFragment();
          ch.textContent.split(/([ \n\t\r]+)/).forEach(function (t) {
            if (!t) return;
            if (/^[ \n\t\r]+$/.test(t)) { frag.appendChild(document.createTextNode(' ')); return; }
            var o = document.createElement('span'); o.className = 'wd';
            var i = document.createElement('span'); i.className = 'wi'; i.style.setProperty('--d', k++);
            i.textContent = t; o.appendChild(i); frag.appendChild(o);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1 && ch.tagName !== 'BR') {
          walk(ch);
        }
      });
    })(el);
  }

  function splitChars(el) {
    var text = el.textContent;
    el.textContent = '';
    Array.from(text).forEach(function (c, i) {
      var s = document.createElement('span');
      s.className = 'ch'; s.style.setProperty('--i', i);
      s.textContent = c;
      el.appendChild(s);
    });
  }

  /* ------------------------------------------------------------------
     3. Появление при прокрутке
     ------------------------------------------------------------------ */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target;
      el.classList.add('in');
      io.unobserve(el);
      if (el.matches('[data-compare]')) hintCompare(el);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 }) : null;

  function observe(el) { if (io && !RM) io.observe(el); else el.classList.add('in'); }

  /* ------------------------------------------------------------------
     4. Скролл-сцены
     ------------------------------------------------------------------ */
  var hdr = $('[data-hdr]');
  var hero = $('[data-hero]'), heroStage = $('[data-hero-stage]'), heroMedia = $('[data-hero-media]'),
      heroImg = $('[data-hero-img]'), heroA = $('[data-hero-a]'), heroB = $('[data-hero-b]'),
      heroOver = $('[data-hero-over]'), heroShade = $('[data-hero-shade]'), heroProg = $('[data-hero-progress]'),
      heroMeta = $$('[data-hero-meta]'), heroOrbits = $('[data-hero-orbits]');
  var hfEls = $$('[data-hf]').map(function (el) {
    var f = (el.dataset.fly || '0,0').split(',');
    return { el: el, depth: parseFloat(el.dataset.depth || 0), fx: parseFloat(f[0]), fy: parseFloat(f[1]) };
  });
  var steps = $$('.step'), stepIns = steps.map(function (s) { return $('.step-in', s); });
  var stepDims = stepIns.map(function (el) { var d = document.createElement('span'); d.className = 'step-dim'; el.appendChild(d); return d; });
  var mbar = $('[data-mbar]'), cta = $('#appointment'), ftr = $('.ftr');

  var lastY = -1, lastHdrY = 0, heroE = 0, heroDone = false;
  var speedEls = [], parEls = [];
  // положение мыши для параллакса карточек в hero (−0.5…0.5, сглажено)
  var pmx = 0, pmy = 0, smx = 0, smy = 0;

  function measure() {
    vw = window.innerWidth; vh = window.innerHeight;
    speedEls = LITE ? [] : $$('[data-speed]');
    parEls = LITE ? [] : $$('[data-par]');
    heroDone = false;
    lastY = -1;
  }

  function heroScene() {
    if (!hero) return;
    if (LITE && heroDone) return;   // на телефоне окно рисуем один раз, без привязки к скроллу
    heroDone = true;
    var r = hero.getBoundingClientRect();
    var p = LITE ? 0 : RM ? 1 : clamp(-r.top / Math.max(1, r.height - vh));
    var e = easeInOut(clamp(p / 0.7));
    heroE = e;
    var W = heroStage.clientWidth, H = heroStage.clientHeight, mob = W < 700;
    var w0 = mob ? W * 0.62 : clamp(W * 0.25, 260, 420);
    var h0 = mob ? H * 0.40 : clamp(H * 0.5, 300, 560);
    var cy = H * (mob ? 0.5 : 0.52);
    var k = 1 - e;
    var top = Math.max(0, cy - h0 / 2) * k, bottom = Math.max(0, H - cy - h0 / 2) * k, side = Math.max(0, (W - w0) / 2) * k;
    heroMedia.style.clipPath = 'inset(' + top.toFixed(1) + 'px ' + side.toFixed(1) + 'px ' + bottom.toFixed(1) + 'px ' + side.toFixed(1) + 'px round ' + (w0 / 2 * k + 0.01).toFixed(1) + 'px)';
    // в маленьком окне фото уменьшено, чтобы улыбка читалась целиком; минимальный масштаб
    // считается так, чтобы картинка всегда перекрывала окно и не было пустых полей
    var s0 = Math.max(w0 / W, h0 / (2 * Math.min(cy, H - cy))) * 1.06;
    heroImg.style.transformOrigin = '50% ' + (cy / H * 100).toFixed(2) + '%';
    heroImg.style.transform = 'scale(' + lerp(Math.min(1, s0), 1, e).toFixed(4) + ')';

    var fade = clamp(1 - e * 1.5);
    heroA.style.transform = 'translate3d(' + (-e * 42).toFixed(2) + 'vw,' + (-e * 6).toFixed(2) + 'vh,0)';
    heroB.style.transform = 'translate3d(' + (e * 42).toFixed(2) + 'vw,' + (e * 6).toFixed(2) + 'vh,0)';
    heroA.style.opacity = heroB.style.opacity = fade.toFixed(3);
    heroMeta.forEach(function (m) { m.style.opacity = clamp(1 - e * 3).toFixed(3); });
    if (heroOrbits) {
      heroOrbits.style.opacity = clamp(1 - e * 1.4).toFixed(3);
      heroOrbits.style.transform = 'scale(' + (1 + e * 0.6).toFixed(4) + ') rotate(' + (e * 8).toFixed(2) + 'deg)';
    }

    var o = clamp((p - 0.6) / 0.25);
    heroOver.style.opacity = o.toFixed(3);
    heroOver.style.transform = 'translate3d(0,' + ((1 - o) * 40).toFixed(1) + 'px,0)';
    heroOver.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    heroShade.style.opacity = clamp((p - 0.45) / 0.3).toFixed(3);
    heroStage.classList.toggle('is-over', p > 0.55);
    heroProg.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    floatScene();
  }

  // карточки вокруг окна: следуют за мышью с разной глубиной и разлетаются при скролле
  function floatScene() {
    if (!hfEls.length) return;
    var e = heroE;
    hfEls.forEach(function (h) {
      var x = h.fx * e * vw * 0.45 + smx * h.depth * 48;
      var y = h.fy * e * vh * 0.4 + smy * h.depth * 36;
      h.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + (1 - e * 0.25).toFixed(4) + ')';
      h.el.style.opacity = clamp(1 - e * 1.7).toFixed(3);
    });
  }
  if (FINE && !RM && hero) {
    window.addEventListener('pointermove', function (ev) {
      pmx = ev.clientX / vw - 0.5; pmy = ev.clientY / vh - 0.5;
    }, { passive: true });
  }

  function stepsScene() {
    if (RM || LITE) return;
    for (var i = 0; i < steps.length - 1; i++) {
      var sr = steps[i].getBoundingClientRect(), nr = steps[i + 1].getBoundingClientRect();
      var t = clamp(1 - (nr.top - sr.top) / Math.max(1, sr.height));
      stepIns[i].style.transform = 'scale(' + (1 - t * 0.07).toFixed(4) + ')';
      stepDims[i].style.opacity = (t * 0.28).toFixed(3);
    }
  }

  function parallaxScene() {
    if (RM) return;
    speedEls.forEach(function (el) {
      var r = el.getBoundingClientRect();
      var cur = el._ty || 0;
      var center = r.top - cur + r.height / 2;
      if (center < -vh || center > vh * 2) return;
      var ty = (center - vh / 2) * parseFloat(el.dataset.speed);
      el._ty = ty;
      el.style.transform = 'translate3d(0,' + ty.toFixed(1) + 'px,0)';
    });
    parEls.forEach(function (im) {
      var box = im.parentElement.getBoundingClientRect();
      if (box.bottom < 0 || box.top > vh) return;
      var k = (box.top + box.height / 2 - vh / 2) / vh;
      im.style.transform = 'translate3d(0,' + (k * -parseFloat(im.dataset.par)).toFixed(2) + '%,0)';
    });
  }

  // Фото со «шторкой» (clip-path: inset(100%)) IntersectionObserver считает невидимыми,
  // поэтому проверяем их положение сами по getBoundingClientRect
  var clipPending = [];
  function clipRevealScene() {
    if (!clipPending.length) return;
    clipPending = clipPending.filter(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh * 0.9 && r.bottom > 0) {
        el.classList.add('in');
        if (el.matches('[data-compare]')) hintCompare(el);
        return false;
      }
      return true;
    });
  }

  function headerScene(y) {
    if (!hdr || root.classList.contains('menu-open')) return;
    hdr.classList.toggle('is-solid', y > 40);
    if (y > lastHdrY + 6 && y > vh * 0.6) hdr.classList.add('is-hidden');
    else if (y < lastHdrY - 6) hdr.classList.remove('is-hidden');
    lastHdrY = y;
  }

  function mbarScene(y) {
    if (!mbar || vw >= 1024) return;
    var c = cta.getBoundingClientRect(), f = ftr.getBoundingClientRect();
    var nearForm = c.top < vh && c.bottom > 0;
    var nearFoot = f.top < vh;
    mbar.classList.toggle('show', y > vh * (LITE ? 0.6 : 1.2) && !nearForm && !nearFoot && !root.classList.contains('menu-open'));
  }

  function frame() {
    var y = window.scrollY;
    if (y !== lastY) {
      heroScene(); stepsScene(); parallaxScene(); clipRevealScene(); headerScene(y); mbarScene(y);
      lastY = y;
    } else if (FINE && !RM && heroE < 1 && (Math.abs(pmx - smx) > 0.001 || Math.abs(pmy - smy) > 0.001)) {
      floatScene();
    }
    smx = lerp(smx, pmx, 0.06); smy = lerp(smy, pmy, 0.06);
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------
     5. Плавный скролл и якоря
     ------------------------------------------------------------------ */
  var lenis = null;
  function initLenis() {
    if (RM || LITE || !window.Lenis) return;
    lenis = new window.Lenis({ lerp: 0.095, wheelMultiplier: 1, smoothWheel: true });
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  }

  function scrollToEl(target) {
    if (!target) return;
    if (lenis) lenis.scrollTo(target, { offset: target.id === 'top' ? 0 : -8, duration: 1.4 });
    else target.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (id.length < 2) { if (a.hasAttribute('data-tg')) e.preventDefault(); return; }
    var target = document.getElementById(id.slice(1));
    if (!target) return;
    e.preventDefault();
    closeMenu();
    // «Записаться» из блока услуг подставляет направление в форму
    if (a.dataset.service && form) form.elements.service.value = a.dataset.service;
    scrollToEl(target);
  });

  /* ------------------------------------------------------------------
     6. Меню
     ------------------------------------------------------------------ */
  var burger = $('[data-burger]');
  function closeMenu() {
    if (!root.classList.contains('menu-open')) return;
    root.classList.remove('menu-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Открыть меню');
    if (lenis) lenis.start();
  }
  if (burger) burger.addEventListener('click', function () {
    var open = !root.classList.contains('menu-open');
    if (!open) { closeMenu(); return; }
    root.classList.add('menu-open');
    hdr.classList.remove('is-hidden');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Закрыть меню');
    if (lenis) lenis.stop();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* ------------------------------------------------------------------
     7. FAQ — аккордеон
     ------------------------------------------------------------------ */
  document.addEventListener('click', function (e) {
    var q = e.target.closest('.faq-q');
    if (!q) return;
    var item = q.parentElement, open = !item.classList.contains('open');
    if (open) {
      var openItems = item.parentElement.querySelectorAll('.faq-item.open');
      for (var i = 0; i < openItems.length; i++) {
        openItems[i].classList.remove('open');
        var oq = openItems[i].querySelector('.faq-q');
        if (oq) oq.setAttribute('aria-expanded', 'false');
      }
    }
    item.classList.toggle('open', open);
    q.setAttribute('aria-expanded', String(open));
    // высота страницы меняется — пересчитать лениса и сцены после анимации
    setTimeout(function () { if (lenis) lenis.resize(); lastY = -1; }, 800);
  });

  /* ------------------------------------------------------------------
     8. До / после
     ------------------------------------------------------------------ */
  var compare = $('[data-compare]');
  if (compare) {
    var range = $('.ba-range', compare);
    var setX = function (v) { compare.style.setProperty('--x', v + '%'); };
    range.addEventListener('input', function () { setX(range.value); compare._touched = true; });
    range.addEventListener('pointerdown', function () { compare.classList.add('drag'); compare._touched = true; });
    window.addEventListener('pointerup', function () { compare.classList.remove('drag'); });
  }
  function hintCompare(el) {
    if (RM) return;
    var range = $('.ba-range', el), t0 = performance.now() + 700;
    (function anim(t) {
      if (el._touched) return;
      var k = clamp((t - t0) / 2200);
      var v = 50 + Math.sin(k * Math.PI * 2) * 22 * (1 - k);
      el.style.setProperty('--x', v + '%'); range.value = v;
      if (k < 1) requestAnimationFrame(anim);
    })(performance.now());
  }

  /* ------------------------------------------------------------------
     9. Курсор-подпись и магнитные кнопки
     ------------------------------------------------------------------ */
  if (FINE && !RM) {
    var cur = $('[data-cursor-el]'), curText = $('[data-cursor-text]');
    var cx = vw / 2, cy2 = vh / 2, mx = cx, my = cy2;
    window.addEventListener('pointermove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest('[data-cursor]');
      if (t) { curText.textContent = t.dataset.cursor; cur.classList.add('on'); }
      else cur.classList.remove('on');
    });
    (function loop() {
      cx = lerp(cx, mx, 0.18); cy2 = lerp(cy2, my, 0.18);
      cur.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy2.toFixed(1) + 'px,0)';
      requestAnimationFrame(loop);
    })();

    $$('[data-magnetic]').forEach(function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.transition = 'transform .25s ease-out';
        el.style.transform = 'translate3d(' + (dx * 0.22).toFixed(1) + 'px,' + (dy * 0.32).toFixed(1) + 'px,0)';
      });
      el.addEventListener('pointerleave', function () {
        el.style.transition = 'transform .8s cubic-bezier(.22,1,.36,1)';
        el.style.transform = '';
      });
    });
  }

  /* ------------------------------------------------------------------
     10. Форма записи
     ------------------------------------------------------------------ */
  var form = $('[data-form]');
  // Маска +7 (XXX) XXX-XX-XX. Ведущая 8 («8 917…») срезается, когда набраны все 11 цифр:
  // раньше нельзя — городские номера Волгограда сами начинаются с 8 (8442).
  function formatPhone(raw) {
    var digits = raw.replace(/\D/g, ''), rest;
    if (/^\s*\+7/.test(raw)) rest = digits.slice(1);
    else if (digits.length === 11 && (digits[0] === '7' || digits[0] === '8')) rest = digits.slice(1);
    else rest = digits;
    if (rest.length === 11 && (rest[0] === '8' || rest[0] === '7')) rest = rest.slice(1);
    rest = rest.slice(0, 10);
    if (!rest) return /^\s*\+7/.test(raw) ? '+7 (' : '';
    var out = '+7 (' + rest.slice(0, 3);
    if (rest.length > 3) out += ') ' + rest.slice(3, 6);
    if (rest.length > 6) out += '-' + rest.slice(6, 8);
    if (rest.length > 8) out += '-' + rest.slice(8, 10);
    return out;
  }
  if (form) {
    var phone = form.elements.phone;
    phone.addEventListener('input', function () { phone.value = formatPhone(phone.value); });
    phone.addEventListener('focus', function () { if (!phone.value) phone.value = '+7 ('; });
    phone.addEventListener('blur', function () { if (phone.value.replace(/\D/g, '').length <= 1) phone.value = ''; });

    var setErr = function (name, msg) {
      var el = $('[data-err="' + name + '"]', form);
      if (el) el.textContent = msg || '';
      var field = form.elements[name] && form.elements[name].closest('.field');
      if (field) field.classList.toggle('err', !!msg);
    };
    ['name', 'phone'].forEach(function (n) { form.elements[n].addEventListener('input', function () { setErr(n, ''); }); });
    form.elements.consent.addEventListener('change', function () { setErr('consent', ''); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name.value.trim();
      var digits = phone.value.replace(/\D/g, '');
      var ok = true;
      if (name.length < 2) { setErr('name', 'Как к вам обращаться?'); ok = false; }
      if (digits.length !== 11) { setErr('phone', 'Нужен номер из 11 цифр'); ok = false; }
      if (!form.elements.consent.checked) { setErr('consent', 'Нужно согласие, чтобы мы могли перезвонить'); ok = false; }
      if (!ok) return;

      var docId = form.elements.doctor.value;
      var doc = S.doctors().filter(function (d) { return d.id === docId; })[0];
      form.classList.add('sending');
      setTimeout(function () {
        S.addRequest({
          name: name,
          phone: phone.value,
          service: form.elements.service.value,
          doctor: doc ? doc.name : 'Любой',
          time: (form.querySelector('input[name="time"]:checked') || {}).value || '',
          source: 'Сайт'
        });
        form.classList.remove('sending');
        $('[data-ok-text]', form).textContent = name + ', перезвоним в течение 15 минут в рабочее время. Если удобнее — напишите нам в Telegram.';
        form.classList.add('sent');
      }, 650);
    });

    $('[data-form-again]', form).addEventListener('click', function () {
      form.reset();
      form.classList.remove('sent');
    });
  }

  // кнопка «Записаться к врачу» на карточке
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-book-doctor]');
    if (!b || !form) return;
    form.elements.doctor.value = b.dataset.bookDoctor;
    scrollToEl(cta);
    setTimeout(function () { form.elements.name.focus({ preventScroll: true }); }, 1300);
  });

  /* ------------------------------------------------------------------
     11. Карта (ленивая загрузка)
     ------------------------------------------------------------------ */
  var map = $('[data-map]');
  if (map && io) {
    var mio = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      mio.disconnect();
      var s = S.settings();
      var f = document.createElement('iframe');
      f.title = 'Яндекс Карты: как нас найти';
      f.loading = 'lazy';
      f.allowFullscreen = true;
      // Виджет Яндекс Карт: работает без API-ключа, метка синего цвета под акцент сайта
      f.src = 'https://yandex.ru/map-widget/v1/?ll=' + s.lon + '%2C' + s.lat + '&z=16&pt=' + s.lon + '%2C' + s.lat + ',pm2blm';
      f.addEventListener('load', function () { map.classList.add('loaded'); });
      map.appendChild(f);
    }, { rootMargin: '2200px 0px' });   // начинаем грузить заранее — виджет тяжёлый
    mio.observe(map);
  }

  /* ------------------------------------------------------------------
     12. Старт
     ------------------------------------------------------------------ */
  function init() {
    renderAll();
    $$('[data-split]').forEach(function (el) { splitWords(el); observe(el); });
    $$('.hero-chars').forEach(splitChars);
    var fw = $('[data-ftr-word]');
    if (fw) { splitChars(fw); observe(fw); }
    $$('[data-reveal]').forEach(observe);
    clipPending = $$('.reveal-img');
    if (RM) clipPending.forEach(function (el) { el.classList.add('in'); });

    measure();
    window.addEventListener('resize', function () { measure(); if (lenis) lenis.resize(); });
    if ('fonts' in document) document.fonts.ready.then(function () { measure(); });
    window.addEventListener('load', function () { measure(); });

    // входная анимация первого экрана — сразу, без прелоадера
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('is-loaded'); }); });
    requestAnimationFrame(frame);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  initLenis();
  init();
})();
