/* Фарфор — демо-панель клиники.
   ВНИМАНИЕ: вход и данные здесь только для демонстрации (всё в localStorage браузера).
   Для реального клиента нужен сервер: авторизация, база заявок, уведомления в Telegram. */
(function () {
  'use strict';

  var S = window.Farfor;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var DEMO_LOGIN = 'admin', DEMO_PASS = 'farfor';
  var AUTH_KEY = 'farfor:auth';

  var STATUSES = [
    ['new', 'Новая'], ['confirmed', 'Подтверждена'], ['done', 'Пришёл'], ['canceled', 'Отменена']
  ];
  var statusName = function (id) { return (STATUSES.filter(function (s) { return s[0] === id; })[0] || ['', id])[1]; };

  /* ---------------- вход ---------------- */
  var loginEl = $('[data-login]'), appEl = $('[data-app]');
  function isAuthed() { try { return sessionStorage.getItem(AUTH_KEY) === '1'; } catch (e) { return false; } }
  function showApp() { loginEl.hidden = true; appEl.hidden = false; route(); }
  function showLogin() { appEl.hidden = true; loginEl.hidden = false; $('[name="login"]', loginEl).focus(); }

  $('[data-login-form]').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.currentTarget;
    if (f.login.value.trim() === DEMO_LOGIN && f.password.value === DEMO_PASS) {
      try { sessionStorage.setItem(AUTH_KEY, '1'); } catch (err) { /* ignore */ }
      showApp();
    } else {
      $('[data-login-err]').textContent = 'Неверный логин или пароль';
      f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    }
  });
  $('[data-logout]').addEventListener('click', function () {
    try { sessionStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ }
    showLogin();
  });

  /* ---------------- навигация ---------------- */
  var VIEWS = ['requests', 'prices', 'doctors', 'settings'];
  var current = null;
  function route() {
    var v = location.hash.slice(1);
    if (VIEWS.indexOf(v) === -1) v = 'requests';
    if (dirty && current && v !== current) {
      if (!confirm('Есть несохранённые изменения. Уйти без сохранения?')) { history.replaceState(null, '', '#' + current); return; }
      discard();
    }
    if (v !== current) draft = null;   // черновик принадлежит только своему разделу
    current = v;
    $$('[data-view]').forEach(function (el) { el.hidden = el.dataset.view !== v; });
    $$('[data-view-link]').forEach(function (a) { a.classList.toggle('on', a.dataset.viewLink === v); });
    ({ requests: renderRequests, prices: renderPrices, doctors: renderDoctors, settings: renderSettings })[v]();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () { if (isAuthed()) route(); });

  /* ---------------- черновик и сохранение ---------------- */
  var dirty = false, draft = null;
  var savebar = $('[data-savebar]');
  function markDirty() { dirty = true; savebar.classList.add('show'); }
  function clean() { dirty = false; savebar.classList.remove('show'); }
  function discard() { clean(); draft = null; }

  $('[data-cancel]').addEventListener('click', function () { discard(); route(); });
  $('[data-save]').addEventListener('click', function () {
    if (current === 'prices') { S.saveCategories(normalizeCats(draft)); toast('Цены сохранены — на сайте уже новые'); }
    if (current === 'doctors') {
      var docs = draft.filter(function (d) { return String(d.name || '').trim(); })
        .map(function (d) { return Object.assign({}, d, { name: d.name.trim(), role: String(d.role || '').trim() }); });
      if (!S.saveDoctors(docs)) { toast('Не сохранилось: слишком много фото для демо-хранилища браузера'); return; }
      toast(docs.length < draft.length ? 'Врачи сохранены (пустые карточки без имени убраны)' : 'Врачи сохранены');
    }
    if (current === 'settings') { S.saveSettings(draft); toast('Контакты обновлены на сайте'); }
    discard(); route();
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  $$('[data-reset]').forEach(function (b) {
    b.addEventListener('click', function () {
      var what = b.dataset.reset;
      if (!confirm('Вернуть исходные данные? Ваши правки будут удалены.')) return;
      if (what === 'categories') S.saveCategories(JSON.parse(JSON.stringify(S.defaults.categories)));
      if (what === 'doctors') S.saveDoctors(JSON.parse(JSON.stringify(S.defaults.doctors)));
      discard(); route(); toast('Исходные данные восстановлены');
    });
  });
  $('[data-reset-all]').addEventListener('click', function () {
    if (!confirm('Удалить все заявки и вернуть исходные цены, врачей и контакты?')) return;
    S.resetAll(); discard(); route(); updateBadge(); toast('Демо-данные сброшены');
  });

  /* ---------------- заявки ---------------- */
  var filter = 'all', query = '', known = {};
  var dfTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
  var dfDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
  function fmtDate(iso) {
    var d = new Date(iso), now = new Date();
    var day = d.toDateString() === now.toDateString() ? 'Сегодня'
      : new Date(now - 864e5).toDateString() === d.toDateString() ? 'Вчера' : dfDate.format(d).replace('.', '');
    return day + ', ' + dfTime.format(d);
  }

  function renderRequests(freshIds) {
    var all = S.requests();
    all.forEach(function (r) { known[r.id] = true; });
    var now = Date.now(), today = new Date().toDateString();
    var cnt = { all: all.length };
    STATUSES.forEach(function (s) { cnt[s[0]] = 0; });
    all.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });

    $('[data-tiles]').innerHTML = [
      ['tile--accent', cnt.new, 'новых — перезвонить'],
      ['', all.filter(function (r) { return new Date(r.created).toDateString() === today; }).length, 'за сегодня'],
      ['', all.filter(function (r) { return now - new Date(r.created) < 7 * 864e5; }).length, 'за 7 дней'],
      ['', all.length, 'всего заявок']
    ].map(function (t) { return '<div class="tile ' + t[0] + '"><b>' + t[1] + '</b><span>' + t[2] + '</span></div>'; }).join('');

    $('[data-filters]').innerHTML = [['all', 'Все']].concat(STATUSES).map(function (s) {
      return '<button type="button" data-f="' + s[0] + '" class="' + (filter === s[0] ? 'on' : '') + '">' + s[1] + '<i>' + (cnt[s[0]] || 0) + '</i></button>';
    }).join('');

    var q = query.toLowerCase(), qd = query.replace(/\D/g, '');
    var list = all.filter(function (r) {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return r.name.toLowerCase().indexOf(q) !== -1 || (qd && r.phone.replace(/\D/g, '').indexOf(qd) !== -1);
    });

    $('[data-rows]').innerHTML = list.map(function (r) {
      var opts = STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === r.status ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('');
      return '<tr data-id="' + esc(r.id) + '"' + (freshIds && freshIds.indexOf(r.id) !== -1 ? ' class="fresh"' : '') + '>' +
        '<td class="td-date">' + fmtDate(r.created) + '</td>' +
        '<td class="td-name"><b>' + esc(r.name) + '</b><small>' + esc(r.source || 'Сайт') + '</small></td>' +
        '<td class="td-phone"><a href="' + S.telHref(r.phone) + '">' + esc(r.phone) + '</a></td>' +
        '<td data-l="Услуга">' + esc(r.service || '—') + '</td>' +
        '<td data-l="Врач">' + esc(r.doctor || 'Любой') + '</td>' +
        '<td data-l="Время">' + esc(r.time || '—') + '</td>' +
        '<td class="td-status"><select class="status" data-s="' + esc(r.status) + '" aria-label="Статус заявки">' + opts + '</select></td>' +
        '<td class="td-del"><button class="icon-btn" type="button" data-del aria-label="Удалить заявку"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></td>' +
        '</tr>';
    }).join('');
    $('[data-empty]').hidden = list.length > 0;
    $('.table thead').hidden = list.length === 0;
    updateBadge(cnt.new);
  }

  function updateBadge(n) {
    if (n === undefined) n = S.requests().filter(function (r) { return r.status === 'new'; }).length;
    var b = $('[data-new-badge]');
    b.textContent = n; b.hidden = !n;
    document.title = (n ? '(' + n + ') ' : '') + 'Фарфор — панель клиники';
  }

  $('[data-filters]').addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f; renderRequests();
  });
  $('[data-search]').addEventListener('input', function (e) { query = e.target.value.trim(); renderRequests(); });
  $('[data-rows]').addEventListener('change', function (e) {
    if (!e.target.matches('.status')) return;
    var id = e.target.closest('tr').dataset.id;
    var all = S.requests();
    all.forEach(function (r) { if (r.id === id) r.status = e.target.value; });
    S.saveRequests(all);
    toast('Статус: ' + statusName(e.target.value));
    renderRequests();
  });
  $('[data-rows]').addEventListener('click', function (e) {
    if (!e.target.closest('[data-del]')) return;
    var id = e.target.closest('tr').dataset.id;
    if (!confirm('Удалить заявку?')) return;
    S.saveRequests(S.requests().filter(function (r) { return r.id !== id; }));
    renderRequests(); toast('Заявка удалена');
  });

  $('[data-seed]').addEventListener('click', function () {
    var people = [
      ['Ирина Белова', '+7 (917) 334-12-08', 'Имплантация', 'Артём Белов', 'Утро', 'new', 0.2],
      ['Сергей Миронов', '+7 (927) 501-77-43', 'Лечение зубов', 'Любой', 'Как можно скорее', 'new', 1.5],
      ['Алина Кравец', '+7 (961) 080-55-19', 'Виниры и коронки', 'Дмитрий Волков', 'Вечер', 'confirmed', 5],
      ['Павел Орлов', '+7 (904) 772-90-31', 'Нужна консультация', 'Любой', 'День', 'confirmed', 26],
      ['Ксения Лаптева', '+7 (988) 213-46-60', 'Ортодонтия', 'Анна Соколова', 'Утро', 'done', 50],
      ['Максим Гуров', '+7 (937) 645-02-87', 'Гигиена и отбеливание', 'Елена Морозова', 'Вечер', 'canceled', 74]
    ];
    var all = S.requests();
    people.forEach(function (p, i) {
      all.push({
        id: 'demo' + Date.now().toString(36) + i, created: new Date(Date.now() - p[6] * 3600e3).toISOString(),
        name: p[0], phone: p[1], service: p[2], doctor: p[3], time: p[4], status: p[5],
        source: i % 3 === 1 ? 'Telegram-бот' : 'Сайт'
      });
    });
    all.sort(function (a, b) { return new Date(b.created) - new Date(a.created); });
    S.saveRequests(all); renderRequests(); toast('Добавлено 6 тестовых заявок');
  });

  $('[data-export]').addEventListener('click', function () {
    var rows = [['Дата', 'Пациент', 'Телефон', 'Услуга', 'Врач', 'Время', 'Источник', 'Статус']].concat(
      S.requests().map(function (r) {
        return [new Date(r.created).toLocaleString('ru-RU'), r.name, r.phone, r.service, r.doctor, r.time, r.source || 'Сайт', statusName(r.status)];
      }));
    var csv = '﻿' + rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(';');
    }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'zayavki-farfor-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // новая заявка с сайта в соседней вкладке — показываем сразу
  window.addEventListener('storage', function (e) {
    if (!isAuthed() || !e.key || e.key.indexOf(S.PREFIX + 'requests') !== 0) return;
    var fresh = S.requests().filter(function (r) { return !known[r.id]; });
    fresh.forEach(function (r) { toast('Новая заявка: ' + r.name + ' · ' + (r.service || '')); });
    if (current === 'requests') renderRequests(fresh.map(function (r) { return r.id; }));
    else { fresh.forEach(function (r) { known[r.id] = true; }); updateBadge(); }
  });

  /* ---------------- цены ---------------- */
  function renderPrices() {
    if (!draft) draft = S.categories();
    $('[data-cats]').innerHTML = draft.map(function (c, ci) {
      return '<div class="cat" data-ci="' + ci + '">' +
        '<div class="cat-head"><span class="cat-num">' + String(ci + 1).padStart(2, '0') + '</span>' +
        '<input class="cat-name" data-k="cat" value="' + esc(c.name) + '" aria-label="Название категории"></div>' +
        '<div class="items">' + c.items.map(function (it, ii) {
          return '<div class="item" data-ii="' + ii + '">' +
            '<input class="cell-in" data-k="name" value="' + esc(it.name) + '" aria-label="Услуга">' +
            '<label class="price-in"><input class="cell-in" data-k="price" type="number" min="0" step="100" inputmode="numeric" value="' + (+it.price) + '" aria-label="Цена, рублей"></label>' +
            '<button class="icon-btn" type="button" data-del-item aria-label="Удалить услугу"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
        }).join('') + '</div>' +
        '<button class="add-item" type="button" data-add-item>+ Добавить услугу</button></div>';
    }).join('');
  }
  function normalizeCats(cats) {
    return cats.map(function (c) {
      return Object.assign({}, c, { items: c.items.filter(function (it) { return it.name.trim(); }).map(function (it) {
        return Object.assign({}, it, { name: it.name.trim(), price: Math.max(0, Math.round(+it.price || 0)) });
      }) });
    });
  }
  var cats = $('[data-cats]');
  cats.addEventListener('input', function (e) {
    var t = e.target, cat = t.closest('[data-ci]'); if (!cat) return;
    var c = draft[+cat.dataset.ci];
    if (t.dataset.k === 'cat') c.name = t.value;
    else {
      var it = c.items[+t.closest('[data-ii]').dataset.ii];
      it[t.dataset.k] = t.value;
    }
    markDirty();
  });
  cats.addEventListener('click', function (e) {
    var cat = e.target.closest('[data-ci]'); if (!cat) return;
    var c = draft[+cat.dataset.ci];
    if (e.target.closest('[data-add-item]')) {
      c.items.push({ id: c.id + '-' + Date.now().toString(36), name: '', price: 0 });
      renderPrices(); markDirty();
      var inputs = $$('[data-ci="' + cat.dataset.ci + '"] [data-k="name"]');
      inputs[inputs.length - 1].focus();
    }
    if (e.target.closest('[data-del-item]')) {
      c.items.splice(+e.target.closest('[data-ii]').dataset.ii, 1);
      renderPrices(); markDirty();
    }
  });

  /* ---------------- врачи ---------------- */
  function renderDoctors() {
    if (!draft) draft = S.doctors();
    $('[data-docs]').innerHTML = draft.map(function (d, i) {
      return '<div class="doc' + (d.visible === false ? ' off' : '') + '" data-di="' + i + '">' +
        '<div class="doc-ph">' + (d.img ? '<img src="' + esc(d.img) + '" alt="">' : '<span class="doc-none">Нет фото</span>') +
        '<button class="icon-btn doc-del" type="button" data-del-doc aria-label="Удалить врача"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>' +
        '<label class="doc-photo">' + (d.img ? 'Заменить фото' : 'Загрузить фото') + '<input type="file" accept="image/*" data-photo></label></div>' +
        '<label class="inp"><span>Имя</span><input data-k="name" value="' + esc(d.name) + '" placeholder="Имя и фамилия"></label>' +
        '<label class="inp"><span>Специализация</span><input data-k="role" value="' + esc(d.role) + '" placeholder="Например, терапевт"></label>' +
        '<div class="doc-row"><label class="inp"><span>Стаж, лет</span><input data-k="exp" type="number" min="0" max="60" value="' + (+d.exp) + '"></label>' +
        '<label class="switch"><input type="checkbox" data-k="visible"' + (d.visible === false ? '' : ' checked') + '><i></i>На сайте</label></div></div>';
    }).join('');
  }
  var docsEl = $('[data-docs]');
  docsEl.addEventListener('input', function (e) {
    var t = e.target, card = t.closest('[data-di]'); if (!card || !t.dataset.k) return;
    var d = draft[+card.dataset.di];
    if (t.dataset.k === 'visible') { d.visible = t.checked; card.classList.toggle('off', !t.checked); }
    else if (t.dataset.k === 'exp') d.exp = Math.max(0, +t.value || 0);
    else d[t.dataset.k] = t.value;
    markDirty();
  });
  $('[data-add-doc]').addEventListener('click', function () {
    if (!draft) draft = S.doctors();
    draft.push({ id: 'd' + Date.now().toString(36), name: '', role: '', exp: 0, img: '', visible: true });
    renderDoctors(); markDirty();
    var names = $$('[data-k="name"]', docsEl);
    var last = names[names.length - 1];
    last.focus({ preventScroll: true });
    last.closest('.doc').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  docsEl.addEventListener('click', function (e) {
    var del = e.target.closest('[data-del-doc]');
    if (del) {
      var i = +del.closest('[data-di]').dataset.di;
      if (!confirm('Удалить врача «' + (draft[i].name || 'без имени') + '»?')) return;
      draft.splice(i, 1);
      renderDoctors(); markDirty();
    }
  });
  // фото уменьшаем до 640 px и храним как JPEG — иначе localStorage быстро переполнится
  docsEl.addEventListener('change', function (e) {
    var t = e.target;
    if (!t.matches('[data-photo]') || !t.files || !t.files[0]) return;
    var i = +t.closest('[data-di]').dataset.di;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, 640 / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        draft[i].img = c.toDataURL('image/jpeg', 0.84);
        renderDoctors(); markDirty();
      };
      img.onerror = function () { toast('Не удалось прочитать картинку'); };
      img.src = reader.result;
    };
    reader.readAsDataURL(t.files[0]);
  });

  /* ---------------- настройки ---------------- */
  var FIELDS = [
    ['phone', 'Телефон', 'tel', ''],
    ['telegram', 'Ссылка на Telegram-бота', 'url', 'Например, https://t.me/имя_бота. Пусто — кнопки Telegram на сайте скрыты.'],
    ['city', 'Город', 'text', ''],
    ['address', 'Адрес', 'text', ''],
    ['addressNote', 'Как пройти', 'text', '', 'full']
  ];
  function renderSettings() {
    if (!draft) draft = S.settings();
    var f = $('[data-settings]');
    f.innerHTML = FIELDS.map(function (x) {
      return '<label class="inp ' + (x[4] || '') + '"><span>' + x[1] + '</span><input name="' + x[0] + '" type="' + x[2] + '" value="' + esc(draft[x[0]] || '') + '">' +
        (x[3] ? '<span class="hint">' + x[3] + '</span>' : '') + '</label>';
    }).join('') +
      '<p class="settings-sub">Часы работы</p>' +
      draft.hours.map(function (h, i) {
        return '<label class="inp"><span>Дни</span><input data-h="' + i + '" data-hk="0" value="' + esc(h[0]) + '"></label>' +
          '<label class="inp"><span>Время</span><input data-h="' + i + '" data-hk="1" value="' + esc(h[1]) + '"></label>';
      }).join('');
  }
  $('[data-settings]').addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.h !== undefined) draft.hours[+t.dataset.h][+t.dataset.hk] = t.value;
    else if (t.name) draft[t.name] = t.value.trim();
    markDirty();
  });
  $('[data-settings]').addEventListener('submit', function (e) { e.preventDefault(); });

  /* ---------------- утилиты ---------------- */
  function toast(text) {
    var box = $('[data-toasts]');
    var t = document.createElement('div');
    t.className = 'toast'; t.textContent = text;
    box.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 3200);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  if (isAuthed()) showApp(); else showLogin();
})();
