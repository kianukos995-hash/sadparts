import {
  AUTOEURO_API_BASE,
  BERG_API_BASE,
  FORUM_AUTO_API_BASE,
  isLiveAdapter,
  IXORA_API_BASE,
  ROSSKO_API_BASE,
} from "@/lib/constants";
import { plusAliasFor, PINNED_PRICE_MAILBOX } from "@/lib/price-mailbox";
import type { AdapterKind, AuthMode, Supplier, SupplierSource } from "@/lib/types";
import { DEFAULT_COLUMN_MAP } from "@/lib/types";

/** Как подключается прайс: разные кабинеты просят разный набор полей. */
export type SupplierApiKind =
  | "file"
  | "email"
  | "generic-json"
  | "bearer"
  | "header"
  | "query"
  | "two-key"
  | "rossko-soap"
  | "autoeuro-json"
  | "forum-json"
  | "shate-json"
  | "ixora-soap"
  | "berg-json"
  | "abcp-json";

export const API_KIND_LABELS: Record<SupplierApiKind, string> = {
  file: "Файл прайса",
  email: "Прайс на почту",
  "generic-json": "Свой JSON API",
  bearer: "Bearer-токен",
  header: "Ключ в заголовке",
  query: "Ключ в URL",
  "two-key": "Логин + пароль / KEY1 + KEY2",
  "rossko-soap": "Росско SOAP KEY1 + KEY2",
  "autoeuro-json": "АвтоЕвро JSON v2 (header key)",
  "forum-json": "Forum-Auto JSON v2 (login+pass)",
  "shate-json": "ШАТЕ-М Bearer (login/pass или apiKey)",
  "ixora-soap": "Ixora SOAP AuthCode",
  "berg-json": "BERG X-Berg-API-Key",
  "abcp-json": "ABCP Public (login + MD5)",
};

export const API_KIND_HINTS: Record<SupplierApiKind, string> = {
  file: "CSV, XLSX, ZIP или XML. Название поставщика задаёте сами — колонки угадываются при загрузке.",
  email: "Пришлите прайс на адрес поставщика. Тема или имя файла должны содержать его название или код.",
  "generic-json": "URL, путь к массиву позиций и карта полей. Авторизация: Bearer, заголовок или query.",
  bearer: "Authorization: Bearer <токен>. URL отдаёт JSON с позициями.",
  header: "Ключ в произвольном заголовке (часто X-Api-Key или X-Auth-Token).",
  query: "Ключ в параметре URL (?key= / ?apikey=).",
  "two-key": "Два секрета из кабинета: логин/KEY1 и пароль/KEY2. URL — из документации поставщика.",
  "rossko-soap": "KEY1 и KEY2 из кабинета Росско. Базовый URL SOAP v2.1 подставляется сам.",
  "autoeuro-json":
    "API-ключ из ЛК shop.autoeuro.ru → заголовок key. База api.autoeuro.ru/api/v2/json. Проверка: get_balance + get_deliveries; заказ: create_order.",
  "forum-json": "login+pass в query. Probe: clientinfo. Поиск: listgoods?art=.",
  "shate-json":
    "Host API от менеджера. Auth: POST /api/v1/auth/login или loginByapiKey → Bearer. Поиск: articles/search → prices/search.",
  "ixora-soap": "AuthCode в SOAP Find/TestService. Endpoint ws.ixora-auto.ru/soap/ApiService.asmx.",
  "berg-json": "Header X-Berg-API-Key. POST /ordering/get_stock.json. Часто whitelist IP.",
  "abcp-json": "Host сайта ABCP + userlogin + пароль (MD5). GET /search/articles.",
};

export interface SupplierPreset {
  id: string;
  name: string;
  code: string;
  logoUrl: string;
  apiKind: SupplierApiKind;
  source: SupplierSource;
  adapter: AdapterKind;
  authMode: AuthMode;
  authHeaderName: string;
  authQueryParam: string;
  apiUrl: string;
  itemsPath: string;
  deliveryDaysMoscow: number;
  deliveryNote: string;
  notes: string;
  aliases: string[];
}

export const CUSTOM_API_ID = "custom-api";
export const CUSTOM_FILE_ID = "custom-file";
export const CUSTOM_EMAIL_ID = "custom-email";

function filePreset(
  id: string,
  name: string,
  code: string,
  file: string,
  aliases: string[],
  extra: Partial<SupplierPreset> = {},
): SupplierPreset {
  return {
    id,
    name,
    code,
    logoUrl: `/suppliers/${file}`,
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: `${name}. Срок из прайса.`,
    notes: "Прайс файлом или письмом на plus-адрес. Свой API — вкладка API после создания.",
    aliases,
    ...extra,
  };
}

