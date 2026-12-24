# Блог alliumgroup.eu/blog/ — как добавить статью

Раздел блога состоит из страницы-списка `blog/index.html` и статей `blog/<slug>/index.html`. Шаблон статьи лежит в `blog/_template/index.html`: он закрыт от индексации (`noindex`) и не включён в `sitemap.xml`. На живом сайте шаблон не отдаётся вовсе (GitHub Pages не публикует папки с подчёркиванием), поэтому проверять его можно только локально. Статьи на английском, сборки нет: каждая статья — обычный HTML-файл.

## Правила владельцев (действуют и для статей)
- Без цен (только «On request»), без GMP, без кофеина, CBD и энергетических паучей, без спорных крепостей GARANT.
- Сертификаты и разрешения только те, что уже есть на сайте: ISO 9001:2015, лицензия 11L-7G, EU Tobacco Track & Trace.
- Без адреса завода и города, без имён владельцев. Единственное контактное лицо: Andrei Gellart, Head of Business Development.
- Без обещаний по срокам ответа, без отзывов, цитат клиентов и названий магазинов, без цифр, которых нет на сайте (кроме согласованных Андреем).
- Фото только реального производства KORDULA. Улучшенные версии реальных фото — только с подтверждения Андрея. Не копировать тексты с других сайтов.

## Правила для ИИ-поиска (ChatGPT, Gemini, Perplexity, Google AI Overviews)
- Статья начинается с абзаца-ответа (`<p class="lead">`) на главный вопрос в 2–3 предложениях: ИИ чаще всего цитирует именно его.
- В каждой статье есть раздел «Frequently asked questions» (`h2#faq`, вопросы `h3` + ответ `p`) и такой же JSON-LD `FAQPage` в `<head>`, ответы дословно как в тексте.
- Цифры и факты пишутся явно и одинаково везде (MOQ 11,760 cans, 4–5 weeks и т.д.), без «около»/«примерно», если на сайте указано точно.
- Новую статью добавить в раздел «Guides» файла `llms.txt` в корне сайта (одна строка: ссылка и короткое описание).
- `publisher` в `BlogPosting` всегда ссылается на `"@id": "https://alliumgroup.eu/#org"`.

## Шаги
1. **Скопировать шаблон.** `cp -r blog/_template blog/<slug>` — slug латиницей, через дефис, по ключевому запросу (например `how-nicotine-pouches-are-made`).
2. **Head.** В копии заменить:
   - `<title>` (≤ 60 знаков) и `meta description` (≤ 155), они же в `og:title/og:description/twitter:*`;
   - `canonical`, `og:url` → `https://alliumgroup.eu/blog/<slug>/`;
   - `og:image`, `twitter:image`, `og:image:width/height` → обложка статьи (или `https://alliumgroup.eu/assets/og-image.jpg` 1200×630, если обложки нет);
   - `article:published_time`, `article:modified_time` (формат `YYYY-MM-DD`);
   - **удалить** строку `<meta name="robots" content="noindex, nofollow">` и поставить `<meta name="robots" content="index, follow">`.
