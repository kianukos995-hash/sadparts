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

## Прогресс в коде SadParts
- `src/lib/order-status.ts` — enum статусов PS + helpers
- `src/lib/supplier-adapters-map.ts` — WebService::* → adapter
- Проведение заказа → `processing`; Telegram send → `commit`
- Списки заказов/накладных учитывают все posted-статусы

## Следующий шаг
1. P0: авто-уведомление админу при `processing` от клиента/гостя
2. P1: create_order + statusMap для autoeuro/rossko/abcp
3. P2: дашборд ЛК + гараж
