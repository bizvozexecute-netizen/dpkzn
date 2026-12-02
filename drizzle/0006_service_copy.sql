CREATE TABLE `page_copy` (
	`scope` text PRIMARY KEY NOT NULL,
	`data` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('_default', '{"heroPriceLabel": "Стоимость", "heroPriceNote": "точная цена — по фото за 15 минут", "heroPhotoAction": "Расчёт по фото", "heroWorksAction": "Смотреть работы", "heroWorksActionShort": "Работы", "priceLead": "Цена зависит от класса автомобиля и объёма работ. Здесь — стартовые цены; точную сумму мастер назовёт по фото или после осмотра.", "priceCtaTitle": "Узнайте точную цену для своего автомобиля", "priceCtaLead": "Выберите класс авто и что нужно сделать — мастер пришлёт расчёт в WhatsApp или Telegram.", "priceCtaAction": "Получить расчёт", "beforeAfterLead": "Реальная работа студии: потяните ползунок, чтобы сравнить.", "casesCtaTitle": "Хотите такой же результат?", "casesCtaLead": "Пришлите фото автомобиля — оценим объём работ и назовём цену.", "casesCtaAction": "Рассчитать мой автомобиль", "processLead": "Всё согласуем заранее: объём, цену и срок вы знаете до начала работ.", "reviewsLead": "Отзывы клиентов студии с Яндекс Карт.", "relatedLead": ""}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('ppf', '{"heroOffer": "Полиуретановая плёнка на весь кузов или зоны риска. Гарантия 5–10 лет, работа в боксе с фильтрацией воздуха.", "casesCtaTitle": "Рассчитать оклейку моего автомобиля"}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('polirovka', '{"heroOffer": "Замеряем толщину ЛКП в 30+ точках до и после. Результат за 1 день, керамика 9H в пакете."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('himchistka', '{"heroOffer": "Кожа, текстиль и пластик гипоаллергенными составами. Сушка за 4 часа — выдаём сухой автомобиль."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('shumoizolyaciya', '{"heroOffer": "Comfort Mat и STP: в салоне тише до 70%, вес — всего +40 кг. Гарантия от скрипов 3 года."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('antihrom', '{"heroOffer": "Покраска с гарантией 2 года или обратимая плёнка. Любой цвет, не только чёрный."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('tonirovka', '{"heroOffer": "Плёнки по ГОСТ: атермальная и съёмная тонировка. Гарантия 5 лет."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('ustanovka-linz', '{"heroOffer": "Bi-LED линзы Aozoom, GTR и Hella с настройкой на стенде — свет не слепит встречных. Гарантия до 2 лет."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('regulirovka-far', '{"heroOffer": "Регулировка на сертифицированном стенде, ремонт и замена стёкол фар. От 1 500 ₽."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('polirovka-stekol', '{"heroOffer": "Убираем следы дворников и потёртости. Дешевле замены стекла в 5–10 раз."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('polirovka-far', '{"heroOffer": "Возвращаем прозрачность фар без замены. Защитная плёнка — в подарок."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('antidozhd', '{"heroOffer": "Нанесение за 30 минут. Вода сходит со стекла от 60 км/ч, держится 6–12 месяцев."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('remont-vmyatin', '{"heroOffer": "Убираем вмятины без покраски и сохраняем заводское ЛКП."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('zashchitnye-pokrytiya', '{"heroOffer": "Воск, жидкое стекло или керамика до 3 лет: зеркальный блеск и сильный гидрофоб."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('ustanovka-signalizacii', '{"heroOffer": "StarLine и Pandora с сохранением дилерской гарантии. Гарантия на работу 2 года.", "heroPriceNote": "итоговая цена — по марке и модели, до монтажа"}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('broneplenka', '{"heroOffer": "Защитим от сколов и реагентов зоны риска, перед или весь кузов. Гарантия от 5 до 10 лет."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('oklejka-avto', '{"heroOffer": "Смена цвета без перекраски: винил, мат, глянец, карбон."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('detayling-kuzova', '{"heroOffer": "Мойка, полировка и защита кузова — комплекс под ключ."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('vyezdnoj-detayling', '{"heroOffer": "Приедем домой или в офис: химчистка и полировка на месте."}');
--> statement-breakpoint
INSERT OR IGNORE INTO `page_copy` (`scope`, `data`) VALUES ('alarm', '{"priceCtaTitle": "Подберём сигнализацию под ваш автомобиль", "priceCtaLead": "Назовите марку и модель — подскажем подходящий комплекс и итоговую цену с установкой.", "priceCtaAction": "Узнать цену", "casesCtaTitle": "Установим так же аккуратно на ваш автомобиль", "casesCtaLead": "Сохраняем дилерскую гарантию StarLine и Pandora, гарантия на работу 2 года.", "casesCtaAction": "Узнать цену"}');
