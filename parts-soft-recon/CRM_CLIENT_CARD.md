# Карточка клиента SadParts — вкладки и точки соприкосновения

Цель: одна страница `/clients/[id]` вместо плоского диалога. Каждая вкладка = один контур данных + явные ссылки наружу.

## PS → SadParts

| PS вкладка / блок | SadParts вкладка | Источник данных | Куда ведёт |
|-------------------|------------------|-----------------|------------|
| Основное | `main` | `Client` | Сохранение через `upsertClient` |
| Доп. реквизиты / цены | `pricing` | discount, bands, markup, priceView | Проценка `?clientId=` |
| Адреса доставки | `addresses` | `Client.addresses` | ЛК `/addresses` (тот же store) |
| Автомобили | `garage` | `Client.vehicles` + car/vin | `/garage`, заказ копирует active |
| Заказы (группы/позиции) | `orders` | `orders` where clientId | `/orders/:id`, `/cart?id=`, `/quote?clientId=` |
| Накладные / счета | `docs` | posted orders + paidAmount | `/orders/print/:id`, `/invoices` |
| Баланс / деньги | `money` | `moneyMovements.clientId` | `/money` |
| Запросы поиска | `activity` | activity.jsonl `clientId`/`sku` | `/history` |
| Вход в ЛК / ключ | `main` | accessKey, staff | `/staff` |
| Telegram | `main` | telegramChatId | send накладной / notify |
| Сообщения / VIN-процесс / бонусы / KPI PS | — | нет | не делаем сейчас |

## Граф связей (внутри админки)

```
Клиент (/clients/:id)
 ├─ pricing ──► quote(?clientId) ──► cart draft ──► submit ──► telegram
 ├─ garage.active ──► order.car/vin
 ├─ addresses.default ──► отгрузка (addressId)
 ├─ orders[] ──► AE/Rossko ──► ship(transit) ──► ready(prishlo) ──► issue(vydano)
 ├─ shipments[] ──► /shipments
 ├─ docs ──► print / xlsx
 ├─ moneyMovements[] ──► /money
 ├─ activity ──► /history
 └─ links ──► /suppliers + /site (/v витрина)
```

## Витрина (тест)

`/site` (admin) → `AppSettings.site` → публичный костяк `/v`  
Блоки только наши: проценка / корзина / заказы / гараж. Без шаблонов PS.
