# Статья «Задания для подготовки к школе: 7 распечатанных упражнений»

> Рабочая заметка по правилам `docs/DAILY-BLOG-PROMPT.md`.
> Дата: 2026-12-06 (Europe/Moscow).

## Ключевое слово

- Ключ: `задания для подготовки к школе распечатать`, частотность **2578** (коридор 2000–3000).
- Источник: сохранённая выгрузка `F:\school-landing\ключи нью\подготовка к школе.xlsx` (период 07.06.2026–07.07.2026, все регионы, все устройства) — **сохранённая выгрузка, а не свежий замер**.
- Намерение «конкретные печатные упражнения» не покрыто: сверены все 26 slug — есть план на 4 недели (`kak-podgotovit-rebenka-k-shkole-doma`), чек-лист умений (`podgotovka-k-shkole-chto-dolzhen-umet`), игры (`razvivayushchie-igry-dlya-podgotovki-k-shkole`).
- xlsx **нельзя коммитить**.

## Параметры статьи

- slug: `zadaniya-dlya-podgotovki-k-shkole-raspechatat` (короткий, в стиле соседей; уникальность проверена — 27-я статья).
- title: «Задания для подготовки к школе: 7 распечатанных упражнений».
- date: `2026-12-06` (за эту дату статьи нет; правило ≤1 статьи на дату соблюдено).
- category (в обеих картах): `Подготовка к школе`; gradient `from-[#246BFD] via-[#7257E8] to-[#F05A87]` (как у двух соседних).
- cover: `{ emoji: "📄", theme: "blue", image: "/images/blog/school-tasks-cover.svg", 1536×1024 }`.
- body: лид → h2 «Каким должен быть распечатанный лист» → 2 p → **image school-tasks-sheet.svg (label «Схема»)** → callout tip → 7×(h2 «Задание N» + 2 p: описание с примерами/ответами + «Упростить/Усложнить») → **image school-tasks-week.svg (label «План»)** → callout secret → h2 «Как заниматься…» + list (9 пунктов) → p заключение → sources (4 ссылки: 3 внутр. + лендинг).
  - Задания: 1 Счёт — 10 примеров до 10; 2 Письмо — слово в клетках (7 мм); 3 Чтение — слово из слогов; 4 Внимание — найди 5 отличий; 5 Логика — продолжи ряд; 6 Речь — расскажи по картинке; 7 Работа со строкой — клетка (3;4) и буква «О».
- faq: 5 вопросов.
- relatedSlugs: `["podgotovka-k-shkole", "mental-arithmetic"]` (оба в `relatedGradients` шаблона).
- cta: → `/podgotovka-k-shkole` (лендинг существует: `app/podgotovka-k-shkole/`), tone `orange`.

## Что изменено

1. `data/blog.js` — статья вставлена **самой первой** в `blogPosts` (всего статей: 27).
2. `app/blog/page.jsx` — slug добавлен в `postMeta`.
3. `app/blog/[slug]/page.jsx` — slug добавлен в `editorialMeta`.
4. Новые SVG в `public/images/blog/`: `school-tasks-cover.svg` (1536×1024, цифра 7 + 6 направлений), `school-tasks-sheet.svg` (1440×810, «Что печатать в каждом направлении»), `school-tasks-week.svg` (1440×810, неделя 7 дней). Конвенции как у `age8-*.svg`: `role="img"`, `<title>`+`<desc>`, Arial, светлый градиент, белые карточки, чернильный `#07152F`, акценты `#246BFD/#7257E8/#F05A87`, без эмодзи.

## Проверено

- Объём: node-скрипт (токены букв/цифр) — тело 1666 слов (включая callout/alt/капшоны/источники; ядро p+h2+list = 1440), faq 333, всего 1999 — в коридоре 1500–2000.
- `npm run build` — успешно, 65 страниц; `/blog/zadaniya-dlya-podgotovki-k-shkole-raspechatat` в списке SSG.
- `git diff --check` — чисто (CRLF-предупреждения только по чужим WIP-файлам, не трогали).
- Локально на :3000: статья 200, обе инфографики в теле, 3 SVG 200, /blog — статья первая, sitemap содержит URL (znayton.ru), JSON-LD BlogPosting/FAQPage/BreadcrumbList, OG-image с доменом znayton.ru.
- Canonical отсутствует осознанно (`SITE_MOVE=1`, склейка зеркал Яндекса, `lib/seo.ts`) — не чинить.
- SEO генерирует шаблон `app/blog/[slug]/page.jsx` из полей статьи: meta title/desc, OG+Twitter, JSON-LD BlogPosting/FAQPage/BreadcrumbList, sitemap, robots.

## Локальное превью (если сервер не запущен)

1. Порт: `netstat -ano | findstr :3000`.
2. Запуск из `F:/school-landing/school-next`: `nohup npm run dev > /tmp/next-dev.log 2>&1 &`.
3. Открыть: `http://localhost:3000/blog/zadaniya-dlya-podgotovki-k-shkole-raspechatat` и `http://localhost:3000/blog`.

## Статус

- Сборка: OK (2026-12-06, 65 страниц, статья в SSG).
- Локальная проверка :3000: OK (200, инфографики, SVG, sitemap, JSON-LD).
- Коммит: точечный (6 файлов статьи + заметка), не через `publish-site.ps1` — скрипт сделал бы `git add -- school-next` и забрал бы чужой незавершённый speed-reading WIP (untracked `private/`, `app/speed-reading-pilot/review/` и др.).
- Публикация: завершена 2026-12-06.
  - Инцидент: коммит владельца `a78ccf9` (17:30 МСК) перезаписал `data/blog.js` целиком — удалены статья, 3 SVG, строки slug в двух картах и эта заметка; чужой экспорт затёр деплой, на prod был 404.
  - Восстановление: точечный коммит `b815f79` поверх `b38d32d` (чужие коммиты не откатывались; 7 файлов, 466 insertions — идентично первому коммиту `7c9cf61`).
  - Subtree split: `f328576`; push `razumeyka-export -> main` (935e62e..f328576).
  - Деплой: `bash /var/www/razumeyka/deploy/update.sh` — ✅ без простоя, BUILD_ID `V5Iy7iRSfLVyG6FZUcOMO`.
  - Live znayton.ru: статья 200, /blog — статья в списке, 3 SVG 200, sitemap содержит URL, JSON-LD BlogPosting/FAQPage/BreadcrumbList.
- Переобход: `recrawlQueued=false` (отправка на переобход — отдельный процесс; индексация не гарантируется).
