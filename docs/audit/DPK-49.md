# DPK-49 · Проверка форм и итоговая сборка

15 декабря 2026 года. Локальная база и Chromium 145.0.7632.6, Playwright 1.58.2. Публикации и проверки рабочего сервера не было. Статус **partial** по общему критерию качества.

## Когда пропадал клик

После заполнения телефона посетитель нажимал на кнопку, поле теряло фокус, и закреплённая панель успевала появиться между нажатием и отпусканием мыши. В журнале браузера нажатие приходило на кнопку формы, отпускание на панель, итоговый клик на body. Запрос отсутствовал. Это зависит от прокрутки и точки нажатия. По локальным проверкам нельзя узнать число потерянных обращений.

Проверка с высотой окна 900 px. После ввода номера прокрутить кнопку до центра по Y около 844 px на десктопе или 867 px на узких экранах, если хватает высоты страницы. Нажать на 24 px левее правого края кнопки на 90 мс. Playwright page.mouse.click без force, с настоящей проверкой попадания в элемент браузером. Для центра использовался также locator.click. Он может сам прокрутить страницу и скрыть дефект. Внешние запросы заблокированы, отправки перехвачены через scripts/audit/stand.mjs. Поле на входе в проверку было в фокусе.

| Копия | 375 | 768 | 1440 |
|---|---:|---:|---:|
| 013dce4, .studio-tmp/old48 | 0 из 76 | 0 из 76 | 47 из 76 |
| До исправления, сохранённая сборка | 0 из 77 | 0 из 77 | 69 из 77 |
| Итоговая | 0 из 77 | 0 из 77 | 0 из 77 |

Числа показывают перехваты на коротких формах. В старой версии затронуты 41 статья, четыре дочерние страницы сигнализаций, /about и /portfolio. В сборке до исправления добавились 16 страниц услуг и шесть работ. На /contacts клик прошёл, в том числе при 1440×667 и 1440×560. Для хаба и главной отдельно проверен квиз. В старой копии нет папки docs с разворотами работ, поэтому результат для отдельных работ нельзя переносить на сервер с другим комплектом материалов.

На форме сигнализаций оставлен data-inline-cta. То же правило добавлено к формам перед квизом, в раскрытом обратном звонке услуги и в конце статьи. Панель уступает место, пока видна форма. Квиз уже скрывает панель на шаге контактов. Код хаба, кеширования, админки и скорости не менялся. Наблюдатель и комментарии AnatomySection возвращены к DPK-48, rootMargin равен 100% 0px. В этом компоненте остался только класс кнопки в одну строку.

### Дополнительные проверки

- На итоговой сборке для каждой из 77 форм на каждой ширине получен ровно один имитированный запрос. Итого 231 из 231, включая правый край кнопки, где на услугах и работах клик по центру не выявлял дефект. Данные в .studio-out/49/finaledge.json.
- В 013dce4 и в итоге отдельно пройдены квизы на 33 адресах × 3 ширины. В каждой версии по 99 успешных сочетаний. На старой версии поправил сценарий PPF, где нет шага срочности, и отдельно перепроверил /zashchitnye-pokrytiya на 768 px. Результаты в old.json и oldextra.json. Дополнительный обход форм на финальной сборке был прерван с кодом 143. Продолжил по группам, проверил покрытие по парам адреса и ширины в forms-final49.log, finish0.json и finish1.json. В статистике нет повторов.
- На главной в каждой версии отдельно прошли восемь проверок. Смета и расчёт по фото на всех трёх ширинах, форма открытой зоны на 375 и 768 px. По одному перехваченному запросу на сценарий.
- Для воспроизведения копии forms49.mjs и anatomy49.mjs приложены в .studio-out/49/. Запускать из корня с файлами в .studio-tmp/. Команда `node .studio-tmp/forms49.mjs finaledge` проверяет короткие формы, `node .studio-tmp/forms49.mjs oldedge` проверяет их в старой копии. Для обхода с квизом использовать `node .studio-tmp/forms49.mjs sample / /ppf /portfolio/bmw-x5-ppf`, для зон и фото `node .studio-tmp/anatomy49.mjs`. Сверять строки post и hit, поскольку диагностический обход записывает также ошибки отдельных адресов.

## Адреса с перехватом на 1440 px

