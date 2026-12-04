/* Общие данные сайта и админки «Фарфор».
   Демо без сервера: всё хранится в localStorage браузера.
   Для реального клиента заменить Store на запросы к API / отправку в Telegram. */
(function (w) {
    "use strict";

    var DEFAULTS = {
        settings: {
            clinic: "Фарфор",
            city: "Волгоград",
            address: "пр. Ленина, 54",
            addressNote: "вход со двора, 2 этаж · бесплатная парковка",
            phone: "+7 (8442) 50-50-50",
            hours: [
                ["Понедельник — пятница", "09:00 — 21:00"],
                ["Суббота", "09:00 — 17:00"],
                ["Воскресенье", "09:00 — 15:00"],
            ],
            telegram: "", // ссылка на бота записи, например https://t.me/имя_бота
            rating: "4,9",
            reviews: "600+",
            lat: 48.7076,
            lon: 44.5163,
        },
        categories: [
            {
                id: "diag",
                name: "Диагностика",
                desc: "Осмотр, снимки и КТ прямо в клинике. Первая консультация с планом лечения и сметой — бесплатно.",
                img: "img/svc-xray.webp",
                items: [
                    {
                        id: "consult",
                        name: "Консультация и план лечения",
                        price: 0,
                    },
                    {
                        id: "ct",
                        name: "Компьютерная томография (КТ)",
                        price: 2500,
                    },
                    { id: "opg", name: "Панорамный снимок", price: 900 },
                ],
            },
            {
                id: "therapy",
                name: "Лечение зубов",
                desc: "Кариес и каналы под микроскопом. Сохраняем свой зуб везде, где это возможно.",
                img: "img/svc-therapy.webp",
                items: [
                    {
                        id: "caries",
                        name: "Лечение кариеса под микроскопом",
                        price: 5500,
                    },
                    {
                        id: "canal",
                        name: "Лечение каналов, 1 канал",
                        price: 7000,
                    },
                    {
                        id: "restor",
                        name: "Художественная реставрация",
                        price: 9500,
                    },
                ],
            },
            {
                id: "hygiene",
                name: "Гигиена и отбеливание",
                desc: "Air Flow, полировка и отбеливание ZOOM 4 — и понятные советы, как сохранить результат.",
                img: "img/svc-hygiene.webp",
                items: [
                    {
                        id: "clean",
                        name: "Профессиональная гигиена Air Flow",
                        price: 5900,
                    },
                    { id: "whiten", name: "Отбеливание ZOOM 4", price: 24000 },
                ],
            },
            {
                id: "implant",
                name: "Имплантация",
                desc: "Возвращаем зуб, который не спасти иначе. Корейские и швейцарские системы, установка по 3D-шаблону.",
                img: "img/svc-implant.webp",
                items: [
                    {
                        id: "impl-osstem",
                        name: "Имплантат Osstem, Корея",
                        price: 32000,
                    },
                    {
                        id: "impl-straumann",
                        name: "Имплантат Straumann, Швейцария",
                        price: 58000,
                    },
                    {
                        id: "allon4",
                        name: "All-on-4 — зубы за один день",
                        price: 290000,
                    },
                ],
            },
            {
                id: "prosth",
                name: "Виниры и коронки",
                desc: "Керамика E.max и цирконий. Сначала примеряете будущую улыбку на макете — потом решаете.",
                img: "img/svc-aesthetic.webp",
                items: [
                    {
                        id: "veneer",
                        name: "Керамический винир E.max",
                        price: 38000,
                    },
                    {
                        id: "crown-zr",
                        name: "Коронка из диоксида циркония",
                        price: 27000,
                    },
                ],
            },
            {
                id: "ortho",
                name: "Ортодонтия",
                desc: "Элайнеры и брекеты. Прозрачные капы не видно ни на фото, ни в разговоре.",
                img: "img/svc-aligners.webp",
                items: [
                    {
                        id: "aligners",
                        name: "Элайнеры, полный курс",
                        price: 180000,
                    },
                    {
                        id: "braces",
                        name: "Брекет-система, одна челюсть",
                        price: 65000,
                    },
                ],
            },
            {
                id: "surgery",
                name: "Хирургия",
                desc: "Удаление, в том числе зубов мудрости, и костная пластика. Под седацией — если страшно.",
                img: "img/svc-surgery.webp",
                items: [
                    { id: "extract", name: "Удаление зуба", price: 3500 },
                    {
                        id: "wisdom",
                        name: "Удаление зуба мудрости",
                        price: 8500,
                    },
                    { id: "sinus", name: "Синус-лифтинг", price: 45000 },
                ],
            },
        ],
        doctors: [
            {
                id: "d1",
                name: "Елена Морозова",
                role: "Терапевт, эстетическая реставрация",
                exp: 12,
                img: "img/dr-1.webp",
                visible: true,
            },
            {
                id: "d2",
                name: "Артём Белов",
                role: "Хирург-имплантолог",
                exp: 15,
                img: "img/dr-2.webp",
                visible: true,
            },
            {
                id: "d3",
                name: "Анна Соколова",
                role: "Ортодонт, элайнеры",
                exp: 9,
                img: "img/dr-3.webp",
                visible: true,
            },
            {
                id: "d4",
                name: "Дмитрий Волков",
                role: "Ортопед, коронки и виниры",
                exp: 11,
                img: "img/dr-4.webp",
                visible: true,
            },
        ],
    };

    var PREFIX = "farfor:v1:";
    function read(key, fallback) {
        try {
            var raw = localStorage.getItem(PREFIX + key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }
    function write(key, value) {
        try {
            localStorage.setItem(PREFIX + key, JSON.stringify(value));
            return true;
        } catch (e) {
            return false; /* приватный режим или нет места */
        }
    }
    function clone(o) {
        return JSON.parse(JSON.stringify(o));
    }

    var nf = new Intl.NumberFormat("ru-RU");

    var Store = {
        PREFIX: PREFIX,
        defaults: DEFAULTS,

        settings: function () {
            return Object.assign(
                clone(DEFAULTS.settings),
                read("settings", {}),
            );
        },
        saveSettings: function (s) {
            write("settings", s);
        },

        categories: function () {
            var saved = read("categories", null);
            if (!saved) return clone(DEFAULTS.categories);
            // у сохранённых в админке категорий могло не быть описания — берём исходное
            saved.forEach(function (c) {
                var d = DEFAULTS.categories.filter(function (x) {
                    return x.id === c.id;
                })[0];
                if (d && !c.desc) c.desc = d.desc;
                if (d && !c.img) c.img = d.img;
            });
            return saved;
        },
        saveCategories: function (c) {
            write("categories", c);
        },

        doctors: function () {
            return read("doctors", null) || clone(DEFAULTS.doctors);
        },
        saveDoctors: function (d) {
            return write("doctors", d);
        },

        requests: function () {
            return read("requests", []);
        },
        saveRequests: function (r) {
            write("requests", r);
        },
        addRequest: function (r) {
            var all = Store.requests();
            var item = Object.assign(
                {
                    id:
                        Date.now().toString(36) +
                        Math.random().toString(36).slice(2, 6),
                    created: new Date().toISOString(),
                    status: "new",
                },
                r,
            );
            all.unshift(item);
            Store.saveRequests(all);
            return item;
        },

        findPrice: function (id) {
            var cats = Store.categories();
            for (var i = 0; i < cats.length; i++) {
                for (var j = 0; j < cats[i].items.length; j++) {
                    if (cats[i].items[j].id === id) return cats[i].items[j];
                }
            }
            return null;
        },
        money: function (n) {
            return nf.format(n) + " ₽";
        },
        priceLabel: function (item) {
            if (!item) return "";
            return +item.price === 0
                ? "бесплатно"
                : "от " + Store.money(+item.price);
        },
        telHref: function (phone) {
            return "tel:" + String(phone).replace(/[^\d+]/g, "");
        },

        resetAll: function () {
            ["settings", "categories", "doctors", "requests"].forEach(
                function (k) {
                    try {
                        localStorage.removeItem(PREFIX + k);
                    } catch (e) {
                        /* ignore */
                    }
                },
            );
        },
    };

    w.Farfor = Store;
})(window);