export const SUPPLIER_PRESETS: SupplierPreset[] = [
  {
    id: "ad-smartec",
    name: "AD SMARTEC",
    code: "SMARTEC",
    logoUrl: "/suppliers/ad-smartec.png",
    apiKind: "header",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://api.smartec.parts/v1/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "Склад AD SMARTEC. Срок до Москвы из прайса или 1–2 дня.",
    notes: "Ключ из кабинета SMARTEC — в заголовок X-Api-Key. Можно вместо API подгрузить файл.",
    aliases: ["ad smartec", "smartec", "ad-smartec"],
  },
  {
    id: "adeo-pro",
    name: "ADEO.PRO",
    code: "ADEO",
    logoUrl: "/suppliers/adeo-pro.png",
    apiKind: "bearer",
    source: "api",
    adapter: "generic",
    authMode: "bearer",
    authHeaderName: "Authorization",
    authQueryParam: "token",
    apiUrl: "https://adeo.pro/api/v1/prices",
    itemsPath: "data",
    deliveryDaysMoscow: 2,
    deliveryNote: "ADEO.PRO. Региональный склад, до Москвы обычно 1–3 дня.",
    notes: "Bearer-токен из кабинета ADEO.PRO. JSON-путь к позициям — data или items.",
    aliases: ["adeo", "adeo.pro", "adeopro"],
  },
  {
    id: "afd-parts",
    name: "AFD PARTS",
    code: "AFD",
    logoUrl: "/suppliers/afd-parts.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "AFD PARTS. Прайс файлом, срок из колонки или 2–4 дня до Москвы.",
    notes: "Типичный канал — Excel/CSV. Можно позже дописать свой API.",
    aliases: ["afd", "afd parts", "afd-parts"],
  },
  {
    id: "agant",
    name: "АГАНТ",
    code: "AGANT",
    logoUrl: "/suppliers/agant.png",
    apiKind: "two-key",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://api.agant.ru/v1/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "АГАНТ. До Москвы 1–3 рабочих дня.",
    notes: "KEY1 — логин кабинета, KEY2 — пароль или второй ключ.",
    aliases: ["аганt", "агант", "agant"],
  },
  {
    id: "ahrem",
    name: "AHREM",
    code: "AHREM",
    logoUrl: "/suppliers/ahrem.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "AHREM. Срок из прайса.",
    notes: "Загрузка файла или письмо на адрес поставщика.",
    aliases: ["ahrem", "ахрем"],
  },
  {
    id: "arkot",
    name: "ARKOT",
    code: "ARKOT",
    logoUrl: "/suppliers/arkot.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "ARKOT. До Москвы обычно 2 дня.",
    notes: "Прайс CSV/XLSX. Свой API можно указать на вкладке API.",
    aliases: ["arkot", "аркот"],
  },
  {
    id: "amb-parts",
    name: "AMB-Parts",
    code: "AMB",
    logoUrl: "/suppliers/amb-parts.png",
    apiKind: "header",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://api.amb-parts.ru/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "AMB-Parts. Склад и срок в ответе API.",
    notes: "Ключ кабинета в заголовке. Либо файл, если API ещё нет.",
    aliases: ["amb", "amb-parts", "amb parts"],
  },
  {
    id: "amyx",
    name: "Amyx.ru",
    code: "AMYX",
    logoUrl: "/suppliers/amyx.png",
    apiKind: "query",
    source: "api",
    adapter: "generic",
    authMode: "query",
    authHeaderName: "X-Api-Key",
    authQueryParam: "key",
    apiUrl: "https://amyx.ru/api/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "Amyx.ru. Региональная доставка, до Москвы 1–3 дня.",
    notes: "Ключ в параметре URL ?key=. JSON-путь к позициям уточните в кабинете.",
    aliases: ["amyx", "amyx.ru"],
  },
  {
    id: "anatomiya-avto",
    name: "Анатомия Авто",
    code: "ANATOM",
    logoUrl: "/suppliers/anatomiya-avto.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "Анатомия Авто. Срок из колонки прайса.",
    notes: "Файл или письмо. Карта колонок настраивается после первой загрузки.",
    aliases: ["анатомия авто", "анатомия", "anatomiya"],
  },
  {
    id: "armtek",
    name: "ARMTEK",
    code: "ARMTEK",
    logoUrl: "/suppliers/armtek.png",
    apiKind: "two-key",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://ws.armtek.ru/api",
    itemsPath: "items",
    deliveryDaysMoscow: 1,
    deliveryNote: "ARMTEK. Федеральные склады, до Москвы часто день в день / +1.",
    notes: "KEY1 — логин WS, KEY2 — пароль. URL веб-сервиса из кабинета Armtek.",
    aliases: ["armtek", "армтек"],
  },
  {
    id: "avtoflagman",
    name: "Автофлагман",
    code: "FLAGMAN",
    logoUrl: "/suppliers/avtoflagman.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "Автофлагман. Срок из прайса.",
    notes: "Прайс файлом или письмом. Свой JSON API можно добавить позже.",
    aliases: ["автофлагман", "флагман", "flagman", "avtoflagman", "flagman auto", "flagmanauto"],
  },
  {
    id: "auger",
    name: "Auger GERMANY",
    code: "AUGER",
    logoUrl: "/suppliers/auger.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 4,
    deliveryNote: "Auger GERMANY. Грузовая номенклатура, срок из прайса дистрибьютора.",
    notes: "Бренд часто приходит файлом от дистрибьютора. Можно повесить свой API.",
    aliases: ["auger", "auger germany", "аугер"],
  },
  {
    id: "aura",
    name: "aura",
    code: "AURA",
    logoUrl: "/suppliers/aura.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "aura. Срок из прайса.",
    notes: "Файл CSV/XLSX или письмо на адрес поставщика.",
    aliases: ["aura", "аура"],
  },
  {
    id: "avto-alyans",
    name: "Авто Альянс",
    code: "ALYANS",
    logoUrl: "/suppliers/avto-alyans.png",
    apiKind: "header",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://api.autoalliance.ru/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "Авто Альянс. До Москвы 1–3 дня.",
    notes: "Ключ из кабинета в заголовке. Файл тоже принимается.",
    aliases: ["авто альянс", "автоальянс", "alliance", "alyans"],
  },
  {
    id: "auto-belka",
    name: "AUTO belka",
    code: "BELKA",
    logoUrl: "/suppliers/auto-belka.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "AUTO belka. Срок из прайса.",
    notes: "Загрузка файла с названием поставщика или письмо.",
    aliases: ["auto belka", "авто белка", "belka", "белка"],
  },
  {
    id: "avtokontinent",
    name: "АвтоКонтинент",
    code: "AKONT",
    logoUrl: "/suppliers/avtokontinent.png",
    apiKind: "two-key",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "https://api.autokontinent.ru/v1/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "АвтоКонтинент. Федеральная сеть, срок из ответа.",
    notes: "KEY1 и KEY2 из кабинета АвтоКонтинент.",
    aliases: ["автоконтинент", "autokontinent", "авто континент"],
  },
  {
    id: "autodoc",
    name: "autodoc.ru",
    code: "AUTODOC",
    logoUrl: "/suppliers/autodoc.png",
    apiKind: "bearer",
    source: "api",
    adapter: "generic",
    authMode: "bearer",
    authHeaderName: "Authorization",
    authQueryParam: "token",
    apiUrl: "https://api.autodoc.ru/prices",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "autodoc.ru. Срок и склад в выдаче.",
    notes: "Bearer-токен партнёрского API. Можно грузить выгрузку файлом.",
    aliases: ["autodoc", "autodoc.ru", "автодок"],
  },
  {
    id: "avtolider",
    name: "АвтоЛидер",
    code: "LIDER",
    logoUrl: "/suppliers/avtolider.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "АвтоЛидер. Срок из прайса.",
    notes: "Файл или почта. Свой API — вкладка API после создания.",
    aliases: ["автолидер", "авто лидер", "lider"],
  },
  {
    id: "avtoliga",
    name: "АВТОЛИГА",
    code: "LIGA",
    logoUrl: "/suppliers/avtoliga.png",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "АВТОЛИГА. До Москвы обычно 1–3 дня.",
    notes: "Прайс файлом. При наличии кабинета укажите URL и ключ.",
    aliases: ["автолига", "авто лига", "liga"],
  },
  filePreset("abstd", "absTD", "ABSTD", "abstd.png", ["abstd", "abs td", "абстд"]),
  filePreset("novy-avtomagazin", "Новый автомагазин", "NOVYMAG", "novy-avtomagazin.png", [
    "новый автомагазин",
    "новый магазин",
    "novy avtomagazin",
  ]),
  filePreset("da-detal", "DA DETAL", "DADETAL", "da-detal.png", [
    "da detal",
    "dadetal",
    "да деталь",
    "дадеталь",
  ]),
  filePreset("auto-pulse", "AUTO PULSE", "PULSE", "auto-pulse.png", [
    "auto pulse",
    "autopulse",
    "автопульс",
    "авто пульс",
  ]),
  filePreset("avtoray", "АвтоРай", "AVTORAY", "avtoray.png", [
    "авторай",
    "авто рай",
    "avtoray",
    "ap авторай",
  ]),
  filePreset("avtosoyuz", "Автосоюз", "SOYUZ", "avtosoyuz.png", [
    "автосоюз",
    "авто союз",
    "avtosoyuz",
  ]),
  filePreset("am-mark", "АМ", "AMARK", "am.png", ["ам лого", "amark", "а м поставщик"]),
  filePreset("avtotrade", "Автотрейд", "TRADE", "avtotrade.png", [
    "автотрейд",
    "авто трейд",
    "avtotrade",
    "autotrade",
  ]),
  filePreset("avtotrust", "Автотраст", "TRUST", "avtotrust.png", [
    "автотраст",
    "авто траст",
    "авто-траст",
    "avtotrust",
  ]),
  filePreset("autozest", "AutoZest.ru", "ZEST", "autozest.png", [
    "autozest",
    "autozest.ru",
    "автозест",
  ]),
  {
    id: "avto-evro",
    name: "Авто-Евро",
    code: "EVRO",
    logoUrl: "/suppliers/avto-evro.png",
    apiKind: "autoeuro-json",
    source: "api",
    adapter: "autoeuro",
    authMode: "header",
    authHeaderName: "key",
    authQueryParam: "key",
    apiUrl: AUTOEURO_API_BASE,
    itemsPath: "DATA",
    deliveryDaysMoscow: 2,
    deliveryNote: "АвтоЕвро. Срок из delivery_time ответа search_items.",
    notes:
      "API v2 docs: https://api.autoeuro.ru/doc/v2. База https://api.autoeuro.ru/api/v2/json (Postman api2.ae — api7). Auth: header key=<API-ключ из ЛК shop.autoeuro.ru>. Методы: get_balance, get_deliveries, get_warehouses, get_payers, search_brands, search_items, create_order, get_orders, get_statuses. Для поиска обязателен delivery_key (из get_deliveries, подставится при «Проверить»). Лимит ~3000 search/сутки — каталог лучше прайс-файлом из ЛК.",
    aliases: ["авто-евро", "автоевро", "авто евро", "avto-evro", "autoeuro", "auto euro"],
  },
  filePreset("avtoimport", "Автоимпорт", "IMPORT", "avtoimport.png", [
    "автоимпорт",
    "авто импорт",
    "avtoimport",
  ]),
  filePreset("autokhadom", "AUTOKHADOM", "KHADOM", "autokhadom.png", [
    "autokhadom",
    "auto khadom",
    "автохадом",
  ]),
  filePreset("a-avto", "A-Авто", "AAVTO", "a-avto.png", ["a-авто", "a-avto", "аавто", "a avto"]),
  filePreset("avtooptima", "Автооптима", "OPTIMA", "avtooptima.png", [
    "автооптима",
    "авто оптима",
    "avtooptima",
    "новосибирск автооптима",
  ]),
  filePreset("avtorus", "Авторусь", "RUS", "avtorus.png", [
    "авторусь",
    "авто русь",
    "avtorus",
    "авторус",
  ]),
  filePreset("avtosputnik", "Автоспутник", "SPUTNIK", "avtosputnik.png", [
    "автоспутник",
    "авто спутник",
    "as автоспутник",
    "avtosputnik",
  ]),
  filePreset("avanta", "Аванта", "AVANTA", "avanta.png", ["аванта", "avanta", "ад аванта"]),
  filePreset("avtoformula", "АвтоФормула", "FORMULA", "avtoformula.png", [
    "автоформула",
    "авто формула",
    "avtoformula",
  ]),
  filePreset("avtogut", "Автогут", "GUT", "avtogut.png", ["автогут", "авто гут", "avtogut", "ag автогут"]),
  filePreset("autopriavok", "autopriavok.com", "PRIAVOK", "autopriavok.png", [
    "autopriavok",
    "autopriavok.com",
    "автоприавок",
  ]),
  filePreset("avto10", "AVTO10", "AVTO10", "avto10.png", ["avto10", "авто10", "авто 10"]),
  filePreset("baltkam", "Балткам", "BALTKAM", "baltkam.png", ["балткам", "baltkam", "балт кам"]),
  {
    id: "berg",
    name: "BERG",
    code: "BERG",
    logoUrl: "/suppliers/berg.png",
    apiKind: "berg-json",
    source: "api",
    adapter: "berg",
    authMode: "header",
    authHeaderName: "X-Berg-API-Key",
    authQueryParam: "apikey",
    apiUrl: BERG_API_BASE,
    itemsPath: "resources",
    deliveryDaysMoscow: 2,
    deliveryNote: "BERG. Срок из ответа get_stock / прайса.",
    notes:
      "API: https://api.berg.ru — header X-Berg-API-Key из ЛК berg.ru/api/keys. Probe/search: POST /v1.0/ordering/get_stock.json. Часто IP whitelist. Файл прайса тоже принимается.",
    aliases: ["berg", "берг", "od berg"],
  },
  filePreset("berlin-motors", "BERLIN MOTORS", "BERLIN", "berlin-motors.png", [
    "berlin motors",
    "berlinmotors",
    "берлин моторс",
  ]),
  filePreset("big1", "BiG1.RU", "BIG1", "big1.png", ["big1", "big1.ru", "биг1"]),
  filePreset("binom-avto", "Бином Авто", "BINOM", "binom-avto.png", [
    "бином авто",
    "бином",
    "binom",
    "binom avto",
  ]),
  filePreset("carreta", "CARRETA", "CARRETA", "carreta.png", ["carreta", "каррета", "карета"]),
  filePreset("chel-parts", "Chel Parts", "CHEL", "chel-parts.png", [
    "chel parts",
    "chelparts",
    "чел партс",
    "челparts",
  ]),
  filePreset("cto-parts", "CTO.PARTS.RU", "CTOPARTS", "cto-parts.png", [
    "cto.parts.ru",
    "cto parts",
    "ctoparts",
    "сто партс",
  ]),
  filePreset("passion-for-cars", "Passion for Cars", "PFCARS", "passion-for-cars.png", [
    "passion for cars",
    "passion cars",
    "passionforcars",
  ]),
  filePreset("igraru", "IGRA RU", "IGRARU", "igraru.png", ["igra ru", "igraru", "игра ru", "игра ру"]),
  filePreset("discount-parts", "DP Discount Parts", "DPDISC", "discount-parts.png", [
    "discount parts",
    "dp discount",
    "dp parts",
    "discountparts",
  ]),
  filePreset("donavto", "DONAVTO PART.RU", "DONAVTO", "donavto.png", [
    "donavto",
    "donavto part",
    "donavto part.ru",
    "донавто",
  ]),
  filePreset("dromex", "DROMEX.RU", "DROMEX", "dromex.png", ["dromex", "dromex.ru", "дромекс"]),
  filePreset("elbrus", "Эльбрус", "ELBRUS", "elbrus.png", ["эльбрус", "elbrus"]),
  filePreset("emex", "EMEX", "EMEX", "emex.png", ["emex", "емех", "эмекс"]),
  filePreset("euro-auto", "euro auto", "EUROAUTO", "euro-auto.png", [
    "euro auto",
    "euroauto",
    "евро авто",
    "евроавто",
  ]),
  filePreset("faeton37", "Faeton37", "FAETON", "faeton37.png", ["faeton37", "faeton", "фаэтон"]),
  filePreset("favorit", "FAVORIT", "FAVORIT", "favorit.png", ["favorit", "фаворит"]),
  filePreset("fenix", "Феникс", "FENIX", "fenix.png", ["феникс", "fenix", "phoenix"]),
  filePreset("fixauto", "FIXAUTO", "FIXAUTO", "fixauto.png", ["fixauto", "fix auto", "фиксавто"]),
  filePreset("formula1", "Formula1", "F1PARTS", "formula1.png", [
    "formula1",
    "formula 1",
    "формула1",
    "f1 parts",
  ]),
  {
    id: "forum-auto",
    name: "FORUM-AUTO",
    code: "FORUM",
    logoUrl: "/suppliers/forum-auto.png",
    apiKind: "forum-json",
    source: "api",
    adapter: "forum",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "login",
    apiUrl: FORUM_AUTO_API_BASE,
    itemsPath: "",
    deliveryDaysMoscow: 2,
    deliveryNote: "Forum-Auto. Срок из d_deliv ответа listgoods.",
    notes:
      "REST v2: https://api.forum-auto.ru/v2. KEY1=login, KEY2=pass (query). Probe: clientinfo. Live: listgoods?art=. Документация: api.forum-auto.ru/docs. Секреты в URL — не логировать.",
    aliases: ["forum-auto", "forum auto", "forumauto", "форум авто"],
  },
  filePreset("froza", "FROZA", "FROZA", "froza.png", ["froza", "фроза"]),
  filePreset("genesis-10f", "GENESIS-10F", "GENESIS", "genesis-10f.png", [
    "genesis-10f",
    "genesis 10f",
    "genesis10f",
    "генезис",
  ]),
  filePreset("gef-parts", "GEF PARTS", "GEF", "gef-parts.png", ["gef parts", "gefparts", "gef"]),
  filePreset("gpi", "GPI G'PARTS IMPORT", "GPI", "gpi.png", [
    "gpi",
    "gparts import",
    "g'parts",
    "джипиай",
  ]),
  filePreset("help-auto24", "Help-auto24.ru", "HELPAUTO", "help-auto24.png", [
    "help-auto24",
    "help-auto24.ru",
    "help auto24",
    "хелп авто",
  ]),
  filePreset("inpartsgroup", "INPARTSGROUP", "INPARTS", "inpartsgroup.png", [
    "inpartsgroup",
    "inparts group",
    "inparts",
    "инпартс",
  ]),
  filePreset("intercar", "Intercar", "INTERCAR", "intercar.png", ["intercar", "интеркар"]),
  filePreset("ironunit", "IRONUNIT", "IRONUNIT", "ironunit.png", ["ironunit", "iron unit", "айроньюнит"]),
  filePreset("gears", "Gears", "GEARS", "gears.png", ["gears", "шестерни", "2gears"]),
  filePreset("iwc", "IWC", "IWC", "iwc.png", ["iwc", "айдаблсю"]),
  {
    id: "ixora",
    name: "IXORA",
    code: "IXORA",
    logoUrl: "/suppliers/ixora.png",
    apiKind: "ixora-soap",
    source: "api",
    adapter: "ixora",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: IXORA_API_BASE,
    itemsPath: "DetailInfo",
    deliveryDaysMoscow: 2,
    deliveryNote: "Ixora. Срок из days ответа Find.",
    notes:
      "SOAP: https://ws.ixora-auto.ru/soap/ApiService.asmx. KEY1=AuthCode из кабинета. Probe: TestService/Find. Live: Find (Number, Maker, SubstFilter). orderreference нужен для заказа.",
    aliases: ["ixora", "иксора", "ixora auto parts"],
  },
  filePreset("ja-parts", "JA PARTS", "JAPARTS", "ja-parts.png", ["ja parts", "japarts", "джа партс"]),
  filePreset("jlr-detali", "JLR DETALI", "JLR", "jlr-detali.png", [
    "jlr detali",
    "jlr",
    "jaguar land rover",
    "джиэлар",
  ]),
  filePreset("just-auto-parts", "JUST AUTO PARTS", "JUSTAUTO", "just-auto-parts.png", [
    "just auto parts",
    "justauto",
    "джаст авто",
  ]),
  filePreset("ka-motors", "КА Моторс", "KAMOTORS", "ka-motors.png", [
    "ка моторс",
    "ka motors",
    "kamotors",
  ]),
  filePreset("km-h", "KM-H.RU", "KMH", "km-h.png", ["km-h.ru", "km-h", "км-х"]),
  filePreset("cockpit", "Кокпит", "COCKPIT", "cockpit.png", ["кокпит", "cockpit", "кокпит авто"]),
  filePreset("koleso", "Колесо", "KOLESO", "koleso.png", ["колесо", "koleso"]),
  filePreset("koreapart", "КореяПарт", "KOREA", "koreapart.png", [
    "кореяпарт",
    "корея парт",
    "koreapart",
    "korea part",
  ]),
  filePreset("leemancar", "Leemancar", "LEEMAN", "leemancar.png", ["leemancar", "leeman car", "лиманкар"]),
  filePreset("little-japan", "Little Japan", "LITJAPAN", "little-japan.png", [
    "little japan",
    "littlejapan",
    "литтл джапан",
  ]),
  filePreset("lynx", "LYNX", "LYNX", "lynx.png", ["lynx", "линкс"]),
  filePreset("mparts", "MParts", "MPARTS", "mparts.png", ["mparts", "m parts", "эмпартс"]),
  filePreset("man-trade", "MAN TRADE", "MANTRADE", "man-trade.png", [
    "man trade",
    "mantrade",
    "ман трейд",
    "мантрейд",
  ]),
  filePreset("mb-parts", "MB Parts", "MBPARTS", "mb-parts.png", ["mb parts", "mbparts", "мб партс"]),
  filePreset("mc-auto", "MC auto", "MCAUTO", "mc-auto.png", ["mc auto", "mcauto", "мс авто"]),
  filePreset("mp73", "MP73", "MP73", "mp73.png", ["mp73", "мп73"]),
  filePreset("mega-zap-auto", "MEGA-ZAP-AUTO", "MEGAZAP", "mega-zap-auto.png", [
    "mega-zap-auto",
    "megazap",
    "мега зап",
    "мегазап",
  ]),
  filePreset("megaros", "MEGAROS", "MEGAROS", "megaros.png", ["megaros", "мегарос"]),
  filePreset("mikado", "Микадо", "MIKADO", "mikado.png", ["микадо", "mikado"]),
  filePreset("mosteknorot", "MosTeknorot", "TEKNOROT", "mosteknorot.png", [
    "mosteknorot",
    "mos teknorot",
    "teknorot",
    "мостекнорот",
  ]),
  filePreset("moskvorechie", "Москворечье", "MSKRECH", "moskvorechie.png", [
    "москворечье",
    "москворечье опт",
    "moskvorechie",
  ]),
  filePreset("motexc", "MoTexC", "MOTEXC", "motexc.png", ["motexc", "motex", "мотекс"], {
    deliveryNote: "MoTexC. File-only stub — live API после доки от менеджера.",
    notes:
      "TODO live (file-only stub): публичной схемы API нет (motexc.ru — ключи/URL у менеджера; api.motexc.by swagger закрыт без доступа). Не угадывать endpoint'ы. После доки: adapter + probe/search/capture.",
  }),
  filePreset("mx-group", "MX group", "MXGROUP", "mx-group.png", [
    "mx group",
    "mxgroup",
    "мх групп",
    "mx-group",
  ]),
  filePreset("my-detal", "my-detal", "MYDETAL", "my-detal.png", [
    "my-detal",
    "mydetal",
    "май деталь",
  ]),
  filePreset("myparts86", "Myparts86", "MYPARTS86", "myparts86.png", [
    "myparts86",
    "my parts 86",
    "майпартс86",
  ]),
  filePreset("nord", "Норд", "NORD", "nord.png", ["норд", "nord auto", "nord"]),
  filePreset("novaya-logistika", "Новая логистика", "NOVLOG", "novaya-logistika.png", [
    "новая логистика",
    "новая>>>логистика",
    "novaya logistika",
  ]),
  filePreset("nextauto", "NEXTAUTO", "NEXTAUTO", "nextauto.png", [
    "nextauto",
    "next auto",
    "некстауто",
  ]),
  filePreset("nizhbel", "Нижбел", "NIZHBEL", "nizhbel.png", [
    "нижбел",
    "nizhbel",
    "ниж бел",
  ]),
  filePreset("oilcity", "oilCity", "OILCITY", "oilcity.png", [
    "oilcity",
    "oil city",
    "ойлсити",
    "ойл сити",
  ]),
  filePreset("omega", "Омега", "OMEGA", "omega.png", [
    "омега",
    "omega",
    "omega parts",
  ]),
  filePreset("osminog", "Осьминог", "OSMINOG", "osminog.png", [
    "осьминог",
    "osminog",
    "осминог",
  ]),
  filePreset("ostrov", "OSTROV", "OSTROV", "ostrov.png", ["ostrov", "остров", "ostrov auto"]),
  filePreset("partgrade", "PartGRADE", "PARTGRADE", "partgrade.png", [
    "partgrade",
    "part grade",
    "партгрейд",
  ]),
  filePreset("parteza", "PartezaAuto", "PARTEZA", "parteza.png", [
    "partezaauto",
    "parteza auto",
    "parteza",
    "партеза",
  ]),
  filePreset("partkom", "Партком", "PARTKOM", "partkom.png", [
    "партком",
    "partkom",
    "парт ком",
  ]),
  filePreset("parts-region", "PARTS REGION", "PARTSREG", "parts-region.png", [
    "parts region",
    "partsregion",
    "партс регион",
  ]),
  filePreset("partsib", "PartSib.ru", "PARTSIB", "partsib.png", [
    "partsib",
    "partsib.ru",
    "part sib",
    "партсиб",
  ]),
  filePreset("patriot-postavka", "Патриотпоставка", "PATRIOT", "patriot-postavka.png", [
    "патриотпоставка",
    "патриот поставка",
    "patriot postavka",
  ]),
  filePreset("pegas-avto", "Пегас Авто", "PEGAS", "pegas-avto.png", [
    "пегас авто",
    "pegas avto",
    "пегас",
  ]),
  filePreset("point", "POINT", "POINT", "point.png", ["point", "поинт", "point auto"]),
  filePreset("profit-liga", "Профит Лига", "PROFITLIGA", "profit-liga.png", [
    "профит лига",
    "profit liga",
    "профитлига",
  ]),
  filePreset("sale-parts", "sale-parts.ru", "SALEPARTS", "sale-parts.png", [
    "sale-parts.ru",
    "sale parts",
    "saleparts",
    "сейл партс",
  ]),
  filePreset("schoffer", "SCHOFFER", "SCHOFFER", "schoffer.png", [
    "schoffer",
    "шоффер",
    "schoffer auto",
  ]),
  filePreset("sellparts", "SellParts", "SELLPARTS", "sellparts.png", [
    "sellparts",
    "sell parts",
    "селлпартс",
  ]),
  filePreset("seven-cars", "7 seven cars", "SEVENCARS", "seven-cars.png", [
    "7 seven cars",
    "seven cars",
    "sevencars",
    "севен карс",
  ]),
  filePreset("stels-yug", "стелс-юг", "STELSYUG", "stels-yug.png", [
    "стелс-юг",
    "стелс юг",
    "stels-yug",
    "stels yug",
  ]),
  filePreset("stk-group", "STK GROUP", "STKGROUP", "stk-group.png", [
    "stk group",
    "stkgroup",
    "stk-group",
    "стк групп",
  ]),
  filePreset("pentosin", "PENTOSIN", "PENTOSIN", "pentosin.png", [
    "pentosin",
    "пентосин",
    "pentosin safety",
  ]),
  filePreset("stutzen", "Stutzen.ru", "STUTZEN", "stutzen.png", [
    "stutzen.ru",
    "stutzen",
    "штутцен",
  ]),
  {
    id: "shate-m",
    name: "ШАТЕ-М",
    code: "SHATEM",
    logoUrl: "/suppliers/shate-m.png",
    apiKind: "shate-json",
    source: "api",
    adapter: "shate",
    authMode: "bearer",
    authHeaderName: "Authorization",
    authQueryParam: "token",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "ШАТЕ-М. Срок из prices/search.",
    notes:
      "Docs: api-doc.shate-m.ru (rev 1.3). Host API выдаёт менеджер — укажите в URL. KEY1=Login или ApiKey, KEY2=Password (пусто если ApiKey). Probe: auth + locations. Live: articles/search → prices/search. Квоты проценки.",
    aliases: ["шате-м", "шате м", "shate-m", "shate m", "shatem"],
  },
  filePreset("sixth-gear", "Шестая передача", "SIXTHGEAR", "sixth-gear.png", [
    "шестая передача",
    "6 передача",
    "sixth gear",
    "sixth-gear",
  ]),
  filePreset("sps-zap", "SPS-ZAP", "SPSZAP", "sps-zap.png", [
    "sps-zap",
    "sps zap",
    "spszap",
    "спс-зап",
  ]),
  filePreset("stparts", "STparts", "STPARTS", "stparts.png", [
    "stparts",
    "st parts",
    "стпартс",
    "ст parts",
  ], {
    deliveryNote: "STparts. File-only stub — live API после доки от менеджера.",
    notes:
      "TODO live (file-only stub): публичной документации API нет (веб-проценка — у менеджера stparts.ru). Не угадывать контракт. После доки: adapter + probe/search/capture.",
  }),
  filePreset("tatparts", "TP TATPARTS", "TATPARTS", "tatparts.png", [
    "tp tatparts",
    "tatparts",
    "татпартс",
    "tp tat parts",
  ]),
  filePreset("tss", "TSS ГРУППА ПАРТНЁРОВ", "TSSGROUP", "tss.png", [
    "tss группа партнёров",
    "tss group",
    "tssgroup",
    "тсс группа",
    "tss",
  ]),
  filePreset("trinity-parts", "TRINITY PARTS", "TRINITY", "trinity-parts.png", [
    "trinity parts",
    "trinityparts",
    "тринити партс",
  ]),
  filePreset("trak-forum", "ТРАК-ФОРУМ AUTO PARTS", "TRAKFORUM", "trak-forum.png", [
    "трак-форум",
    "трак форум",
    "trak-forum",
    "trak forum",
    "трак-форум auto parts",
  ]),
  filePreset("turncar", "TURNCAR.ru", "TURNCAR", "turncar.png", [
    "turncar.ru",
    "turncar",
    "турнкар",
  ]),
  filePreset("yugavtodetal", "ЮГАВТОДЕТАЛЬ", "YUGDETAL", "yugavtodetal.png", [
    "югавтодеталь",
    "юг автодеталь",
    "yugavtodetal",
  ]),
  filePreset("uniqom", "UNIQUM", "UNIQOM", "uniqom.png", [
    "uniqum",
    "uniqom",
    "уникум",
  ]),
  filePreset("service-gear", "Сервис-шестерня", "SRVGEAR", "service-gear.png", [
    "сервис-шестерня",
    "сервис шестерня",
    "service-gear",
    "service gear",
  ]),
  filePreset("vin-parts", "VIN-PARTS.RU", "VINPARTS", "vin-parts.png", [
    "vin-parts.ru",
    "vin-parts",
    "vinparts",
    "вин-партс",
  ]),
  filePreset("vinttop", "VintTop", "VINTTOP", "vinttop.png", [
    "vinttop",
    "vint top",
    "винттоп",
  ]),
  filePreset("volvo77", "VOLVO 77", "VOLVO77", "volvo77.png", [
    "volvo 77",
    "volvo77",
    "вольво 77",
  ]),
  filePreset("voskhod", "ВОСХОД", "VOSKHOD", "voskhod.png", [
    "восход",
    "voskhod",
    "восход авто",
  ]),
  filePreset("vympel", "ВЫМПЕЛ", "VYMPEL", "vympel.png", [
    "вымпел",
    "vympel",
    "вымпел авто",
  ]),
  filePreset("yugtrendavto", "ЮгТрендАвто", "YUGTREND", "yugtrendavto.png", [
    "югтрендавто",
    "юг тренд авто",
    "yugtrendavto",
  ]),
  filePreset("yurbel", "Юрбел", "YURBEL", "yurbel.png", [
    "юрбел",
    "yurbel",
    "юр бел",
  ]),
  {
    id: "rossko",
    name: "Росско",
    code: "ROSSKO",
    logoUrl: "/suppliers/rossko.png",
    apiKind: "rossko-soap",
    source: "api",
    adapter: "rossko",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: ROSSKO_API_BASE,
    itemsPath: "items",
    deliveryDaysMoscow: 1,
    deliveryNote: "Склад Подольск. До Москвы обычно на следующий рабочий день.",
    notes:
      "SOAP v2.1 https://api.rossko.ru/service/v2.1: GetSearch, GetCheckoutDetails, GetCheckout, GetOrders, GetDeliveryDetails, GetSettlements, GetBrokenWave. KEY1+KEY2. Полный прайс — ZIP/CSV в «Прайсы».",
    aliases: ["rossko", "росско"],
  },
  {
    id: "abcp",
    name: "ABCP (сайт)",
    code: "ABCP",
    logoUrl: "",
    apiKind: "abcp-json",
    source: "api",
    adapter: "abcp",
    authMode: "query",
    authHeaderName: "X-Api-Key",
    authQueryParam: "userpsw",
    apiUrl: "",
    itemsPath: "",
    deliveryDaysMoscow: 2,
    deliveryNote: "ABCP online-склады. Срок из deliveryPeriod.",
    notes:
      "Public API: host из настроек сайта (пример demo.public.api.abcp.ru). KEY1=userlogin, KEY2=пароль (MD5 на лету). Live: GET /search/articles. Не путать с TS API / VINQU / crossbase.",
    aliases: ["abcp", "абцп", "public api abcp"],
  },
  {
    id: "autopiter",
    name: "Автопитер",
    code: "APITER",
    logoUrl: "/suppliers/autopiter.png",
    apiKind: "bearer",
    source: "api",
    adapter: "generic",
    authMode: "bearer",
    authHeaderName: "Authorization",
    authQueryParam: "token",
    apiUrl: "https://api.autopiter.ru/v1/prices",
    itemsPath: "data.products",
    deliveryDaysMoscow: 2,
    deliveryNote: "Склад СПб. До Москвы 1–2 дня, экспресс — ночь.",
    notes: "Bearer-токен. Вложенный JSON data.products, поля article/producer/cost.",
    aliases: ["автопитер", "autopiter", "auto piter", "autopiter.ru"],
  },
  {
    id: "exist",
    name: "Exist Wholesale",
    code: "EXIST",
    logoUrl: "/suppliers/exist.png",
    apiKind: "query",
    source: "api",
    adapter: "generic",
    authMode: "query",
    authHeaderName: "X-Api-Key",
    authQueryParam: "key",
    apiUrl: "https://api.exist.ru/prices",
    itemsPath: "",
    deliveryDaysMoscow: 3,
    deliveryNote: "Региональный склад. До Москвы 2–4 дня.",
    notes: "Ключ в query ?key=. Корневой массив, русские заголовки колонок.",
    aliases: ["exist", "экзист", "exist.ru", "exist ru"],
  },
];

