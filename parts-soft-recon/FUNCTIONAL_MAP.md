# Parts Soft — полная карта функционала

Собрано для интеграции в **SadParts**. Источники: admin demo + ЛК demo + API docs.  
Секреты не сохраняем. Машиночитаемо: `RECON/admin-menu-tree.json`, `RECON/admin-menu-pages.json`, `RECON/web-services-inventory.json`, `SUPPLIER_API_CODES.md`.

---

## A. Архитектура

| Контур | URL | Стек |
|--------|-----|------|
| Витрина / PWA | demo.parts-soft.ru | Rails + шаблоны 18–37 |
| ЛК клиента | `#/…` + `/customers/:id/…` | Vue SPA `personal_account_3` |
| Админ | demo-admin.parts-soft.ru | Rails admin |
| API учёта | `/api/v3` | Basic auth |
| API поиска (WS PartsSoft) | `/api/v1/search/…` | api_key |

Цепочка: **поиск → корзина → заказ клиента → заказ поставщику → ответ/приход → накладная/выдача → баланс/счета**.

---

## B. CRM — Клиенты и поставщики

### B1. Контрагенты `/customers`

| Пункт | Путь | Суть |
|-------|------|------|
| Создать физ. лицо | `/customers/new?ur_type=1` | ФИО, телефон, пароль, email, мессенджеры, тип клиента, группа скидок, кредит/отсрочка, дисконт/промо, 1С ID, флаги уведомлений/API/мин.сумма/накладных |
| Создать юр. лицо | `/customers/new?ur_type=0` | те же + реквизиты юрлица |
| Все / Клиенты / Поставщики | `/customers` + filter `roles_name_eq` | роли `client` / `supplier` |
| Шаблоны загрузки | `/load_customers` | шаблоны импорта |
| Загрузить клиентов | `/load_customers/accept` | импорт |
| Объединить | `/customers/join` | merge дублей |
| Значения по умолчанию | `/customers/defaults` | дефолты активации, лимиты, Laximo/API/пакетная проценка, зоны, оплата, доставка, НДС, регион |
| Клиентские группы | `/customer_groups` | группы клиентов |

**Фильтры списка:** период создания, баланс, теги, контрагент, статус заказа, тип/роль, регион, зона видимости, тип клиента, менеджер, источник создания, 1С ID, email, телефон, сайт, название компании, ИНН, без менеджера/без группы скидок.  
**Действия:** Массовые изменения, Выгрузки, Найти/Сбросить.

### B2. Карточка клиента `/customers/:id`

Вкладки: **Основное** | **Адреса доставки** | **Доп. реквизиты**.

| Блок / ссылка | Путь |
|---------------|------|
| Редактировать | `/customers/:id/edit` |
| Баланс / кредит / отсрочка | `/customers/:id/balances` |
| Заказы (позиции) | `/order_items?search[order_customer_id_eq]=` |
| Заказы (группы) | `/orders?search[customer_id_eq]=` |
| Автомобили (гараж) | `/customers/:id/autos` |
| Заказ на клиента (сборка) | `/orders/assemble?customer_id=` |
| Вход в ЛК (auth code) | `/customers/:id/auth_code` |
| Личные скидки | `/customers/:id/discounts` |
| Бонусный счёт | `/customers/:id/bonus_price_items` |
| Счета | `/bills?search[customer_id_eq]=` |
| Накладные | `/invoices?search[customer_id_eq]=` |
| Отправки | `/shipments?search[customer_id_eq]=` |
| Чеки | `/cash_box_checks?search[customer_id_eq]=` |
| Исключения прайса | `/customers/:id/price_item_exclusions` |
| Настройки поиска | `/customers/:id/visual_setting_form` |
| Запросы поиска | `/price_requests?search[customer_id_eq]=` |
| Лог SMS/уведомлений | `/notification_messages?…owner_id=` |
| Доп. email | `/customers/:id/additional_emails.html` |
| Отчёт по накладным | `/reports/invoice_control?customer_id=` |
| KPI-виджеты | оборот/прибыль/в работе/к отгрузке/средний чек по статусам |