3. **JSON-LD.** В блоке `BlogPosting` заменить `@id`, `mainEntityOfPage.@id`, `headline` (= H1), `description`, `image` (url, width, height), `datePublished`, `dateModified`, `wordCount`, `articleSection`. В `BreadcrumbList` заменить третий элемент (`name` = H1, `item` = URL статьи). Автор и publisher не менять. Проверить, что JSON валиден (например `python3 -c "import json,re,sys;[json.loads(m) for m in re.findall(r'ld\+json\">(.*?)</script>', open(sys.argv[1]).read(), re.S)]" blog/<slug>/index.html`).
4. **Шапка статьи.** Хлебные крошки (последний элемент = H1), `<h1>`, строка под ним: дата публикации (`<time datetime>` + текст «18 December 2026») и «N min read» (слов ÷ 200, округлить вверх). Если статью обновляли, раскомментировать фрагмент «Updated …» и поменять `dateModified` в JSON-LD и `article:modified_time`.
5. **Обложка (необязательна).** WebP в двух размерах (`имя.webp` до 1600 px и `имя-800.webp`) в `assets/photos/`, SEO-имя `kordula-...`, английский `alt`, `width`/`height`, `srcset`, подпись `figcaption`. Обложка грузится с `loading="eager"`, все остальные фото в статье — `loading="lazy"`. Если обложки нет, удалить весь `<div class="wrap">` с `figure.post-cover`.
6. **Тело статьи** внутри `<article class="post-body">`. Доступны: `h2` (якоря и блок Contents собираются автоматически, если H2 три и больше), `h3`, абзацы, `ul`/`ol`, таблица внутри `<div class="tbl-wrap">`, `blockquote` (с необязательным `cite`), врезка `<div class="takeaway"><span class="mono">Key takeaway</span><p>…</p></div>`, фото `<figure class="ph">…</figure>`. Ссылки на страницы сайта пишутся от корня статьи: `../../kordula/`. Ширина текста ~70 знаков, абзацы короткие.
7. **CTA.** В кнопке «Request a Quote» заменить `from=blog-how-nicotine-pouches-are-made` на `from=blog-<slug>`.
8. **Related articles.** 2–3 карточки других опубликованных статей (заголовок, 1–2 строки, дата, время чтения, ссылка `../<other-slug>/`). Блок «On the site» можно оставить как есть или подобрать страницы под тему.
9. **Карточка на /blog/.** В `blog/index.html` внутри `<div class="posts">` добавить карточку статьи **первой** (новые сверху): картинка (800-версия с `srcset`, `loading="lazy"`), заголовок-ссылка `./<slug>/`, 1–2 строки описания, дата, время чтения. При публикации первой статьи удалить карточку-образец, которая ведёт на `./_template/`. В JSON-LD `Blog` на этой странице добавить статью в массив `blogPost` (headline, url, datePublished, dateModified, image).
10. **sitemap.xml.** Добавить `<url><loc>https://alliumgroup.eu/blog/<slug>/</loc><lastmod>YYYY-MM-DD</lastmod></url>` и обновить `<lastmod>` у `/blog/`. Если в статье есть новые фото, добавить их как `<image:image>`. Шаблон `_template` в sitemap не включать.
11. **Версии.** Если менялись `assets/styles.css` или `assets/site.js`, поднять `?v=` во всех страницах, включая `blog/index.html`, `blog/_template/index.html` и все статьи. Если менялась только разметка статьи, версии не трогать.
12. **Проверка перед push.** Статья и `/blog/` на 1280 и 390 px: нет горизонтальной прокрутки, нет ошибок в консоли, картинки и ссылки открываются, Contents ведёт на нужные H2. Проверить JSON-LD (шаг 3). После публикации открыть живой URL и отправить в Google Search Console.

## Что где лежит
- `blog/index.html` — список статей, JSON-LD `Blog` + `BreadcrumbList`.
- `blog/_template/index.html` — шаблон статьи (noindex), JSON-LD `BlogPosting` + `BreadcrumbList`.
- Стили блога — блок `/* Blog */` в конце `assets/styles.css` (`.posts`, `.post-card`, `.post-wrap`, `.toc`, `.post-body`, `.takeaway`, `.tbl-wrap`, `.post-cta`, `.post-links`).
- Сборка Contents — блок `blog: "Contents"` в конце `assets/site.js`.
- Пункт «Blog» в шапке, мобильном меню и футере продублирован во всех страницах: правится во всех одинаково.

## «Ask ChatGPT» в статье
В шаблоне уже есть ссылка под датой (`data-ask-ai="top"`) и блок `.ai-box` в конце статьи (`data-ask-ai="bottom"`). Ничего настраивать не нужно: `site.js` сам подставляет адрес статьи из `canonical` в запрос. Текст запроса и ссылка WhatsApp лежат в `assets/config.js`, ключ `askAi`. События GA: `ai_button_view`, `ai_button_click`, `ai_prompt_copy`.