export const CUSTOM_PRESETS: SupplierPreset[] = [
  {
    id: CUSTOM_API_ID,
    name: "Свой API",
    code: "API",
    logoUrl: "",
    apiKind: "generic-json",
    source: "api",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 2,
    deliveryNote: "",
    notes: "Любой JSON: URL, авторизация, путь к позициям и карта полей.",
    aliases: ["свой api", "custom", "json"],
  },
  {
    id: CUSTOM_FILE_ID,
    name: "Файл с названием",
    code: "FILE",
    logoUrl: "",
    apiKind: "file",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "",
    notes: "Задайте имя поставщика и загрузите CSV, XLSX, ZIP или XML.",
    aliases: ["файл", "file"],
  },
  {
    id: CUSTOM_EMAIL_ID,
    name: "Прайс на почту",
    code: "MAIL",
    logoUrl: "",
    apiKind: "email",
    source: "file",
    adapter: "generic",
    authMode: "header",
    authHeaderName: "X-Api-Key",
    authQueryParam: "apikey",
    apiUrl: "",
    itemsPath: "items",
    deliveryDaysMoscow: 3,
    deliveryNote: "",
    notes: "Поставщик с plus-адресом prajsy+код@sadparts.ru. Письмо распознаётся по теме, алиасу и вложению.",
    aliases: ["почта", "email", "mail"],
  },
];