Точные результаты по каждому адресу и ширине находятся в .studio-out/49/oldedge.json и preedge.json. В списке ниже указаны только воспроизведённые попадания в панель.

### В обеих копиях

- /about
- /blog/antidozhd-zachem-nuzhen
- /blog/antihrom-pokraska-ili-plenka
- /blog/atermalnaya-plenka-kazan
- /blog/avtozapusk-ne-rabotaet-ili-mashina-glohnet
- /blog/bi-led-aozoom-vs-gtr-vs-hella
- /blog/bi-led-linzy-guide
- /blog/brelok-starline-nastrojka-i-privyazka
- /blog/broneplenka-plyusy-i-minusy
- /blog/chastichnaya-polnaya-oklejka
- /blog/chto-takoe-detayling
- /blog/comfort-mat-vs-stp
- /blog/detayling-porsche-cayenne
- /blog/gologrammy-na-lkp
- /blog/himchistka-salona-sovety
- /blog/immobilajzer-i-obhodchik-pri-avtozapuske
- /blog/kak-vklyuchit-i-nastroit-avtozapusk
- /blog/kak-vybrat-ppf-llumar-suntek
- /blog/kak-vybrat-ppf-plenku
- /blog/keramika-9h-vs-zhidkoe-steklo
- /blog/keramika-na-broneplenku
- /blog/kogda-ne-delat-polirovku
- /blog/matovaya-plenka-na-avto-uhod
- /blog/mify-pro-detayling
- /blog/oklejka-vinil-ili-bronirovanie
- /blog/podgotovka-avto-k-prodazhe
- /blog/polirovka-far-svoimi-rukami-ili-v-studii
- /blog/ppf-na-novuyu-mashinu
- /blog/regulirovka-far-stend
- /blog/semnaya-tonirovka
- /blog/shumka-na-poderzhannoe-avto
- /blog/shumka-svoimi-rukami
- /blog/shumoizolyaciya-mify
- /blog/skolko-sluzhit-ppf-plenka
- /blog/starline-a93-s96-e96-kakuyu-vybrat
- /blog/stoimost-okleyki-avto-plenkoy
- /blog/tonirovka-premium-avto
- /blog/tonirovka-procenty
- /blog/uhod-za-ppf-posle-okleyki
- /blog/vesennij-detayling
- /blog/zachem-nuzhna-keramika
- /blog/zashchita-porogov-avto-plenkoy
- /portfolio
- /ustanovka-signalizacii/avtozapusk
- /ustanovka-signalizacii/pandora
- /ustanovka-signalizacii/starline
- /ustanovka-signalizacii/vybor-signalizacii

### Дополнительно в сборке до исправления

- /antidozhd
- /antihrom
- /broneplenka
- /detayling-kuzova
- /himchistka
- /oklejka-avto
- /polirovka
- /polirovka-far
- /polirovka-stekol
- /portfolio/bmw-x5-ppf
- /portfolio/lamborghini-urus-ppf
- /portfolio/mercedes-interior
- /portfolio/porsche-cayenne-coupe-ppf
- /portfolio/porsche-cayenne-polish
- /portfolio/rolls-royce-cullinan-ppf
- /ppf
- /remont-vmyatin
- /shumoizolyaciya
- /tonirovka
- /ustanovka-linz
- /vyezdnoj-detayling
- /zashchitnye-pokrytiya

## Сохранённые серии скорости

Из .studio-out/49/home/results.json, hub/results.json и hub/native.json. По пять пар, медианы. Это предыдущие замеры, повторов на финальной сборке по решению владельца не было.

| Сравнение | Баллы mobile | LCP | TBT | CLS |
|---|---|---|---|---|
| Главная, исходная → эксперимент с поздней загрузкой | 98 → 97 | 2,173 → 2,172 с | 65 → 113 мс | 0,00059 → 0,00059 |
| Хаб, старая → новая версия | 97 → 92 | 2,326 → 3,134 с | 138 → 89 мс | 0 → 0 |

Эксперимент главной отменён. На хабе элемент LCP сменился с текста на изображение машины. В Lighthouse все пять новых значений 2,618–3,187 с превышают 2,5 с, один результат 88 баллов. В Chromium на 375 px без эмуляции медленной сети медианы 172 → 196 мс при диапазонах 128–444 и 180–644 мс. Этот разброс не отменяет превышения в Lighthouse.