Статусы фильтрации в карточке: `processing`, `vydano`, `supplier-accept`, `prishlo`, `v-zakaze`, `commit`, `supplier-commit`, `transit`.

### B3. Сообщения `/dialogs`

- Все / по `OrderItem` / по `VinQueryPart`
- Темы: `/topics`
- VIN-запросы: `/vin_queries` (создать, фильтры)

---

## C. Учёт и продажи

### C1. Заказы клиента

| Пункт | Путь | Документы/действия |
|-------|------|-------------------|
| Все (позиции) | `/order_items` | смена статуса, накладная, счёт, фильтры OEM/прайс/менеджер/доставка/оплата… |
| По группам | `/orders` | печать, показать позиции |
| Внешние | `/external_orders` | внешние каналы |
| Выдача | `/orders/outcome` | выдача клиенту |
| Заявки (leads) | `/leads` | xls |
| Единичный | `/orders/new` | ручной заказ |
| Загрузить | `/load_orders/accept` | импорт |
| Шаблоны загрузки | `/load_orders` | |
| Возвраты клиента | `/product_return_reason_requests` | |
| Брошенные корзины | `/baskets/abandoned` | |
| Наборы запчастей | `/parts_kits` | |
| Заказ-наряд | `/workshop_orders/client`, `/recommendation` | |

### C2. Заказы поставщику

| Пункт | Путь | API / действие |
|-------|------|----------------|
| Группы | `/supplier_orders` | email поставщику, проверка отправки |
| Позиции | `/supplier_order_items` | статусы |
| Приход | `/supplier_order_items/income` | `add_income` |
| Загрузить ответ | `/supplier_orders/accept` | |
| Шаблоны ответов | `/invoice_loads` | |
| Автоформат | `/invoice_loads/autoformat` | |
| Задания водителю | `/driver_tasks` | |

API v3: `accept` / `not_accept` / `change_status` / `add_income` — см. `SUPPLIER_API_CODES.md`.

### C3. Возвраты

- От клиента: `/product_return_reason_requests`, накладные `/return_invoices`
- Поставщику: `/supplier_product_return_reason_requests`, `/supplier_return_invoices`
- Статусы / правила синхронизации: `/return_request_statuses`, `/return_status_sync_rules`

---

## D. Прайсы и веб-сервисы

| Пункт | Путь |
|-------|------|
| Прайсы CRUD | `/prices`, `/prices/new` |
| Веб-сервисы | `/web_services` (+ edit/check/statuses/sup_names/formatted_oems) |
| Связка статусов WS | `/web_services/statuses` |
| Поиск / мониторинг / preshow / email | `/prices/search`, `/price_monitorings`, `/prices/preshow`, `/prices/email_load` |
| Каталоги из прайсов | `/catalog_from_prices` |
| Пакетная проценка | `/package_requests` (+ ограничения `/package_request_prices`) |
| Автомобили | `/autos` |
| Выгрузки | `/unload_prices`, YML, кеш API PS, идентификация категорий |
| Маркетплейсы | `/remote_web_services` |

Поля прайса (опции): валюта, factor, ЦС/ОД, зоны видимости, шаблоны наценки/бонусов/исключений/автоотправки/опций заказа, сроки, возврат, регионы, автоочистка.

**29 WS в демо** — классы/host/методы: `SUPPLIER_API_CODES.md`.

---

## E. Склад

Склады демо: **Основной склад (15)**, **Основной (19)**, **Приемка (20)**, **Склад (16)**.

На каждый: Остатки | Движение | Места хранения | Сборка (picking) | Опции товаров | Настройки.  
Список складов: `/warehouse_accounting/stocks`.

---

## F. Документы

