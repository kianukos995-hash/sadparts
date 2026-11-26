# Коды API поставщиков (Parts Soft → SadParts)

Снято с `demo-admin.parts-soft.ru` + официальные доки Parts Soft.  
**Секреты (login/password/api_key) в репо не кладём** — только классы, URL, методы, статус-коды.

---

## 1. Группы статусов заказа (обязательные `code`)

Источник: Parts Soft API v3 `order_status_type[code]` + UI `/order_status_types`.

| ID (демо) | Название UI | `code` | Этап цепочки |
|-----------|-------------|--------|--------------|
| 1 | Обрабатывается | `processing` | старт (клиентский заказ принят) |
| 2 | В работе | `commit` | подтверждён менеджером |
| 3 | В заказе | `v-zakaze` | ушёл в закупку |
| 4 | Размещено у поставщика | `supplier-commit` | create_order у поставщика OK |
| 5 | В пути | `transit` | едет |
| 6 | Отгружено поставщиком | `supplier-accept` | отгрузка поставщика |
| 7 | готов к выдаче | `prishlo` | на складе / к выдаче |
| 8 | Выдано | `vydano` | клиенту выдано |
| 9 | Отказ | `otkaz` | отказ |
| 10 | Снят | `snyat` | снят |
| 11 | Возврат | `vozvrat` | возврат |

**Последовательность после отправки поставщику (доки PS):**  
`v-zakaze` → `transit` → `supplier-accept` (не прыгать назад в `processing` / не маппить сразу в «отгружено» без накладной).

### Для SadParts
Вшить тот же enum `OrderStatusCode`:

```ts
type OrderStatusCode =
  | "processing" | "commit" | "v-zakaze" | "supplier-commit"
  | "transit" | "supplier-accept" | "prishlo" | "vydano"
  | "otkaz" | "snyat" | "vozvrat";
```

Связка статусов поставщика → внутренних: таблица `web_service_statuses` (у каждого WS своя). Пары появляются по мере ответов API.

---

## 2. Parts Soft как платформа (свой API)

### Admin API v3 (учёт / CRM)
- Base: `/api/v3`
- Auth: HTTP Basic (логин/пароль админ-панели)
- Документация: https://parts-soft.ru/api-v3-docs

Ключевые методы отправки/статусов:

| Метод | Назначение |
|-------|------------|
| `POST /order_items/change_status` | смена статуса позиций (`order_item_ids`, `status_id`) |
| `GET /order_items.json` | список позиций |
| `GET /order_items/:id/order_status_logs.json` | лог статусов |
| `POST /order_items/:id/reorder.json` | перезаказ |
| `GET /supplier_order_items` | заказы поставщику |
| `POST /supplier_order_items/accept` | подтвердить позицию поставщику |
| `POST /supplier_order_items/not_accept` | отправить в заказ поставщику |
| `POST /supplier_order_items/change_status` | статус позиции поставщику |
| `PUT /supplier_order_items/:id/add_income` | приход |
| `GET /order_status_types.json` | справочник статусов |

### Client search API (тест веб-сервиса типа PartsSoft)
| Запрос | Назначение |
|--------|------------|
| `GET /api/v1/search/get_brands_by_oem?api_key=&oem=` | бренды по номеру |
| `GET /api/v1/search/get_offers_by_oem_and_make_name?api_key=&make_name=&oem=` | офферы (+/- кроссы) |

Host в демо: `http://demo.parts-soft.ru` (класс `WebService::PartsSoft`).

---

## 3. Карта веб-сервисов демо (классы + host)

Путь admin: `/web_services/:id/edit`  
Действия строки: Настройки / Поставщики / Статусы / Тест / Подмена номеров.

| ID | Класс `WebService::*` | Название | Host (endpoint) | Prefix |
|----|----------------------|----------|-----------------|--------|
| 73 | `AbsAutoV2` | ABS Auto | `https://abstd.ru` | BS |
| 105 | `PartsSoft` | API parts-soft.ru | `http://demo.parts-soft.ru` | — |
| 85 | `AutoTrast` | AutoTrust | `https://ws.a-trast.ru` | TAA |
| 98 | `AvdMotors` | AvdMotors | `http://ws1.avdmotors.ru/AvdUserService.svc?wsdl` | AV |
| 46,67 | `Carreta` | Carreta.ru | `http://api.carreta.ru` | — |
| 71 | `Froza` | Froza | `https://www.froza.ru/` | SP |
| 66 | `IxoraEmexWS` | Ixora | `http://ws.ixora-auto.ru` | — |
| 96,108 | `MikadoParts` | Mikado | `http://www.mikado-parts.ru/ws/service.asmx?WSDL` | MK |
| 72 | `NipponMotors` | Nippon Motors | `http://nipponfz.com:3030` | NPN |
| 56 | `AllAutoParts` | allautoparts / autostels | `https://allautoparts.ru/WEBService/SearchService.svc/wsdl?wsdl` | — |
| 92 | `Tradesoft` | tradesoft.ru | `https://service.tradesoft.ru/3/` | TIRO |
| 97,52,64 | `AutoEuro` | АвтоЕвро | `https://api.autoeuro.ru` | — |
| 38 | `AutoToWs` | АвтоТО | `http://www.avtoto.ru/services/search/soap.wsdl` | AT |
| 107 | `Arkoni` | Аркона36 | `http://213.129.103.126:8096` | — |
| 94,93 | `BergWS` | Берг | `https://api.berg.ru/` | BG |
| 55,53 | `Voshod` | Восход / АвтоРусь (ABCP) | `https://autorus.public.api.abcp.ru` | VH |
| 99 | `EuroautoWsNew` | ЕвроАвто | `https://whls.euroauto.ru` | EAA |
| 70 | `GeneralAbcp` | Общий ABCP | `https://general.public.api.abcp.ru` | GP |
| 69 | `AbcpTheSklad` | ABCP заказы **строго V2** | `https://general.public.api.abcp.ru` | TSA |
| 62 | `Optipart` | Оптипарт | `http://optipart.ru` | — |
| 58,59,65 | `RosskoWS` | Росско v2.1 | `http://api.rossko.ru/service/v2.1/GetSearch` | — |