export const ALL_PRESETS = [...SUPPLIER_PRESETS, ...CUSTOM_PRESETS];

export function presetById(id: string | undefined) {
  if (!id) return undefined;
  return ALL_PRESETS.find((item) => item.id === id);
}

function normalizeNeedle(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/[^a-z0-9а-я]+/gi, " ");
}

export function matchPreset(text: string): SupplierPreset | undefined {
  const needle = normalizeNeedle(text);
  if (!needle) return undefined;
  const catalog = SUPPLIER_PRESETS;
  const exact = catalog.find(
    (item) =>
      normalizeNeedle(item.name) === needle ||
      normalizeNeedle(item.code) === needle ||
      item.aliases.some((alias) => normalizeNeedle(alias) === needle),
  );
  if (exact) return exact;
  return catalog.find((item) => {
    const hay = [item.name, item.code, ...item.aliases].map(normalizeNeedle);
    return hay.some((alias) => alias && (needle.includes(alias) || alias.includes(needle)));
  });
}

export function emailAliasFor(code: string, mailbox = PINNED_PRICE_MAILBOX) {
  return plusAliasFor(code, mailbox);
}

export function emptySupplierFromPreset(preset: SupplierPreset, mailbox = PINNED_PRICE_MAILBOX): Supplier {
  return {
    id: crypto.randomUUID(),
    name: preset.id.startsWith("custom-") ? "" : preset.name,
    code: preset.id.startsWith("custom-") ? "" : preset.code,
    source: preset.source,
    adapter: preset.adapter,
    apiUrl: preset.apiUrl,
    apiKey: "",
    apiKey2: "",
    authMode: preset.authMode,
    authHeaderName: preset.authHeaderName,
    authQueryParam: preset.authQueryParam,
    itemsPath: preset.itemsPath,
    columnMap: { ...DEFAULT_COLUMN_MAP },
    notes: preset.notes,
    active: true,
    createdAt: new Date().toISOString(),
    deliveryDaysMoscow: preset.deliveryDaysMoscow,
    deliveryNote: preset.deliveryNote,
    ownerRole: "admin",
    lockedByAdmin: false,
    sharedWithOrgIds: [],
    presetId: preset.id,
    logoUrl: preset.logoUrl,
    emailAlias: emailAliasFor(preset.code || preset.id, mailbox),
    apiKind: preset.apiKind,
  };
}