## Итоговый прогон

Из корня проекта, последовательно. После прогона исходный код не менялся.

1. `npm run build` — завершён, 170/170. Есть предупреждения Next.js о middleware и jose. Журнал .studio-tmp/build-final49.log.
2. `npm test` — 49 из 49, без пропусков. Журнал .studio-tmp/tests-final49.log.
3. `node scripts/audit/shared-layout.mjs --no-shots` — 286 проверок без замечаний.
4. `node scripts/audit/flows.mjs --no-shots` — 48 из 48 в двух режимах шрифтов на трёх ширинах. Проверены меню, телефоны и мессенджеры, цены, фото, квиз, валидация, галерея. 32 имитации успешной отправки. Отдельно шесть ответов 503. В каждом случае телефон сохранён, ложной цели успеха нет, повтор даёт одну успешную отправку. Журнал .studio-tmp/flows-final49.log.
5. `node scripts/audit/seo48.mjs` — 115 адресов, 87 эталонов. Первый вызов остановила ошибка bwrap до старта процесса. Единственный выполненный прогон завершился кодом 1 по семи объяснимым отличиям. Подробности в .studio-out/dpk48/seo115.json.

### Почему отличается SEO

- У шести работ из списка выше с путями /portfolio/… заголовки совпадают с docs/audit/url-registry/seo-baseline.json. Оба варианта страницы используют getCaseSpread из src/lib/redesign/cases.ts. В старой копии нет docs/redesign/content/cases, поэтому используется запасной заголовок из марки и услуги. В новой присутствуют шесть Markdown-файлов, и CaseSpread выводит их title. Это ожидаемая разница комплектации стендов, которую нельзя считать доказательством смены заголовка на рабочем сайте.
- /dev/ui — ожидаемая разница кода. Старая сборка возвращает 200. В новой src/app/dev/ui/page.tsx вызывает notFound() в production, получаем 404 и noindex. Отсюда отличия статуса, robots, H1 и структурированных данных. Запись 200 в реестре описывает прежнее поведение.
- Иных расхождений в пределах сравнения нет. Скрипт уже учитывает переназначение двух обложек статей и крошки /antikor. SEO-поля в DPK-49 не правились.

## Снимки и доступность

`node scripts/audit/changed49.mjs` сохранил файлы в .studio-out/49/screens/. Для каждой строки есть также первый экран с суффиксом -top перед .jpg.

| Адрес | 375×667 | 1440×900 |
|---|---|---|
| / | home-375.jpg | home-1440.jpg |
| /ustanovka-signalizacii/starline | starline-375.jpg | starline-1440.jpg |
| /portfolio/bmw-x5-ppf | bmw-x5-ppf-375.jpg | bmw-x5-ppf-1440.jpg |
| /portfolio/bmw-420d-detailing | bmw-420d-detailing-375.jpg | bmw-420d-detailing-1440.jpg |

Просмотрены обе ширины. На главной текст «Посчитать без выбора зон» занимает одну строку. На обеих страницах BMW от нижней ссылки до следующей секции 32 и 48 px соответственно. На узком экране «Далее» переносится на вторую строку, отступ сохраняется. На форме StarLine кнопка «Узнать цену StarLine» полностью видна. При первом browser_check я искал обобщённый текст «Отправить». Проверка с фактической подписью прошла. Восемь адресов с учётом якорей в browser_check на 375 и 1440 вернули 200, без ошибок консоли и горизонтальной прокрутки.

Оформление главной, StarLine и BMW согласовано по тёмной палитре, жёлтому акценту, капсульным кнопкам и заголовкам. На первом экране 375 px доступен расчёт по фото. По сравнению с исходным вложением на главной нет разрыва слова «Премиальный». Сравнение с конкурентами Казани в этот прогон не входило.

В screens/results.json восемь состояний. Минимум для измеренных самостоятельных целей 44×44 px. При reduced motion нет играющих видео и активных анимаций длиннее 100 мс на момент замера. axe не выявил нарушений, но оставил color-contrast на ручную проверку во всех восьми состояниях. Полное соответствие AA не подтверждено. Матрицу снимков DPK-48 по уточнению владельца не повторяли. Рекламный кабинет, его цели и данные клиентов в задачу проверки форм не входили.
