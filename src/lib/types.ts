export type SupplierSource = "api" | "file" | "url" | "paste" | "manual" | "email";
export type ImportMode = "replace" | "merge";
export type AuthMode = "bearer" | "header" | "query";
export type AdapterKind =
  | "generic"
  | "demo"
  | "rossko"
  | "autoeuro"
  | "forum"
  | "shate"
  | "ixora"
  | "berg"
  | "abcp";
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
export type SyncStatus = "ok" | "error";
/** @see order-status.ts — legacy draft/assembled/sent + pipeline Parts Soft */
export type OrderStatus =
  | "draft"
  | "assembled"
  | "sent"
  | "processing"
  | "commit"
  | "v-zakaze"
  | "supplier-commit"
  | "transit"
  | "supplier-accept"
  | "prishlo"
  | "vydano"
  | "otkaz"
  | "snyat"
  | "vozvrat";
export type PaymentMethod = "cash" | "card" | "cashless";
export type MoneyDirection = "income" | "expense";
export type MoneyPurpose = "sale" | "purchase" | "salary" | "inventory" | "company" | "other";
export type BillPayStatus = "unpaid" | "partial" | "paid";
export type UserRole = "admin" | "organization" | "manager" | "client" | "guest";
export type AccountStatus = "pending_email" | "pending_key" | "active" | "blocked";
export type PriceView = "clean" | "retail" | "cost";
export type KeyStatus = "pending" | "active" | "revoked";
export type SupplierOwnerRole = "admin" | "organization";
export type ScheduleMark = "work" | "vacation" | "sick" | "timeoff" | "absent";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: AccountStatus;
  clientId?: string;
  organizationId?: string;
  issuedByUserId?: string;
  seeCost?: boolean;
  avatarUrl?: string;
  phone?: string;
  fio?: string;
  carMake?: string;
  carModel?: string;
  vin?: string;
  plate?: string;
  year?: string;
  color?: string;
  priceView?: PriceView;
}

export interface ActivityEvent {
  id: string;
  at: string;
  userId?: string;
  email?: string;
  role?: UserRole;
  clientId?: string;
  organizationId?: string;
  issuedByUserId?: string;
  action: string;
  detail: string;
  path?: string;
  sku?: string;
  brand?: string;
  offerId?: string;
  orderId?: string;
  buyPrice?: number;
  sellPrice?: number;
  stock?: number;
  deliveryDays?: number;
}

