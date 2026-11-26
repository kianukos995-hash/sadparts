# Parts Soft → SadParts: индекс исследования

## Цель
Исследование для доработки SadParts: CRM, заказы Admin→клиент/гость, API поставщиков.

## Читать по порядку
1. **[FUNCTIONAL_MAP.md](./FUNCTIONAL_MAP.md)** — весь функционал по разделам/страницам/документам  
2. **[SUPPLIER_API_CODES.md](./SUPPLIER_API_CODES.md)** — коды статусов + классы WS + методы отправки  
3. **[GAP_ANALYSIS.md](./GAP_ANALYSIS.md)** — пробелы и приоритеты P0–P3  
4. **[NOTES.md](./NOTES.md)** — режим работы (не UI-клон)

## Данные
| Файл | Что |
|------|-----|
| `RECON/admin-menu-tree.json` | дерево меню admin |
| `RECON/admin-menu-pages.json` | scrape страниц + labels |
| `RECON/web-services-inventory.json` | 29 веб-сервисов |
| `RECON/lk-routes.json` | маршруты ЛК Vue |
| `RECON/original-lk-*` | web-clone screenshots/recon |

## Следующий шаг разработки
1. Вшить `OrderStatusCode` enum  
2. ~~P0–P2 (кроме ABCP Orders V2)~~ — см. NOTES.md; ABCP нужен orders-host  
3. P1: create_order + statusMap для autoeuro/rossko/abcp  
