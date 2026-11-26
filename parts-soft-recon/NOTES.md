# parts-soft → sadparts (исследование, не UI-клон)

## Цель
Интеграция возможностей Parts Soft в SadParts: закрыть пробелы, API поставщиков, путь Admin→клиент/гость→готовые заказы.

## Источники
- ЛК: https://demo.parts-soft.ru (Vue SPA + Rails витрина, шаблон 37)
- Admin: https://demo-admin.parts-soft.ru (Rails)
- Стек сигнала recon: Vue, шрифты Roboto/Montserrat/…

## Режим
Не «верный визуальный клон». Режим: **карта фич + GAP** → доработка кода SadParts.

## Главные документы
- [INDEX.md](./INDEX.md) — оглавление
- [FUNCTIONAL_MAP.md](./FUNCTIONAL_MAP.md) — полный функционал (CRM→сайт)
- [GAP_ANALYSIS.md](./GAP_ANALYSIS.md) — пробелы и приоритеты
- [SUPPLIER_API_CODES.md](./SUPPLIER_API_CODES.md) — коды статусов + классы WS + методы отправки
- [RECON/web-services-inventory.json](./RECON/web-services-inventory.json) — снимок без секретов
- [RECON/admin-menu-tree.json](./RECON/admin-menu-tree.json) — меню admin

## Сложность
L5 SaaS (логин, API, роли, заказы). Полный клон нецелесообразен; берём процессы и модели подключений.

## Следующий шаг разработки (предложение)
1. P0: гость/клиент → заказ → уведомление админу
2. P1: унификация web_service-карточки + статусы + create_order
3. P2: дашборд ЛК + гараж