export const FIELD_KEYS = [
  "sku",
  "brand",
  "name",
  "oem",
  "category",
  "price",
  "currency",
  "stock",
  "warehouse",
  "multiplicity",
  "deliveryDays",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

export type ColumnMap = Record<FieldKey, string>;

export interface Supplier {
  id: string;
  name: string;
  code: string;
  source: SupplierSource;
  adapter: AdapterKind;
  demoSlug?: string;
  apiUrl: string;
  apiKey: string;
  apiKey2: string;
  authMode: AuthMode;
  authHeaderName: string;
  authQueryParam: string;
  itemsPath: string;
  columnMap: ColumnMap;
  notes: string;
  active: boolean;
  createdAt: string;
  deliveryDaysMoscow: number;
  deliveryNote: string;
  lastSyncAt?: string;
  lastSyncStatus?: SyncStatus;
  lastSyncError?: string;
  lastSyncCount?: number;
  catalogCount?: number;
  /** Последний live probe (API-ключ), не путать с импортом файла. */
  lastProbeAt?: string;
  lastProbeOk?: boolean;
  lastProbeCode?: string;
  lastProbeMessage?: string;
  lastProbeMethod?: string;
  lastProbeStatus?: number;
  rosskoDeliveryId?: string;
  rosskoAddressId?: string;
  /** АвтоЕвро delivery_key из get_deliveries (нужен для search_items). */
  deliveryKey?: string;
  /** АвтоЕвро payer_key из get_payers (для create_order). */
  payerKey?: string;
  /**
   * Переопределение статусов поставщика → наш pipeline
   * (как web_service_statuses в Parts Soft). Ключ — внешний код/название.
   * Только pipeline-коды (не draft/assembled/sent).
   */
  statusMap?: Partial<
    Record<
      string,
      | "processing"
      | "commit"
      | "v-zakaze"
      | "supplier-commit"
      | "transit"
      | "supplier-accept"
      | "prishlo"
      | "vydano"
      | "otkaz"
      | "snyat"
      | "vozvrat"
    >
  >;
  ownerRole?: SupplierOwnerRole;
  ownerId?: string;
  lockedByAdmin?: boolean;
  sharedWithOrgIds?: string[];
  presetId?: string;
  logoUrl?: string;
  emailAlias?: string;
  apiKind?: SupplierApiKind;
}

export interface Offer {
  id: string;
  supplierId: string;
  sku: string;
  brand: string;
  name: string;
  displayName?: string;
  oem: string;
  crossOems: string[];
  category: string;
  price: number;
  currency: string;
  stock: number;
  warehouse: string;
  multiplicity: number;
  deliveryDays: number;
  guid?: string;
  stockId?: string;
  vendorCode?: string;
  specs?: Record<string, string>;
  images?: string[];
  notes?: string;
  applicability?: string;
  prevPrice?: number;
  prevStock?: number;
  priceDelta?: number;
  stockDelta?: number;
  changedAt?: string;
  pairSide?: "L" | "R";
  pairSku?: string;
  updatedAt: string;
  source: SupplierSource;
  sellPrice?: number;
  costPrice?: number;
}

export interface SyncLog {
  id: string;
  supplierId: string;
  at: string;
  status: SyncStatus;
  imported: number;
  error?: string;
  source: SupplierSource;
  fileName?: string;
  label?: string;
  mode?: ImportMode;
}

export interface TelegramChat {
  id: string;
  title: string;
  username?: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  name: string;
  inn: string;
  phone: string;
  email?: string;
  notes: string;
  createdAt: string;
  createdByUserId: string;
  discountPercent: number;
  markupPercent?: number;
  bandMarkups?: Record<string, number>;
  priceBands?: PriceBand[];
  maxMarkup?: number;
  maxDiscountPercent?: number;
  accessKey?: string;
  accountStatus?: AccountStatus;
  priceView?: PriceView;
  managersCanEditSuppliers?: boolean;
  /** Админ забрал ключ: клиентами и их ценами управляет только он. */
  adminControlsClients?: boolean;
}

export interface AccessKeyRecord {
  id: string;
  key: string;
  role: UserRole;
  status: KeyStatus;
  issuedByUserId: string;
  issuedByRole: UserRole;
  organizationId?: string;
  userId?: string;
  clientId?: string;
  requestedByUserId?: string;
  requestedByEmail?: string;
  createdAt: string;
  revokedAt?: string;
  revokedByUserId?: string;
  incomePercent?: number;
  incomeFixed?: number;
  shiftRate?: number;
  markupPercent?: number;
  discountPercent?: number;
  maxMarkup?: number;
  owner?: KeyOwner;
}

export interface KeyOwner {
  name?: string;
  fio?: string;
  phone?: string;
  email?: string;
  carMake?: string;
  carModel?: string;
  vin?: string;
  plate?: string;
  year?: string;
  color?: string;
}

export interface ManagerMembership {
  id: string;
  userId: string;
  organizationId: string;
  incomePercent: number;
  incomeFixed: number;
  shiftRate: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleDay {
  date: string;
  userId: string;
  organizationId: string;
  mark: ScheduleMark;
  note?: string;
}

export interface ScheduleArchive {
  id: string;
  organizationId: string;
  year: number;
  days: ScheduleDay[];
  archivedAt: string;
}

/** Адрес доставки клиента. */
export interface ClientAddress {
  id: string;
  title: string;
  city?: string;
  street?: string;
  house?: string;
  office?: string;
  comment?: string;
  /** Подставляется по умолчанию при оформлении. */
  default?: boolean;
}

/** Авто в гараже клиента (ЛК). */
export interface ClientVehicle {
  id: string;
  make: string;
  model: string;
  vin?: string;
  plate?: string;
  year?: string;
  color?: string;
  /** Активное авто подставляется в новые заказы. */
  active?: boolean;
}

export interface Client {
  id: string;
  name: string;
  fio?: string;
  phone: string;
  inn: string;
  email?: string;
  discountPercent: number;
  markupPercent?: number;
  bandMarkups?: Record<string, number>;
  accessKey?: string;
  accountStatus?: AccountStatus;
  priceView?: PriceView;
  notes: string;
  createdAt: string;
  telegramChatId?: string;
  car?: string;
  vin?: string;
  plate?: string;
  year?: string;
  color?: string;
  carMake?: string;
  carModel?: string;
  /** Гараж: несколько авто. Поля car/vin сверху — активное. */
  vehicles?: ClientVehicle[];
  /** Адреса доставки (address-book). */
  addresses?: ClientAddress[];
  ownerUserId?: string;
  organizationId?: string;
  issuedByUserId?: string;
  maxMarkup?: number;
}

/** Событие смены статуса позиции (как order_status_logs в PS). */
export interface OrderLineStatusEvent {
  at: string;
  status: OrderStatus;
  userId?: string;
  note?: string;
}

export interface OrderLine {
  id: string;
  offerId: string;
  supplierId: string;
  sku: string;
  brand: string;
  name: string;
  oem: string;
  qty: number;
  buyPrice: number;
  currency: string;
  deliveryDays: number;
  warehouse: string;
  guid?: string;
  stockId?: string;
  vendorCode?: string;
  snapshotSell?: number;
  snapshotStock?: number;
  snapshotAt?: string;
  fulfillFrom?: "supplier" | "own";
  /** Статус позиции; в черновике обычно нет. */
  status?: OrderStatus;
  statusLog?: OrderLineStatusEvent[];
}

export interface Order {
  id: string;
  number: string;
  status: OrderStatus;
  clientId: string;
  markupPercent: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  lines: OrderLine[];
  externalIds?: string[];
  externalStatus?: string;
  externalMessage?: string;
  car?: string;
  vin?: string;
  plate?: string;
  year?: string;
  color?: string;
  paidAmount?: number;
  createdByUserId?: string;
  organizationId?: string;
  postedAt?: string;
  /** Когда выдали клиенту (статус vydano). */
  issuedAt?: string;
  /** Отгрузка клиенту (ТК / курьер). */
  shippedAt?: string;
  shipmentCarrier?: string;
  shipmentTracking?: string;
  shipmentAddressId?: string;
}

export interface PriceBand {
  id: string;
  min: number;
  max: number | null;
  markupPercent: number;
}

/** Тестовый конструктор витрины (костяк, без чужих шаблонов PS). */
export interface SiteConfig {
  enabled: boolean;
  brandName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  heroTitle: string;
  heroText: string;
  accent: string;
  showQuote: boolean;
  showCart: boolean;
  showOrders: boolean;
  showGarage: boolean;
  /** Привязка к организации (опционально). */
  organizationId?: string;
}

export interface AppSettings {
  telegramToken: string;
  telegramUsername: string;
  telegramPolling: boolean;
  telegramOffset: number;
  telegramSecret: string;
  markupPercent: number;
  moscowHubNote: string;
  priceBands: PriceBand[];
  guestPriceBands: PriceBand[];
  managerPriceBands: PriceBand[];
  sellerTitle: string;
  sellerAddress: string;
  vatPercent: number;
  telegramNotifyChatId: string;
  telegramChats: TelegramChat[];
  priceMailboxAddress: string;
  priceMailboxImapHost: string;
  priceMailboxImapPort: number;
  priceMailboxImapUser: string;
  priceMailboxImapPass: string;
  /** Витрина (тест). */
  site?: SiteConfig;
}

export interface PublicSettings {
  telegramConfigured: boolean;
  telegramUsername: string;
  telegramPolling: boolean;
  telegramTokenMasked: string;
  markupPercent: number;
  moscowHubNote: string;
  priceBands: PriceBand[];
  guestPriceBands: PriceBand[];
  managerPriceBands: PriceBand[];
  sellerTitle: string;
  sellerAddress: string;
  vatPercent: number;
  telegramNotifyChatId: string;
  telegramChats: TelegramChat[];
  organizationPriceBands?: PriceBand[];
  maxMarkup?: number | null;
  showAdminPricing?: boolean;
  priceMailboxAddress?: string;
  priceMailboxImapHost?: string;
  priceMailboxImapPort?: number;
  priceMailboxImapUser?: string;
  site?: SiteConfig;
}

export interface MoneyMovement {
  id: string;
  at: string;
  amount: number;
  method: PaymentMethod;
  direction: MoneyDirection;
  counterparty: string;
  comment: string;
  purpose?: MoneyPurpose;
  clientId?: string;
  orderId?: string;
  supplierId?: string;
  supplierBillId?: string;
  employeeUserId?: string;
  organizationId?: string;
  createdAt: string;
}

export interface SupplierBill {
  id: string;
  number: string;
  supplierId: string;
  amount: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseStatus = "draft" | "posted";
export type WarehouseDocKind = "in" | "out";
export type FulfillFrom = "supplier" | "own";

export interface PurchaseLine {
  id: string;
  sku: string;
  brand: string;
  name: string;
  qty: number;
  warehouse: string;
  buyPrice?: number;
}

export interface PurchaseOrder {
  id: string;
  number: string;
  status: PurchaseStatus;
  supplierId: string;
  organizationId?: string;
  ownerUserId: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
  postedAt?: string;
  lines: PurchaseLine[];
}

export interface WarehouseLot {
  id: string;
  sku: string;
  brand: string;
  name: string;
  qty: number;
  warehouse: string;
  organizationId?: string;
}

export interface WarehouseDocLine {
  sku: string;
  brand: string;
  qty: number;
  warehouse: string;
}

export interface WarehouseDoc {
  id: string;
  kind: WarehouseDocKind;
  number: string;
  at: string;
  party: string;
  supplierId?: string;
  clientId?: string;
  orderId?: string;
  purchaseId?: string;
  organizationId?: string;
  createdByUserId: string;
  lines: WarehouseDocLine[];
}

export type SupplierRequestStatus = "pending" | "approved" | "rejected";

export interface SupplierRequest {
  id: string;
  createdAt: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByEmail: string;
  organizationId?: string;
  name: string;
  comment: string;
  presetId?: string;
  fileName?: string;
  /** Относительный путь в data/, только на сервере. Клиенту не отдаём. */
  filePath?: string;
  status: SupplierRequestStatus;
  adminNote?: string;
  reviewedAt?: string;
  reviewedByUserId?: string;
  supplierId?: string;
}

export interface StoreSnapshot {
  version: number;
  suppliers: Supplier[];
  offers: Offer[];
  logs: SyncLog[];
  clients: Client[];
  orders: Order[];
  moneyMovements: MoneyMovement[];
  supplierBills: SupplierBill[];
  organizations: Organization[];
  purchases: PurchaseOrder[];
  warehouseLots: WarehouseLot[];
  warehouseDocs: WarehouseDoc[];
  managerMemberships: ManagerMembership[];
  scheduleDays: ScheduleDay[];
  scheduleArchives: ScheduleArchive[];
  supplierRequests: SupplierRequest[];
}

export interface ParsedTable {
  headers: string[];
  rows: Record<string, string>[];
  total: number;
  warnings?: string[];
}

export const DEFAULT_COLUMN_MAP: ColumnMap = {
  sku: "sku",
  brand: "brand",
  name: "name",
  oem: "oem",
  category: "category",
  price: "price",
  currency: "currency",
  stock: "stock",
  warehouse: "warehouse",
  multiplicity: "multiplicity",
  deliveryDays: "deliveryDays",
};

export const CATEGORIES = [
  "Масла и жидкости",
  "Фильтры",
  "Тормозная система",
  "Подвеска и рулевое",
  "Двигатель",
  "Электрика и зажигание",
  "Охлаждение",
  "Трансмиссия",
  "Кузов и оптика",
  "Расходники",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface ImportHistoryItem {
  id: string;
  at: string;
  supplierId: string;
  label: string;
  fileName: string;
  mode: ImportMode;
  imported: number;
  skipped: number;
  snapshotFile?: string;
  warnings?: string[];
  rolledBackFrom?: string;
}

export interface EmailInboxItem {
  id: string;
  at: string;
  from: string;
  to: string;
  subject: string;
  fileName: string;
  supplierId?: string;
  supplierName?: string;
  presetId?: string;
  imported: number;
  skipped?: number;
  status: "ok" | "error" | "unmatched";
  error?: string;
}