Поля карточки (общие): `name`, `login`, `password`, `login_2…5`, `host`, `sup_logo_prefix`, `open_timeout`, флаги корзины/кроссов/split_order/disable_order_motion и т.д.

---

## 4. Методы отправки / поиска по адаптерам (для вшивки в SadParts)

### Уже есть в SadParts → выровнять под PS-классы

| PS класс | SadParts `adapter` | Auth | Поиск | Заказ (отправка) | Статусы |
|----------|-------------------|------|-------|------------------|---------|
| `AutoEuro` | `autoeuro` | header `key` | `POST …/search_brands`, `search_items` | `POST …/create_order` (+ `delivery_key`, `payer_key`, `stock_items`) | `get_statuses`, `get_orders` |
| `RosskoWS` | `rossko` | KEY1+KEY2 SOAP | `GetSearch` | `GetCheckout` | `GetOrders` |
| `BergWS` | `berg` | API key | `POST /ordering/get_stock.json` | (заказ — добить по доке berg) | — |
| `GeneralAbcp` / `Voshod` / `AbcpTheSklad` | `abcp` | userlogin + MD5 password | `GET /search/brands/`, `/search/articles/` | **V2 basket/order** для `AbcpTheSklad` | статусы через ABCP API |
| `IxoraEmexWS` | `ixora` | по пресету | search live | добить order | — |
| `PartsSoft` | *(нет / добавить)* | `api_key` | `/api/v1/search/get_brands_by_oem`, `get_offers_by_oem_and_make_name` | через API магазина PS | статусы PS |

### Autoeuro — канон путей
Base: `https://api.autoeuro.ru/api/v2/json/{method}`  
Методы: `get_balance`, `get_deliveries`, `get_warehouses`, `get_payers`, `search_brands`, `search_items`, **`create_order`**, `get_orders`, `get_statuses`.

### Росско — канон
Host в PS: `http://api.rossko.ru/service/v2.1/GetSearch`  
Методы SOAP (SadParts): `GetSearch`, `GetCheckoutDetails`, `GetCheckout`, `GetOrders`, `GetDeliveryDetails`, `GetSettlements`, `GetBrokenWave`.

### ABCP
Host примеры: `https://general.public.api.abcp.ru`, `https://autorus.public.api.abcp.ru`  
Поиск: `/search/brands/`, `/search/articles/`  
Заказы: отдельная ветка **ABCP Orders V2** (`AbcpTheSklad`) — не путать с public search.

### Berg
Host: `https://api.berg.ru/`  
Поиск: `/ordering/get_stock.json`  
Заказ: смотреть актуальную доку berg (в PS класс `BergWS`).

### SOAP/WSDL (пока file/generic в SadParts)
- `MikadoParts` — ASMX WSDL  
- `AvdMotors` — WCF `?wsdl`  
- `AllAutoParts` — SearchService WSDL  
- `AutoToWs` — soap.wsdl  

### Прочие REST/custom
`AbsAutoV2`, `AutoTrast`, `Carreta`, `Froza`, `NipponMotors`, `Tradesoft`, `Arkoni`, `EuroautoWsNew`, `Optipart` — отдельные адаптеры; приоритет после топ-5 live.

---

## 5. События «отправки заказа поставщику» в admin PS

| Действие UI | Путь / API |
|-------------|------------|
| Заказы поставщику → позиции | `/supplier_order_items` |
| Отправить в заказ | `POST /api/v3/supplier_order_items/not_accept` *(имя историческое в API)* |
| Подтвердить | `POST /api/v3/supplier_order_items/accept` |
| Сменить статус | `POST /api/v3/supplier_order_items/change_status` |
| Приход | `PUT /api/v3/supplier_order_items/:id/add_income` |
| Загрузить ответ | `/supplier_orders/accept` |
| Шаблоны ответов | `/invoice_loads` |
| Интегрировать корзину (флаг WS) | авто-размещение при заказе клиента |

Опции карточки WS, влияющие на отправку:
- `integrate_basket` — автозаказ
- `split_order` — по 1 позиции
- `disbale_order_motion` — выкл. автостатусы
- `enable_make_order_log` — лог оформления

---

## 6. Маппинг в SadParts (что вшить сейчас)

1. **Enum статусов** §1 — единый для client order + supplier order.  
2. **Таблица `SupplierAdapterKind`** ← PS `WebService::*` (§3).  
3. **Для live adapters** гарантировать цепочку:  
   `search → (optional brands) → create_order/checkout → get_statuses/orders → map → OrderStatusCode`.  
4. **Карточка поставщика** = поля WS (host, keys, timeout, prefix, flags) + `statusMap: Record<supplierStatusId, OrderStatusCode>`.  
5. **Приоритет реализации order API:**  
   AutoEuro `create_order` → Rossko `GetCheckout` → ABCP V2 orders → Berg → Ixora → PartsSoft API.

Машиночитаемый снимок классов/host: `RECON/web-services-inventory.json`.