| Документ | Путь | Действия |
|----------|------|----------|
| Накладные клиента | `/invoices` | УПД, печать, статусы |
| Накладные поставщика | `/supplier_invoices` | |
| Ответы поставщика | `/supplier_answeres` | |
| Счета | `/bills` | печать счёта |
| Отправки | `/shipments` | карточка, архив |
| Движение по балансу | `/balances` | ПКО, xls, печать |
| Договоры | `/contracts` | |
| Выписки банка | `/bank_document_loads` | |
| Выписки маркетплейсов | `/marketplace_documents` | |
| Кассовые чеки | `/cash_box_checks` | статусы ЧЗ |
| Упаковочные листы | `/packing_lists`, `/places` | сборка |

---

## G. Отчёты

`/reports` (+ profit, sales, absent_positions, overdue, invoice_control, new_products),  
`/article_stats/sales`, `/balances/income_type_report`, `/block_statistics`.

---

## H. Администрирование

### H1. Запросы
Поиск `/price_requests` (+ топ), VIN `/vin_queries`, звонки `/call_logs`, IP `/client_ips`, Laximo/Acat, декодер госномера `/spectrum_requests`.

### H2. Служебные
Задачи, скрипты, виджеты, рассылки, email, liquid/doc templates, валидация, стикеры, PS-агенты, сканер, товары/отзывы/атрибуты/категории, взрыв-схемы, штрихкоды, модельный каталог, кроссы, рекомендации, синонимы OEM, очереди, логи, статус системы, лицензия.

### H3. Справочники / скидки / статусы
Группы скидок `/discount_types`, статусы заказов `/order_status_types` (+ groups), статусы накладных/отправок/возвратов, правила автопересчёта скидок, скидки корзины, шаблоны бонусов/исключений/автоотправки, типы/пункты доставки, зоны видимости, опции корзины, платежные системы, валюты, регионы, роли пользователей, АТС, маркетплейсы.

### H4. Сайт / PWA
site_configs, visual_settings, search_settings, menus, pages, news, banners, redirects, SEO, **PWA** `/pwa/edit`, уведомления, формы, локали.

---

## I. ЛК клиента (витрина)

### Hash routes (Vue)
`/personal_account`, `/my_orders`, `/garage`, `/basket`, `/bills`, `/balance`, `/bonuses`, `/invoices`, `/shipments`, `/messages`, `/notebook`, `/friends`, `/address-book`, `/custom-order`, `/package-requests`, `/vin-queries`, `/bot-telegram`, `/bot-max`, `/profiles`, `/login`, …

### Rails меню ЛК
dashboard, order_items, balances, autos, notebook, vin_queries, bills, invoices, shipments, dialogs, mlm_trees, bonus, package_requests, free order, notification_services, baskets.

### Переключатели заказов
Заказы/Товары · Все/Активные · возвраты · период · авто · поиск · счета.

### Витрина
Поиск артикул/VIN/FRAME/госномер · Каталог (оригинал/PS Doc/ТО/категории) · корзина · шаблоны сайта 18–37.

---

## J. Соответствие SadParts (кратко)

| PS блок | SadParts сейчас | Цель |
|---------|-----------------|------|
| CRM контрагенты + группы скидок | clients / orgs / bands | расширить карточку + defaults |
| Заказы + статусы code | orders | enum из SUPPLIER_API_CODES |
| Заказы поставщику + WS | suppliers + adapters | create_order + status map |
| Прайсы файл/email | import / mailbox | OK, добавить мониторинг |
| ЛК дашборд/гараж/VIN | quote/cart/orders частично | P0–P2 из GAP |
| Документы/склад | invoices/warehouse | P3 |
| Сайт/PWA шаблоны | Next UI | не клонировать PS-шаблоны |

---

## K. Индекс артефактов

| Файл | Содержание |
|------|------------|
| `FUNCTIONAL_MAP.md` | этот документ |
| `GAP_ANALYSIS.md` | приоритеты интеграции |
| `SUPPLIER_API_CODES.md` | статусы + WS классы + методы |
| `RECON/web-services-inventory.json` | 29 WS |
| `RECON/admin-menu-tree.json` | дерево меню admin |
| `RECON/admin-menu-pages.json` | сырой scrape страниц |
| `RECON/lk-routes.json` | Vue routes ЛК |
| `RECON/original-lk-*` | web-clone recon |
| `NOTES.md` | цель исследования |
