# DPK-21. Итоговая проверка

До — опубликованные медианы DPK-20. После — три новых последовательных мобильных прогона на 127.0.0.1:3100. Для LCP, Performance и CLS взяты отдельные медианы. Элемент и фазы — из среднего по Performance прогона. Парный эксперимент на предыдущем варианте приведён в dpk-21-ab.md.

| URL | LCP до → после, мс | Δ | Performance | CLS | Элемент | Ожидание, мс | Отрисовка, мс |
|---|---:|---:|---:|---:|---|---:|---:|
/ | 2613 → 2462 | -151 | 96 → 97 | 0 → 0 | img.home-hero__img → img.home-hero__img | 800 → 824 | 1311 → 1128
/about | 2662 → 2990 | 328 | 96 → 94 | 0 → 0 | blockquote.mt-6 → blockquote.mt-6 | 0 → 0 | 2208 → 2536
/antikor | 2300 → 2155 | -145 | 98 → 98 | 0 → 0 | p.mt-6 → p.mt-6 | 0 → 0 | 1697 → 1697
/blog | 3040 → 2985 | -55 | 94 → 94 | 0 → 0 | img.object-cover → img.object-cover | 596 → 547 | 1903 → 1854
/blog/antidozhd-zachem-nuzhen | 2165 → 2135 | -30 | 98 → 98 | 0 → 0 | img.object-cover → img.object-cover | 450 → 753 | 1203 → 755
/contacts | 2536 → 1960 | -576 | 97 → 99 | 0 → 0 | p.mt-3 → p.mt-3 | 0 → 0 | 2083 → 1577
/polirovka | 2541 → 2386 | -155 | 97 → 97 | 0 → 0 | p.mt-5 → p.mt-5 | 0 → 0 | 2039 → 1933
/portfolio | 2542 → 3093 | 551 | 96 → 94 | 0 → 0 | img.object-cover → img.object-cover | 257 → 159 | 1713 → 2338
/portfolio/bmw-420d-detailing | 2390 → 2411 | 21 | 98 → 97 | 0 → 0 | h1.font-display → h1.font-display | 0 → 0 | 1934 → 1954
/ppf | 2544 → 2423 | -121 | 96 → 95 | 0 → 0 | img.absolute → img.absolute | 632 → 1012 | 1427 → 1224
/privacy | 2150 → 2455 | 305 | 98 → 97 | 0 → 0 | p → p | 0 → 0 | 1697 → 2020
/ustanovka-signalizacii | 2422 → 2756 | 334 | 95 → 95 | 0 → 0 | p.mt-5 → p.mt-5 | 0 → 0 | 2292 → 1870
/ustanovka-signalizacii/avtozapusk | 2403 → 2480 | 77 | 95 → 97 | 0 → 0 | p.mt-5 → p.mt-5 | 0 → 0 | 2287 → 2010