export function logoForSupplier(supplier: Pick<Supplier, "logoUrl" | "presetId" | "name" | "code">) {
  if (supplier.logoUrl) return supplier.logoUrl;
  const preset =
    presetById(supplier.presetId) ||
    matchPreset(supplier.name || "") ||
    matchPreset(supplier.code || "");
  return preset?.logoUrl || "";
}

export function attachPresetMeta(supplier: Supplier): Supplier {
  const preset =
    presetById(supplier.presetId) ||
    matchPreset(supplier.name || "") ||
    matchPreset(supplier.code || "");
  const stale = /@prajsy\.local$/i.test(supplier.emailAlias ?? "");
  const alias = stale || !supplier.emailAlias
    ? emailAliasFor(supplier.code || preset?.code || supplier.name || "price")
    : supplier.emailAlias;
  if (!preset) {
    return {
      ...supplier,
      logoUrl: supplier.logoUrl ?? "",
      emailAlias: alias,
      apiKind: supplier.apiKind,
    };
  }
  return {
    ...supplier,
    presetId: supplier.presetId || preset.id,
    logoUrl: supplier.logoUrl || preset.logoUrl,
    emailAlias: alias,
    apiKind: supplier.apiKind || preset.apiKind,
  };
}

export function isSupplierConnected(supplier: Supplier) {
  if (!supplier.active) return false;
  // Probe OK = live API, даже при 0 поз. в файле
  if (supplier.lastProbeOk === true) return true;
  const rows = supplier.catalogCount ?? supplier.lastSyncCount ?? 0;
  if (rows > 0 && supplier.lastSyncStatus !== "error") return true;
  if (supplier.source === "api" || isLiveAdapter(supplier.adapter)) {
    const hasKey = Boolean(supplier.apiKey.trim()) || Boolean(supplier.apiKey2.trim());
    // Ключ есть, но probe не OK и файла нет — «добавлен», не «подключён»
    return hasKey && supplier.lastSyncStatus === "ok" && supplier.lastProbeOk !== false;
  }
  return false;
}
