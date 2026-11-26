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
- **P0:**  
  - `POST /api/orders/[id]/submit` → `processing` + Telegram (+xlsx) на `telegramNotifyChatId`  
  - `POST /api/orders/[id]/accept` → `commit` (desk)  
  - вкладка «Входящие» на `/orders` + «В работу»  
  - позиции: `status` + `statusLog`, фильтры в карточке, `POST …/line-status`

- **P1:** statusMap + UI; АвтоЕвро create_order; sync-statuses (AE/Росско); ABCP Orders V2 — блокер (нужен orders-host)
- **P2:** дашборд ЛК (плитки/недавние) + `/garage` (vehicles / VIN)

- **P3 (частично):** выдача `ready`/`issue` (prishlo→vydano); `/addresses`; топ поисков в `/history`

## Следующий шаг / вмешательство
1. ABCP Orders V2 — **в конце**, когда будут логин+права корзины/заказа.
2. Остаток P3: накладные поставщика / упаковочные / маркетплейсы — по запросу.
3. Коммит/пуш — когда скажешь.
