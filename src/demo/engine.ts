/**
 * Browser-side stand-in for the TradeCore API.
 *
 * It speaks the same contract as the real API (paths, DTO shapes, status codes, messages
 * in the visitor's language) and follows the same rules: moving weighted average cost, separate IQD/USD ledgers,
 * credit limits, role checks, idempotency keys and row versions. It is pure: `dispatch` mutates the
 * database object it is given and throws `Problem` on failure; the caller discards the object then,
 * which is what makes each request atomic.
 */
import type { AuthUserDto } from '@/lib/apiClient';
import type { Currency } from '@/types/trade';
import { getLang, sampleText, t } from '@/lib/i18n';

export const DB_VERSION = 1;
const DAY = 86_400_000;
const IRAQ_OFFSET = 3 * 3_600_000;
const MAX_IDEMPOTENCY_RECORDS = 200;
export const TENANT_NAME = 'شركة الواحة للتجارة العامة (بيانات تجريبية)';

export type Role = AuthUserDto['role'];
type Balances = Record<Currency, number>;

export interface DbWarehouse { id: string; name: string; location: string; isActive: boolean }
export interface DbProduct {
  id: string; sku: string; barcode: string | null; name: string; uom: string;
  iqdPrice: number; usdPrice: number; reorderLevel: number; isArchived: boolean; rowVersion: number;
  costCurrency: Currency; avgCost: number; costVersion: number;
  stock: Record<string, { qty: number; version: number }>;
}
export interface DbCustomer {
  id: string; name: string; city: string; iqdCreditLimit: number; usdCreditLimit: number;
  isActive: boolean; balance: Balances;
}
export interface DbSupplier {
  id: string; name: string; contact: string; isActive: boolean; balance: Balances;
  lastPayment: Partial<Record<Currency, string>>;
}
export interface DbSaleLine { productId: string; quantity: number; unitPrice: number; unitCostAtSale: number; lineTotal: number }
export interface DbSale {
  id: string; invoiceNumber: string; customerId: string; warehouseId: string; currencyCode: Currency;
  exchangeRate: number; totalAmount: number; paidAmount: number; remainingAmount: number; totalCostAtSale: number;
  creditOverrideApproved: boolean; isReturned: boolean; createdAtUtc: string; lines: DbSaleLine[];
}
export type DbPurchaseStatus = 'Unallocated' | 'PartiallySold' | 'Voided' | 'CreditNoteIssued';
export interface DbPurchaseLine {
  productId: string; quantity: number; unitCost: number; unitCostInCostCurrency: number;
  preReceiptQuantity: number; preReceiptMwac: number; receiptVersion: number; lineTotal: number;
}
export interface DbPurchase {
  id: string; invoiceNumber: string; supplierId: string; warehouseId: string; currencyCode: Currency;
  exchangeRate: number; totalAmount: number; paidAmount: number; remainingAmount: number;
  status: DbPurchaseStatus; voidPaymentCheckpoint: string | null; createdAtUtc: string; lines: DbPurchaseLine[];
}
export interface DbLedgerEntry {
  id: string; partyId: string; currencyCode: Currency; referenceNumber: string; description: string;
  debit: number; credit: number; runningBalance: number; createdAtUtc: string;
}
export type MovementType =
  | 'PurchaseIn' | 'SaleOut' | 'TransferOut' | 'TransferIn' | 'SalesReturnIn'
  | 'PurchaseVoidOut' | 'PurchaseReturnOut' | 'AdjustmentIn' | 'AdjustmentOut';
export interface DbMovement {
  id: string; productId: string; warehouseId: string; type: MovementType; quantity: number;
  unitCostSnapshot: number; referenceNumber: string; createdAtUtc: string;
}
export interface DbStocktake {
  id: string; warehouseId: string; status: 'PendingReview' | 'Approved'; createdAtUtc: string; approvedAtUtc: string | null;
  lines: Array<{ productId: string; bookQuantity: number; bookVersion: number; countedQuantity: number; varianceQuantity: number }>;
}
export interface DemoDb {
  version: number;
  /** Baghdad calendar day of the seed. Untouched data is re-seeded on a later day so it stays current. */
  seededOn: string;
  touched: boolean;
  seq: number;
  warehouses: DbWarehouse[];
  products: DbProduct[];
  customers: DbCustomer[];
  suppliers: DbSupplier[];
  sales: DbSale[];
  purchases: DbPurchase[];
  customerLedger: DbLedgerEntry[];
  supplierLedger: DbLedgerEntry[];
  movements: DbMovement[];
  stocktakes: DbStocktake[];
  idempotency: Array<{ op: string; key: string; hash: string; status: number; body: unknown }>;
}

export function emptyDb(seededOn: string): DemoDb {
  return {
    version: DB_VERSION, seededOn, touched: false, seq: 0,
    warehouses: [], products: [], customers: [], suppliers: [], sales: [], purchases: [],
    customerLedger: [], supplierLedger: [], movements: [], stocktakes: [], idempotency: [],
  };
}

export class Problem extends Error {
  readonly status: number;
  readonly title: string;
  readonly errors?: Record<string, string[]>;

  constructor(status: number, title: string, detail: string, errors?: Record<string, string[]>) {
    super(detail);
    this.status = status;
    this.title = title;
    this.errors = errors;
  }
}
const invalid = (detail: string, errors: Record<string, string[]> = {}) =>
  new Problem(400, t('خطأ في التحقق من البيانات'), detail, errors);
const forbidden = (detail: string) => new Problem(403, t('غير مصرح بالوصول'), detail);
const notFound = (detail: string) => new Problem(404, t('غير موجود'), detail);
const conflict = (detail: string) => new Problem(409, t('تعارض في البيانات'), detail);

// ---- numbers (MoneyMath) ------------------------------------------------------------------

/** Half away from zero, on the decimal value the user sees rather than its binary approximation. */
export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  const rounded = Math.floor(scaled + 0.5) / factor;
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}
const money = (value: number, currency: Currency) => round(value, currency === 'IQD' ? 0 : 2);
const cost = (value: number) => round(value, 4);
const quantity = (value: number) => round(value, 3);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const fits = (value: number, decimals: number) => value === round(value, decimals);
const isMoney = (value: unknown, currency: Currency): value is number =>
  isNumber(value) && value >= 0 && fits(value, currency === 'IQD' ? 0 : 2);
const isQuantity = (value: unknown): value is number => isNumber(value) && value > 0 && fits(value, 3);

function mwac(currentQty: number, currentAvg: number, incomingQty: number, incomingCost: number): number {
  if (incomingQty <= 0) return cost(currentAvg);
  if (currentQty <= 0) return cost(incomingCost);
  return cost((currentQty * currentAvg + incomingQty * incomingCost) / (currentQty + incomingQty));
}

// ---- request plumbing ---------------------------------------------------------------------

export interface DemoRequest {
  method: string;
  /** Path after /api/v1, with its query string. */
  path: string;
  // The bodies come from the app's own typed client; every handler still validates what it reads.
  body?: any;
  idempotencyKey?: string;
}
export interface DemoResult { status: number; body?: unknown }
export interface DemoContext { db: DemoDb; role: Role; now: number; newId: () => string }

interface Handler {
  method: string;
  pattern: RegExp;
  roles?: Role[];
  run: (ctx: DemoContext, req: DemoRequest, id: string, query: URLSearchParams) => DemoResult;
}

const ok = (body: unknown): DemoResult => ({ status: 200, body });
const created = (body: unknown): DemoResult => ({ status: 201, body });
const noContent: DemoResult = { status: 204 };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const iso = (ctx: DemoContext) => new Date(ctx.now).toISOString();
const shortId = (id: string) => id.replaceAll('-', '').slice(0, 6).toUpperCase();
const stamp = (ctx: DemoContext) => iso(ctx).slice(0, 10).replaceAll('-', '');
const versionToken = (version: number) => btoa(String(version).padStart(8, '0'));
const byName = <T extends { name: string }>(rows: T[]) =>
  [...rows].sort((a, b) => sampleText(a.name).localeCompare(sampleText(b.name), getLang()));
const newestFirst = <T extends { createdAtUtc: string }>(rows: T[]) =>
  [...rows].reverse().sort((a, b) => (a.createdAtUtc < b.createdAtUtc ? 1 : a.createdAtUtc > b.createdAtUtc ? -1 : 0));
const localDay = (utcMs: number) => Math.floor((utcMs + IRAQ_OFFSET) / DAY);
const dayText = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const baghdadDate = (utcMs: number) => dayText(localDay(utcMs));

function requireKey(req: DemoRequest) {
  if (!req.idempotencyKey?.trim() || req.idempotencyKey.length > 128)
    throw invalid(t('معرف منع التكرار (Idempotency-Key) مطلوب.'), { idempotencyKey: [t('معرف منع التكرار (Idempotency-Key) مطلوب.')] });
}

/** Same key and payload replays the first answer; same key with another payload is a conflict. */
function once(ctx: DemoContext, req: DemoRequest, op: string, run: () => DemoResult): DemoResult {
  const key = req.idempotencyKey?.trim();
  if (!key) return run();
  const hash = JSON.stringify([req.path, req.body ?? null]);
  const previous = ctx.db.idempotency.find((r) => r.op === op && r.key === key);
  if (previous) {
    if (previous.hash !== hash) throw conflict(t('تم استخدام نفس مفتاح العملية مع بيانات مختلفة.'));
    return { status: previous.status, body: previous.body };
  }
  const result = run();
  ctx.db.idempotency.push({ op, key, hash, status: result.status, body: result.body });
  if (ctx.db.idempotency.length > MAX_IDEMPOTENCY_RECORDS) ctx.db.idempotency.shift();
  return result;
}

// ---- stock helpers ------------------------------------------------------------------------

const totalStock = (p: DbProduct) => quantity(Object.values(p.stock).reduce((sum, s) => sum + s.qty, 0));
const stockIn = (p: DbProduct, warehouseId: string) => p.stock[warehouseId]?.qty ?? 0;
const inventoryVersion = (p: DbProduct) => Math.max(p.costVersion, ...Object.values(p.stock).map((s) => s.version));

function moveStock(
  ctx: DemoContext, product: DbProduct, warehouseId: string, delta: number, type: MovementType,
  referenceNumber: string, unitCostSnapshot = product.avgCost,
) {
  product.stock[warehouseId] = { qty: quantity(stockIn(product, warehouseId) + delta), version: ++ctx.db.seq };
  ctx.db.movements.push({
    id: ctx.newId(), productId: product.id, warehouseId, type, quantity: Math.abs(delta),
    unitCostSnapshot, referenceNumber, createdAtUtc: iso(ctx),
  });
}
function setCost(ctx: DemoContext, product: DbProduct, avgCost: number) {
  product.avgCost = avgCost;
  product.costVersion = ++ctx.db.seq;
}
/** The rate is always IQD per 1 USD. */
function convertCost(value: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return cost(value);
  return from === 'USD' ? cost(value * rate) : cost(value / rate);
}

function activeProduct(ctx: DemoContext, id: unknown): DbProduct {
  const product = ctx.db.products.find((p) => p.id === id && !p.isArchived);
  if (!product) throw notFound(t('الصنف غير موجود أو مؤرشف.'));
  return product;
}
function activeWarehouse(ctx: DemoContext, id: unknown, message = t('المخزن غير موجود أو مؤرشف.')): DbWarehouse {
  const warehouse = ctx.db.warehouses.find((w) => w.id === id && w.isActive);
  if (!warehouse) throw notFound(message);
  return warehouse;
}
const warehouseName = (ctx: DemoContext, id: string) => ctx.db.warehouses.find((w) => w.id === id)?.name ?? '';

function addLedger(
  ctx: DemoContext, side: 'customerLedger' | 'supplierLedger', party: DbCustomer | DbSupplier, currencyCode: Currency,
  delta: number, entry: Pick<DbLedgerEntry, 'referenceNumber' | 'description' | 'debit' | 'credit'>,
): DbLedgerEntry {
  party.balance[currencyCode] = money(party.balance[currencyCode] + delta, currencyCode);
  const row: DbLedgerEntry = {
    id: ctx.newId(), partyId: party.id, currencyCode, ...entry,
    runningBalance: party.balance[currencyCode], createdAtUtc: iso(ctx),
  };
  ctx.db[side].push(row);
  return row;
}

// ---- DTOs ---------------------------------------------------------------------------------

const productDto = (p: DbProduct) => ({
  id: p.id, sku: p.sku, barcode: p.barcode, name: p.name, uom: p.uom, iqdPrice: p.iqdPrice, usdPrice: p.usdPrice,
  reorderLevel: p.reorderLevel, costCurrencyCode: p.costCurrency, averageUnitCost: p.avgCost, totalStock: totalStock(p),
  warehouseStock: Object.fromEntries(Object.entries(p.stock).map(([id, s]) => [id, s.qty])),
  rowVersion: versionToken(p.rowVersion),
  warehouseStockVersions: Object.fromEntries(Object.entries(p.stock).map(([id, s]) => [id, versionToken(s.version)])),
});
const customerDto = (c: DbCustomer) => ({
  id: c.id, name: c.name, city: c.city, iqdCreditLimit: c.iqdCreditLimit, usdCreditLimit: c.usdCreditLimit,
  balanceIqd: c.balance.IQD, balanceUsd: c.balance.USD, isActive: c.isActive,
});
const supplierDto = (s: DbSupplier) => ({
  id: s.id, name: s.name, contact: s.contact, balanceIqd: s.balance.IQD, balanceUsd: s.balance.USD, isActive: s.isActive,
});
const saleDto = (ctx: DemoContext, { lines, exchangeRate: _rate, ...s }: DbSale) => ({
  ...s,
  customerName: ctx.db.customers.find((c) => c.id === s.customerId)?.name ?? '',
  warehouseName: warehouseName(ctx, s.warehouseId),
  lines: lines.map((l) => ({ ...l, productName: ctx.db.products.find((p) => p.id === l.productId)?.name ?? '' })),
});
const purchaseDto = (ctx: DemoContext, p: DbPurchase) => ({
  id: p.id, invoiceNumber: p.invoiceNumber, supplierId: p.supplierId,
  supplierName: ctx.db.suppliers.find((s) => s.id === p.supplierId)?.name ?? '',
  warehouseId: p.warehouseId, warehouseName: warehouseName(ctx, p.warehouseId), currencyCode: p.currencyCode,
  totalAmount: p.totalAmount, paidAmount: p.paidAmount, remainingAmount: p.remainingAmount,
  itemCount: p.lines.length, status: p.status, createdAtUtc: p.createdAtUtc,
});
const stocktakeDto = (s: DbStocktake) => ({
  id: s.id, warehouseId: s.warehouseId, status: s.status, createdAtUtc: s.createdAtUtc, approvedAtUtc: s.approvedAtUtc,
  lines: s.lines.map(({ bookVersion: _version, ...line }) => line),
});

function paged<T extends { createdAtUtc: string }>(rows: T[], query: URLSearchParams, map: (row: T) => unknown) {
  const page = Math.max(1, Number(query.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('pageSize')) || 50));
  return ok({
    items: newestFirst(rows).slice((page - 1) * pageSize, page * pageSize).map(map),
    page, pageSize, totalCount: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
  });
}

// ---- warehouses and products --------------------------------------------------------------

function warehouseFields(ctx: DemoContext, body: any, selfId?: string) {
  const name = text(body?.name);
  const location = text(body?.location);
  if (!name) throw invalid(t('بيانات المخزن غير صالحة.'), { name: [t('اسم المخزن مطلوب.')] });
  if (name.length > 150) throw invalid(t('بيانات المخزن غير صالحة.'), { name: [t('اسم المخزن يجب ألا يتجاوز 150 حرفاً.')] });
  if (location.length > 200) throw invalid(t('بيانات المخزن غير صالحة.'), { location: [t('موقع المخزن يجب ألا يتجاوز 200 حرف.')] });
  if (ctx.db.warehouses.some((w) => w.name === name && w.id !== selfId)) throw conflict(t('يوجد مخزن بنفس الاسم ({0}) مسبقاً.', sampleText(name)));
  return { name, location };
}

function productFields(ctx: DemoContext, body: any, selfId?: string) {
  const errors: Record<string, string[]> = {};
  const name = text(body?.name);
  const sku = text(body?.sku);
  const barcode = text(body?.barcode) || null;
  const reorderLevel = body?.reorderLevel ?? 10;
  if (!name) errors.name = [t('يرجى إدخال اسم الصنف.')];
  if (!sku) errors.sku = [t('يرجى إدخال رمز الصنف (SKU).')];
  if (!isMoney(body?.iqdPrice, 'IQD') || body.iqdPrice <= 0) errors.iqdPrice = [t('سعر البيع (د.ع) يجب أن يكون عدداً صحيحاً أكبر من صفر.')];
  if (!isMoney(body?.usdPrice, 'USD')) errors.usdPrice = [t('سعر البيع ($) غير صالح.')];
  if (!isNumber(reorderLevel) || reorderLevel < 0 || !fits(reorderLevel, 3))
    errors.reorderLevel = [t('حد إعادة الطلب يجب أن يكون صفراً أو أكثر وبحد أقصى 3 منازل عشرية.')];
  if (Object.keys(errors).length) throw invalid(t('بيانات الصنف غير صالحة.'), errors);

  const others = ctx.db.products.filter((p) => p.id !== selfId);
  if (others.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) throw conflict(t('رمز الصنف ({0}) مستخدم مسبقاً لصنف آخر.', sku));
  if (barcode && others.some((p) => p.barcode === barcode)) throw conflict(t('الباركود ({0}) مستخدم مسبقاً لصنف آخر.', barcode));
  return { name, sku, barcode, reorderLevel: reorderLevel as number, iqdPrice: body.iqdPrice as number, usdPrice: body.usdPrice as number };
}

function createProduct(ctx: DemoContext, req: DemoRequest): DemoResult {
  const initial = req.body?.initialUnitCost ?? 0;
  if (!isNumber(initial) || initial < 0 || !fits(initial, 4))
    throw invalid(t('بيانات الصنف غير صالحة.'), { initialUnitCost: [t('تكلفة الوحدة يجب أن تكون صفراً أو أكثر وبحد أقصى 4 منازل عشرية.')] });
  const product: DbProduct = {
    id: ctx.newId(), ...productFields(ctx, req.body), uom: text(req.body.uom) || 'كرتون', isArchived: false,
    rowVersion: ++ctx.db.seq, costCurrency: req.body.costCurrencyCode === 'USD' ? 'USD' : 'IQD',
    avgCost: initial, costVersion: ++ctx.db.seq, stock: {},
  };
  ctx.db.products.push(product);
  return created(productDto(product));
}

function updateProduct(ctx: DemoContext, req: DemoRequest, id: string): DemoResult {
  if (!text(req.body?.rowVersion))
    throw invalid(t('بيانات تعديل الصنف غير صالحة.'), { rowVersion: [t('رمز التزامن (RowVersion) مطلوب لحماية التعديل المتزامن.')] });
  const product = ctx.db.products.find((p) => p.id === id);
  if (!product) throw notFound(t('الصنف المحدد غير موجود.'));
  if (product.isArchived) throw conflict(t('لا يمكن تعديل صنف مؤرشف.'));
  if (req.body.rowVersion !== versionToken(product.rowVersion))
    throw conflict(t('تم تعديل الصنف من مستخدم آخر (تعارض RowVersion). حدّث البيانات وأعد المحاولة.'));
  Object.assign(product, productFields(ctx, req.body, id), {
    uom: text(req.body.uom) || product.uom, rowVersion: ++ctx.db.seq,
  });
  return ok(productDto(product));
}

function adjustStock(ctx: DemoContext, req: DemoRequest): DemoResult {
  const { productId, warehouseId, adjustmentType, quantity: qty } = req.body ?? {};
  const reason = text(req.body?.reasonCode).toUpperCase();
  const errors: Record<string, string[]> = {};
  if (adjustmentType !== 'AdjustmentIn' && adjustmentType !== 'AdjustmentOut')
    errors.adjustmentType = [t('نوع التسوية يجب أن يكون AdjustmentIn أو AdjustmentOut فقط.')];
  if (!isQuantity(qty)) errors.quantity = [t('كمية التسوية يجب أن تكون أكبر من صفر وبحد أقصى 3 منازل عشرية.')];
  if (!reason || reason.length > 40) errors.reasonCode = [t('رمز سبب التسوية مطلوب (1-40 حرفاً).')];
  if (!text(req.body?.notes) || text(req.body.notes).length > 250) errors.notes = [t('ملاحظات سبب التسوية مطلوبة (1-250 حرفاً).')];
  if (Object.keys(errors).length) throw invalid(t('بيانات التسوية المخزنية غير صالحة.'), errors);
  const product = activeProduct(ctx, productId);
  activeWarehouse(ctx, warehouseId);
  const available = stockIn(product, warehouseId);
  const delta = adjustmentType === 'AdjustmentIn' ? qty : -qty;
  if (available + delta < 0) throw conflict(t('لا يمكن تنفيذ تسوية صرف تتجاوز الرصيد المتوفر ({0}).', available));
  const movementId = ctx.newId();
  const referenceNumber = `ADJ-${reason}-${shortId(movementId)}`;
  moveStock(ctx, product, warehouseId, delta, adjustmentType, referenceNumber);
  return created({
    movementId, productId, warehouseId, adjustmentType, quantity: qty,
    newBalance: stockIn(product, warehouseId), referenceNumber, createdAtUtc: iso(ctx),
  });
}

function transferStock(ctx: DemoContext, req: DemoRequest): DemoResult {
  const { productId, fromWarehouseId, toWarehouseId, quantity: qty } = req.body ?? {};
  if (fromWarehouseId === toWarehouseId)
    throw invalid(t('بيانات التحويل المخزني غير صالحة.'), { destinationWarehouseId: [t('لا يمكن اختيار نفس المخزن كمصدر ووجهة للتحويل.')] });
  if (!isQuantity(qty))
    throw invalid(t('بيانات التحويل المخزني غير صالحة.'), { quantity: [t('كمية النقل يجب أن تكون أكبر من صفر وبحد أقصى ٣ منازل عشرية.')] });
  const product = activeProduct(ctx, productId);
  activeWarehouse(ctx, fromWarehouseId, t('المخزن المصدر غير موجود أو مؤرشف.'));
  activeWarehouse(ctx, toWarehouseId, t('المخزن الوجهة غير موجود أو مؤرشف.'));
  const available = stockIn(product, fromWarehouseId);
  if (qty > available) throw conflict(t('كمية النقل ({0}) تتجاوز الرصيد المتوفر في المخزن المصدر ({1}).', qty, available));
  const transferId = ctx.newId();
  const referenceNumber = `TRF-${stamp(ctx)}-${shortId(transferId)}`;
  moveStock(ctx, product, fromWarehouseId, -qty, 'TransferOut', referenceNumber);
  moveStock(ctx, product, toWarehouseId, qty, 'TransferIn', referenceNumber);
  return created({
    transferId, productId, sourceWarehouseId: fromWarehouseId, destinationWarehouseId: toWarehouseId, quantity: qty,
    sourceRemainingQuantity: stockIn(product, fromWarehouseId), destinationNewQuantity: stockIn(product, toWarehouseId),
    createdAtUtc: iso(ctx),
  });
}

const STALE_COUNT = 'تغيّر المخزون أو تعذّر التحقق منه. أعد الجرد قبل الاعتماد.';
const bookVersion = (p: DbProduct, warehouseId: string) => p.stock[warehouseId]?.version ?? 0;
const bookToken = (version: number) => (version === 0 ? '' : versionToken(version));

function submitStocktake(ctx: DemoContext, req: DemoRequest): DemoResult {
  const { warehouseId, items } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0)
    throw invalid(t('بيانات ورقة الجرد غير صالحة.'), { items: [t('يجب إدخال صنف واحد على الأقل للجرد.')] });
  if (new Set(items.map((i) => i.productId)).size !== items.length)
    throw invalid(t('بيانات ورقة الجرد غير صالحة.'), { items: [t('لا يمكن تكرار الصنف في ورقة الجرد.')] });
  activeWarehouse(ctx, warehouseId);
  const session: DbStocktake = {
    id: ctx.newId(), warehouseId, status: 'PendingReview', createdAtUtc: iso(ctx), approvedAtUtc: null,
    lines: items.map((item) => {
      const counted = item.countedQuantity;
      if (!isNumber(counted) || counted < 0 || !fits(counted, 3))
        throw invalid(t('بيانات ورقة الجرد غير صالحة.'), { items: [t('العدّ الفعلي يجب أن يكون غير سالب وبحد أقصى ٣ منازل عشرية.')] });
      const product = activeProduct(ctx, item.productId);
      const version = bookVersion(product, warehouseId);
      if (typeof item.bookRowVersion === 'string' && item.bookRowVersion !== bookToken(version)) throw conflict(t(STALE_COUNT));
      const bookQuantity = stockIn(product, warehouseId);
      return {
        productId: product.id, bookQuantity, bookVersion: version, countedQuantity: counted,
        varianceQuantity: quantity(counted - bookQuantity),
      };
    }),
  };
  ctx.db.stocktakes.push(session);
  return created(stocktakeDto(session));
}

function approveStocktake(ctx: DemoContext, _req: DemoRequest, id: string): DemoResult {
  const session = ctx.db.stocktakes.find((s) => s.id === id);
  if (!session) throw notFound(t('ورقة الجرد غير موجودة.'));
  if (session.status === 'Approved') throw conflict(t('تم اعتماد ورقة الجرد وترحيل تسوياتها مسبقاً.'));
  for (const line of session.lines) {
    const product = ctx.db.products.find((p) => p.id === line.productId && !p.isArchived);
    if (!product) throw conflict(t('لا يمكن ترحيل الحركة على سجل مؤرشف.'));
    if (bookVersion(product, session.warehouseId) !== line.bookVersion) throw conflict(t(STALE_COUNT));
    if (line.varianceQuantity !== 0)
      moveStock(ctx, product, session.warehouseId, line.varianceQuantity,
        line.varianceQuantity > 0 ? 'AdjustmentIn' : 'AdjustmentOut', `STK-${shortId(session.id)}`);
  }
  session.status = 'Approved';
  session.approvedAtUtc = iso(ctx);
  return ok(stocktakeDto(session));
}

// ---- customers and suppliers --------------------------------------------------------------

function customerFields(body: any) {
  const errors: Record<string, string[]> = {};
  if (!text(body?.name)) errors.name = [t('اسم العميل مطلوب.')];
  if (!isMoney(body?.iqdCreditLimit, 'IQD')) errors.iqdCreditLimit = [t('سقف الائتمان (د.ع) يجب أن يكون صفراً أو أكثر بدون كسور.')];
  if (!isMoney(body?.usdCreditLimit, 'USD')) errors.usdCreditLimit = [t('سقف الائتمان ($) يجب أن يكون صفراً أو أكثر وبحد أقصى منزلتين عشريتين.')];
  if (Object.keys(errors).length) throw invalid(t('بيانات العميل غير صالحة.'), errors);
  return {
    name: text(body.name), city: text(body.city),
    iqdCreditLimit: body.iqdCreditLimit as number, usdCreditLimit: body.usdCreditLimit as number,
  };
}
function supplierFields(body: any) {
  if (!text(body?.name)) throw invalid(t('بيانات المورد غير صالحة.'), { name: [t('اسم المورد مطلوب.')] });
  return { name: text(body.name), contact: text(body.contact) };
}
function editable<T extends { id: string; isActive: boolean }>(rows: T[], id: string, missing: string, archived: string): T {
  const row = rows.find((r) => r.id === id);
  if (!row) throw notFound(missing);
  if (!row.isActive) throw conflict(archived);
  return row;
}
function archiveParty(rows: Array<DbCustomer | DbSupplier>, id: string, missing: string): DemoResult {
  const row = rows.find((r) => r.id === id);
  if (!row) throw notFound(missing);
  if (row.isActive && (row.balance.IQD !== 0 || row.balance.USD !== 0)) throw conflict(t('لا يمكن الأرشفة مع وجود رصيد غير مسوّى.'));
  row.isActive = false;
  return noContent;
}
function parseCurrency(value: unknown): Currency {
  if (value !== 'IQD' && value !== 'USD')
    throw invalid(t('العملة المحددة غير صالحة.'), { currencyCode: [t('العملة يجب أن تكون دينار عراقي أو دولار أمريكي.')] });
  return value;
}
function voucherAmount(body: any, currency: Currency, label: string): number {
  if (!isMoney(body?.amount, currency) || body.amount <= 0)
    throw invalid(t('بيانات {0} غير صالحة.', label), { amount: [t('مبلغ {0} يجب أن يكون أكبر من صفر ومطابقاً لدقة العملة.', label)] });
  return body.amount;
}
const voucherNumber = (ctx: DemoContext, prefix: string) => `${prefix}-${iso(ctx).replace(/\D/g, '').slice(0, 14)}`;

function recordReceipt(ctx: DemoContext, req: DemoRequest, id: string): DemoResult {
  const currency = parseCurrency(req.body?.currencyCode);
  const amount = voucherAmount(req.body, currency, t('سند القبض'));
  const customer = ctx.db.customers.find((c) => c.id === id && c.isActive);
  if (!customer) throw notFound(t('العميل المحدد غير موجود أو مؤرشف.'));
  const entry = addLedger(ctx, 'customerLedger', customer, currency, -amount, {
    referenceNumber: text(req.body.referenceNumber) || voucherNumber(ctx, 'RCP'),
    description: text(req.body.description) || 'سند قبض من عميل', debit: 0, credit: amount,
  });
  return created({
    ledgerEntryId: entry.id, customerId: id, currencyCode: currency, amount,
    runningBalance: entry.runningBalance, createdAtUtc: entry.createdAtUtc,
  });
}

function recordPayment(ctx: DemoContext, req: DemoRequest, id: string): DemoResult {
  const currency = parseCurrency(req.body?.currencyCode);
  const amount = voucherAmount(req.body, currency, t('سند الصرف'));
  const supplier = ctx.db.suppliers.find((s) => s.id === id && s.isActive);
  if (!supplier) throw notFound(t('المورد المحدد غير موجود أو مؤرشف.'));
  const entry = addLedger(ctx, 'supplierLedger', supplier, currency, -amount, {
    referenceNumber: text(req.body.referenceNumber) || voucherNumber(ctx, 'PAY'),
    description: text(req.body.description) || 'سند صرف لمورد', debit: amount, credit: 0,
  });
  supplier.lastPayment[currency] = entry.id;
  return created({
    ledgerEntryId: entry.id, supplierId: id, currencyCode: currency, amount,
    runningBalance: entry.runningBalance, createdAtUtc: entry.createdAtUtc,
  });
}

function customerStatement(ctx: DemoContext, _req: DemoRequest, id: string, query: URLSearchParams): DemoResult {
  const currency = parseCurrency(query.get('currency') ?? 'IQD');
  const customer = ctx.db.customers.find((c) => c.id === id);
  if (!customer) throw notFound(t('العميل المحدد غير موجود.'));
  return ok({
    customerId: id, customerName: customer.name, currencyCode: currency, currentBalance: customer.balance[currency],
    lines: ctx.db.customerLedger
      .filter((e) => e.partyId === id && e.currencyCode === currency)
      .sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc))
      .map(({ partyId: _party, currencyCode: _currency, ...line }) => line),
  });
}

// ---- sales --------------------------------------------------------------------------------

function invoiceHeader(body: any, label: string, costed: boolean): { currency: Currency; rate: number; paid: number } {
  const errors: Record<string, string[]> = {};
  const currency = parseCurrency(body?.currencyCode);
  const rate = body.invoiceExchangeRate ?? 1;
  if (!isNumber(rate) || rate <= 0 || !fits(rate, 4))
    errors.invoiceExchangeRate = [t('سعر الصرف يجب أن يكون أكبر من صفر وبحد أقصى 4 منازل عشرية.')];
  if (!Array.isArray(body.lines) || body.lines.length === 0) errors.lines = [t('يجب إضافة صنف واحد على الأقل ل{0}.', label)];
  else
    body.lines.forEach((line: any, i: number) => {
      if (!isNumber(line?.quantity) || line.quantity <= 0) errors[`lines[${i}].quantity`] = [t('كمية الصنف يجب أن تكون أكبر من صفر.')];
      else if (!fits(line.quantity, 3)) errors[`lines[${i}].quantity`] = [t('كمية الصنف تقبل 3 منازل عشرية كحد أقصى.')];
      if (costed && (!isMoney(line?.unitCost, currency) || line.unitCost <= 0)) errors[`lines[${i}].unitCost`] = [t('تكلفة الوحدة غير صالحة.')];
    });
  if (!isMoney(body.paidAmount, currency))
    errors.paidAmount = [currency === 'IQD'
      ? t('المبلغ المدفوع بالدينار العراقي يجب أن يكون عدداً صحيحاً غير سالب.')
      : t('المبلغ المدفوع بالدولار يجب أن يكون غير سالب وبمنزلتين عشريتين كحد أقصى.')];
  if (Object.keys(errors).length) throw invalid(t('بيانات {0} غير صالحة.', label), errors);
  return { currency, rate, paid: body.paidAmount };
}
function requireRate(rate: number, action: string) {
  if (rate === 1) {
    const message = t('مطلوب سعر صرف صالح (> 0 ومختلف عن 1) عند {0} بعملة مختلفة عن عملة تكلفة الصنف.', action);
    throw invalid(message, { invoiceExchangeRate: [message] });
  }
}

function createSale(ctx: DemoContext, req: DemoRequest): DemoResult {
  const { currency, rate, paid } = invoiceHeader(req.body, t('فاتورة البيع'), false);
  const customer = ctx.db.customers.find((c) => c.id === req.body.customerId && c.isActive);
  if (!customer) throw notFound(t('العميل المحدد غير موجود أو مؤرشف.'));
  const warehouse = activeWarehouse(ctx, req.body.warehouseId, t('المخزن المحدد غير موجود أو مؤرشف.'));

  const required = new Map<DbProduct, number>();
  const lines: DbSaleLine[] = req.body.lines.map((line: { productId: string; quantity: number }) => {
    const product = activeProduct(ctx, line.productId);
    required.set(product, quantity((required.get(product) ?? 0) + line.quantity));
    if (currency !== product.costCurrency) requireRate(rate, t('البيع'));
    const unitPrice = currency === 'USD' ? product.usdPrice : product.iqdPrice;
    return {
      productId: product.id, quantity: line.quantity, unitPrice,
      unitCostAtSale: convertCost(product.avgCost, product.costCurrency, currency, rate),
      lineTotal: money(line.quantity * unitPrice, currency),
    };
  });
  for (const [product, qty] of required) {
    const available = stockIn(product, warehouse.id);
    if (qty > available) throw conflict(t('الكمية المطلوبة للصنف «{0}» ({1}) تتجاوز الرصيد المتوفر ({2}).', sampleText(product.name), qty, available));
  }

  const totalAmount = money(lines.reduce((sum, l) => sum + l.lineTotal, 0), currency);
  if (paid > totalAmount) throw invalid(t('المبلغ المدفوع لا يمكن أن يتجاوز إجمالي الفاتورة.'));
  const remainingAmount = money(totalAmount - paid, currency);
  const limit = currency === 'USD' ? customer.usdCreditLimit : customer.iqdCreditLimit;
  const overLimit = remainingAmount > 0 && money(customer.balance[currency] + remainingAmount, currency) > limit;
  if (overLimit) {
    if (!req.body.creditOverrideRequested) throw conflict(t('تجاوز سقف الائتمان: يتطلب اعتماد المالك لترحيل هذه الفاتورة الآجلة.'));
    if (ctx.role !== 'Owner') throw forbidden(t('اعتماد تجاوز سقف الائتمان محصور بصلاحية المالك فقط.'));
  }

  const id = ctx.newId();
  const invoiceNumber = `INV-${stamp(ctx)}-${shortId(id)}`;
  for (const [product, qty] of required) moveStock(ctx, product, warehouse.id, -qty, 'SaleOut', invoiceNumber);
  addLedger(ctx, 'customerLedger', customer, currency, remainingAmount, {
    referenceNumber: invoiceNumber, description: `فاتورة بيع ${invoiceNumber}`, debit: totalAmount, credit: paid,
  });
  const sold = new Set(lines.map((l) => l.productId));
  for (const purchase of ctx.db.purchases)
    if (purchase.status === 'Unallocated' && purchase.lines.some((l) => sold.has(l.productId))) purchase.status = 'PartiallySold';

  const sale: DbSale = {
    id, invoiceNumber, customerId: customer.id, warehouseId: warehouse.id, currencyCode: currency, exchangeRate: rate,
    totalAmount, paidAmount: paid, remainingAmount,
    totalCostAtSale: cost(lines.reduce((sum, l) => sum + cost(l.quantity * l.unitCostAtSale), 0)),
    creditOverrideApproved: overLimit, isReturned: false, createdAtUtc: iso(ctx), lines,
  };
  ctx.db.sales.push(sale);
  return created(saleDto(ctx, sale));
}

function returnSale(ctx: DemoContext, _req: DemoRequest, id: string): DemoResult {
  const sale = ctx.db.sales.find((s) => s.id === id);
  if (!sale) throw notFound(t('فاتورة البيع غير موجودة.'));
  if (sale.isReturned) throw conflict(t('تم تسجيل مرتجع لهذه الفاتورة مسبقاً.'));
  const customer = ctx.db.customers.find((c) => c.id === sale.customerId);
  if (!customer?.isActive) throw conflict(t('لا يمكن ترحيل الحركة على سجل مؤرشف.'));
  const referenceNumber = `RET-${sale.invoiceNumber}`;
  for (const line of sale.lines) {
    const product = ctx.db.products.find((p) => p.id === line.productId);
    if (!product) throw conflict(t('لا يمكن ترحيل الحركة على سجل مؤرشف.'));
    product.isArchived = false; // a product holding stock must not stay archived
    const unitCost = convertCost(line.unitCostAtSale, sale.currencyCode, product.costCurrency, sale.exchangeRate);
    setCost(ctx, product, mwac(totalStock(product), product.avgCost, line.quantity, unitCost));
    moveStock(ctx, product, sale.warehouseId, line.quantity, 'SalesReturnIn', referenceNumber, unitCost);
  }
  if (sale.totalAmount > 0)
    addLedger(ctx, 'customerLedger', customer, sale.currencyCode, -sale.totalAmount, {
      referenceNumber, description: `مرتجع فاتورة بيع ${sale.invoiceNumber}`, debit: 0, credit: sale.totalAmount,
    });
  sale.isReturned = true;
  return ok(saleDto(ctx, sale));
}

function printSale(ctx: DemoContext, _req: DemoRequest, id: string): DemoResult {
  const sale = ctx.db.sales.find((s) => s.id === id);
  if (!sale) throw notFound(t('فاتورة البيع غير موجودة.'));
  const customer = ctx.db.customers.find((c) => c.id === sale.customerId);
  return ok({
    id, invoiceNumber: sale.invoiceNumber, tenantName: TENANT_NAME, customerName: customer?.name ?? '',
    customerCity: customer?.city ?? '', warehouseName: warehouseName(ctx, sale.warehouseId), currencyCode: sale.currencyCode,
    totalAmount: sale.totalAmount, paidAmount: sale.paidAmount, remainingAmount: sale.remainingAmount,
    isReturned: sale.isReturned, createdAtUtc: sale.createdAtUtc,
    lines: sale.lines.map((l) => {
      const product = ctx.db.products.find((p) => p.id === l.productId);
      return {
        productId: l.productId, productName: product?.name ?? '', sku: product?.sku ?? '',
        quantity: l.quantity, unitPrice: l.unitPrice, lineTotal: l.lineTotal,
      };
    }),
  });
}

// ---- purchases ----------------------------------------------------------------------------

function createPurchase(ctx: DemoContext, req: DemoRequest): DemoResult {
  const { currency, rate, paid } = invoiceHeader(req.body, t('فاتورة الشراء'), true);
  const supplier = ctx.db.suppliers.find((s) => s.id === req.body.supplierId && s.isActive);
  if (!supplier) throw notFound(t('المورد المحدد غير موجود أو مؤرشف.'));
  const warehouse = activeWarehouse(ctx, req.body.warehouseId, t('المخزن المستلم غير موجود أو مؤرشف.'));
  const id = ctx.newId();
  const invoiceNumber = `PUR-${stamp(ctx)}-${shortId(id)}`;
  // Voiding is only safe while nothing has been paid; remember where the supplier account stood.
  const checkpoint = supplier.balance[currency] >= 0 ? (supplier.lastPayment[currency] ?? '') : null;

  const before = new Map<DbProduct, { quantity: number; mwac: number }>();
  const lines: DbPurchaseLine[] = req.body.lines.map((line: { productId: string; quantity: number; unitCost: number }) => {
    const product = activeProduct(ctx, line.productId);
    const pre = before.get(product) ?? { quantity: totalStock(product), mwac: product.avgCost };
    before.set(product, pre);
    if (currency !== product.costCurrency) requireRate(rate, t('الشراء'));
    const unitCostInCostCurrency = convertCost(line.unitCost, currency, product.costCurrency, rate);
    setCost(ctx, product, mwac(totalStock(product), product.avgCost, line.quantity, unitCostInCostCurrency));
    moveStock(ctx, product, warehouse.id, line.quantity, 'PurchaseIn', invoiceNumber, unitCostInCostCurrency);
    return {
      productId: product.id, quantity: line.quantity, unitCost: line.unitCost, unitCostInCostCurrency,
      preReceiptQuantity: pre.quantity, preReceiptMwac: pre.mwac, receiptVersion: 0,
      lineTotal: money(line.quantity * line.unitCost, currency),
    };
  });
  for (const line of lines) line.receiptVersion = inventoryVersion(activeProduct(ctx, line.productId));

  const totalAmount = money(lines.reduce((sum, l) => sum + l.lineTotal, 0), currency);
  if (paid > totalAmount) throw invalid(t('المبلغ المدفوع لا يمكن أن يتجاوز إجمالي فاتورة الشراء.'));
  const remainingAmount = money(totalAmount - paid, currency);
  addLedger(ctx, 'supplierLedger', supplier, currency, remainingAmount, {
    referenceNumber: invoiceNumber, description: `فاتورة شراء ${invoiceNumber}`, debit: paid, credit: totalAmount,
  });
  const purchase: DbPurchase = {
    id, invoiceNumber, supplierId: supplier.id, warehouseId: warehouse.id, currencyCode: currency, exchangeRate: rate,
    totalAmount, paidAmount: paid, remainingAmount, status: 'Unallocated',
    voidPaymentCheckpoint: paid === 0 ? checkpoint : null, createdAtUtc: iso(ctx), lines,
  };
  ctx.db.purchases.push(purchase);
  return created(purchaseDto(ctx, purchase));
}

/** Status as listed: goods that left by return or write-off also count as no longer intact. */
function effectiveStatus(ctx: DemoContext, purchase: DbPurchase): DbPurchaseStatus {
  if (purchase.status !== 'Unallocated') return purchase.status;
  const products = new Set(purchase.lines.map((l) => l.productId));
  const moved = ctx.db.movements.some((m) =>
    products.has(m.productId) && m.createdAtUtc > purchase.createdAtUtc &&
    (m.type === 'SaleOut' || m.type === 'PurchaseReturnOut' || m.type === 'AdjustmentOut'));
  return moved ? 'PartiallySold' : 'Unallocated';
}

function openPurchase(ctx: DemoContext, id: string): { purchase: DbPurchase; supplier: DbSupplier } {
  const purchase = ctx.db.purchases.find((p) => p.id === id);
  if (!purchase) throw notFound(t('فاتورة الشراء غير موجودة.'));
  if (purchase.status === 'Voided' || purchase.status === 'CreditNoteIssued') throw conflict(t('تمت معالجة فاتورة الشراء هذه مسبقاً.'));
  const supplier = ctx.db.suppliers.find((s) => s.id === purchase.supplierId);
  if (!supplier?.isActive) throw conflict(t('لا يمكن ترحيل الحركة على سجل مؤرشف.'));
  return { purchase, supplier };
}
function quantitiesByProduct(ctx: DemoContext, purchase: DbPurchase) {
  const totals = new Map<DbProduct, { quantity: number; first: DbPurchaseLine }>();
  for (const line of purchase.lines) {
    const product = ctx.db.products.find((p) => p.id === line.productId)!;
    const entry = totals.get(product);
    if (entry) entry.quantity = quantity(entry.quantity + line.quantity);
    else totals.set(product, { quantity: line.quantity, first: line });
  }
  return totals;
}

function voidPurchase(ctx: DemoContext, _req: DemoRequest, id: string): DemoResult {
  const { purchase, supplier } = openPurchase(ctx, id);
  if (purchase.status === 'PartiallySold')
    throw conflict(t('تم بيع جزء من البضاعة بعد هذه الشحنة — لا يمكن إلغاء الفاتورة مباشرة؛ استخدم مرتجع مشتريات / إشعار دائن.'));
  const currency = purchase.currencyCode;
  if (purchase.paidAmount !== 0 || purchase.remainingAmount !== purchase.totalAmount ||
      purchase.voidPaymentCheckpoint !== (supplier.lastPayment[currency] ?? '') || supplier.balance[currency] < purchase.totalAmount)
    throw conflict(t('لا يمكن إثبات أن الفاتورة غير مسددة. استخدم إشعاراً دائناً مؤكداً من المورد.'));

  const referenceNumber = `VOID-${purchase.invoiceNumber}`;
  for (const [product, { quantity: qty, first }] of quantitiesByProduct(ctx, purchase)) {
    if (stockIn(product, purchase.warehouseId) < qty)
      throw conflict(t('لا يمكن إلغاء فاتورة الشراء لعدم توفر الكمية الكاملة في المخزن — استخدم مرتجع المشتريات / إشعار دائن.'));
    if (first.preReceiptQuantity !== quantity(totalStock(product) - qty) || inventoryVersion(product) !== first.receiptVersion)
      throw conflict(t('تعذر إثبات إمكانية استعادة تكلفة المخزون بدقة. لم تُلغَ فاتورة الشراء.'));
    moveStock(ctx, product, purchase.warehouseId, -qty, 'PurchaseVoidOut', referenceNumber, first.unitCostInCostCurrency);
    setCost(ctx, product, first.preReceiptMwac);
  }
  if (purchase.remainingAmount > 0)
    addLedger(ctx, 'supplierLedger', supplier, currency, -purchase.remainingAmount, {
      referenceNumber, description: `إلغاء فاتورة شراء ${purchase.invoiceNumber}`, debit: purchase.remainingAmount, credit: 0,
    });
  purchase.status = 'Voided';
  purchase.remainingAmount = 0;
  return ok(purchaseDto(ctx, purchase));
}

function returnPurchase(ctx: DemoContext, req: DemoRequest, id: string): DemoResult {
  const confirmed = req.body?.confirmedCreditNoteAmount;
  if (!isNumber(confirmed)) throw invalid(t('يجب تأكيد مبلغ إشعار المورد الدائن.'));
  const returned: Array<{ productId: string; returnedQuantity: number }> = req.body.returnedLines ?? [];
  if (new Set(returned.map((l) => l.productId)).size !== returned.length)
    throw invalid(t('لا يمكن تكرار نفس الصنف في سطور المرتجع الفعلي.'));
  const { purchase, supplier } = openPurchase(ctx, id);
  if (confirmed !== purchase.totalAmount || purchase.totalAmount <= 0)
    throw invalid(t('يجب أن يطابق مبلغ الإشعار الدائن كامل مبلغ الفاتورة.'));

  const purchased = quantitiesByProduct(ctx, purchase);
  const referenceNumber = `CN-${purchase.invoiceNumber}`;
  for (const { productId, returnedQuantity: qty } of returned) {
    if (!isNumber(qty) || qty < 0 || !fits(qty, 3))
      throw invalid(t('كمية المرتجع الفعلي يجب أن تكون صفراً أو أكثر وبحد أقصى 3 منازل عشرية.'));
    const product = [...purchased.keys()].find((p) => p.id === productId);
    if (!product) throw invalid(t('الصنف المحدد للمرتجع الفعلي غير موجود ضمن هذه الفاتورة.'));
    if (qty > purchased.get(product)!.quantity) throw invalid(t('كمية المرتجع الفعلي تتجاوز الكمية المشتراة في الفاتورة.'));
    if (qty > stockIn(product, purchase.warehouseId)) throw conflict(t('الكمية المتوفرة في المخزن غير كافية لتنفيذ المرتجع الفعلي المحدد.'));
    if (qty > 0) moveStock(ctx, product, purchase.warehouseId, -qty, 'PurchaseReturnOut', referenceNumber);
  }
  addLedger(ctx, 'supplierLedger', supplier, purchase.currencyCode, -purchase.totalAmount, {
    referenceNumber, description: `إشعار دائن / مرتجع مشتريات ${purchase.invoiceNumber}`, debit: purchase.totalAmount, credit: 0,
  });
  purchase.status = 'CreditNoteIssued';
  purchase.remainingAmount = 0;
  return ok(purchaseDto(ctx, purchase));
}

// ---- dashboard and reports ----------------------------------------------------------------

const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);

function dashboard(ctx: DemoContext): DemoResult {
  const { db } = ctx;
  const live = db.sales.filter((s) => !s.isReturned);
  const sales = (rows: DbSale[], c: Currency) => money(sum(rows.filter((s) => s.currencyCode === c), (s) => s.totalAmount), c);
  const debts = (rows: Array<DbCustomer | DbSupplier>, c: Currency) => money(sum(rows, (r) => Math.max(0, r.balance[c])), c);
  // The business week starts Saturday at midnight in Iraq.
  const today = localDay(ctx.now);
  const weekday = (today + 4) % 7; // 1970-01-01 was a Thursday; Sunday = 0
  const weekStart = today - ((weekday + 1) % 7);
  const products = db.products.filter((p) => !p.isArchived);
  return ok({
    totalSalesIqd: sales(live, 'IQD'), totalSalesUsd: sales(live, 'USD'),
    totalReceivablesIqd: debts(db.customers, 'IQD'), totalReceivablesUsd: debts(db.customers, 'USD'),
    totalPayablesIqd: debts(db.suppliers, 'IQD'), totalPayablesUsd: debts(db.suppliers, 'USD'),
    lowStockCount: products.filter((p) => totalStock(p) <= p.reorderLevel).length,
    productCount: products.length,
    warehouseCount: db.warehouses.filter((w) => w.isActive).length,
    recentMovements: newestFirst(db.movements).slice(0, 15),
    weeklySales: Array.from({ length: 7 }, (_, i) => {
      const rows = live.filter((s) => localDay(Date.parse(s.createdAtUtc)) === weekStart + i);
      return { date: dayText(weekStart + i), totalIqd: sales(rows, 'IQD'), totalUsd: sales(rows, 'USD') };
    }),
  });
}

function customerAging(ctx: DemoContext, currency: Currency) {
  return byName(ctx.db.customers.filter((c) => c.isActive)).map((c) => {
    const totalDebt = Math.max(0, c.balance[currency]);
    const buckets: [number, number, number] = [0, 0, 0];
    let remaining = totalDebt;
    // Payments settle the oldest invoices first, so what is still owed belongs to the newest debits.
    for (const entry of newestFirst(ctx.db.customerLedger)) {
      if (remaining <= 0) break;
      if (entry.partyId !== c.id || entry.currencyCode !== currency || entry.debit <= 0) continue;
      const part = Math.min(remaining, entry.debit);
      const age = (ctx.now - Date.parse(entry.createdAtUtc)) / DAY;
      const bucket = age <= 30 ? 0 : age <= 60 ? 1 : 2;
      buckets[bucket] = money(buckets[bucket] + part, currency);
      remaining = money(remaining - part, currency);
    }
    buckets[2] = money(buckets[2] + remaining, currency);
    return {
      customerId: c.id, customerName: c.name, currencyCode: currency,
      current0To30: buckets[0], days31To60: buckets[1], days60Plus: buckets[2], totalDebt,
    };
  });
}

function operationalReports(ctx: DemoContext, _req: DemoRequest, _id: string, query: URLSearchParams): DemoResult {
  const { db } = ctx;
  const period = (query.get('salesPeriod') ?? 'all').trim().toLowerCase() || 'all';
  if (!['all', 'daily', 'monthly'].includes(period))
    throw invalid(t('فترة تقرير المبيعات والأرباح غير صالحة.'), { salesPeriod: [t('الفترة يجب أن تكون: all أو daily أو monthly.')] });
  let reference: string | null = null;
  if (period !== 'all') {
    const date = query.get('date')?.trim() || baghdadDate(ctx.now);
    const wellFormed = /^\d{4}-\d{2}-\d{2}$/.test(date) || (period === 'monthly' && /^\d{4}-\d{2}$/.test(date));
    const full = date.length === 7 ? `${date}-01` : date;
    const parsed = Date.parse(`${full}T00:00:00Z`);
    if (!wellFormed || Number.isNaN(parsed) || new Date(parsed).toISOString().slice(0, 10) !== full)
      throw invalid(t('صيغة تاريخ التقرير غير صالحة.'), { date: [t('يرجى إدخال تاريخ صالح بصيغة YYYY-MM-DD (أو YYYY-MM للتقرير الشهري).')] });
    reference = full.slice(0, period === 'monthly' ? 7 : 10);
  }
  const inPeriod = db.sales.filter((s) => reference === null || baghdadDate(Date.parse(s.createdAtUtc)).startsWith(reference));
  const profit = (currency: Currency) => {
    const rows = inPeriod.filter((s) => s.currencyCode === currency);
    const live = rows.filter((s) => !s.isReturned);
    const netSales = money(sum(live, (s) => s.totalAmount), currency);
    const estimatedCogs = money(sum(live, (s) => s.totalCostAtSale), currency);
    return {
      currencyCode: currency, invoiceCount: rows.length, grossSales: money(sum(rows, (s) => s.totalAmount), currency),
      returnsTotal: money(sum(rows.filter((s) => s.isReturned), (s) => s.totalAmount), currency),
      netSales, estimatedCogs, estimatedGrossProfit: money(netSales - estimatedCogs, currency),
    };
  };
  const valuation = (warehouseId: string, currency: Currency) =>
    money(sum(db.products.filter((p) => p.costCurrency === currency), (p) => stockIn(p, warehouseId) * p.avgCost), currency);
  return ok({
    warehouseValuations: byName(db.warehouses).map((w) => ({
      warehouseId: w.id, warehouseName: w.name, totalQuantity: quantity(sum(db.products, (p) => stockIn(p, w.id))),
      valuationIqd: valuation(w.id, 'IQD'), valuationUsd: valuation(w.id, 'USD'),
    })),
    customerAgingIqd: customerAging(ctx, 'IQD'),
    customerAgingUsd: customerAging(ctx, 'USD'),
    supplierPayables: byName(db.suppliers.filter((s) => s.isActive)).map((s) => ({
      supplierId: s.id, supplierName: s.name, payableIqd: s.balance.IQD, payableUsd: s.balance.USD,
    })),
    salesProfitIqd: profit('IQD'), salesProfitUsd: profit('USD'),
    generatedAtUtc: iso(ctx), salesProfitPeriod: period, salesProfitReferenceDate: reference,
  });
}

// ---- routes and the roles allowed to use them ----------------------------------------------

const CATALOG: Role[] = ['Owner', 'WarehouseManager'];
const SELLERS: Role[] = ['Owner', 'SalesClerk'];
const OWNER: Role[] = ['Owner'];
const ID = '([^/]+)';

function route(method: string, path: string, run: Handler['run'], roles?: Role[]): Handler {
  return { method, pattern: new RegExp(`^${path.replace(':id', ID)}$`), roles, run };
}
/** A posting: the idempotency key is mandatory, as it is on the server. */
function posting(path: string, op: string, run: Handler['run'], roles: Role[]): Handler {
  return route('POST', path, (ctx, req, id, query) => {
    requireKey(req);
    return once(ctx, req, op, () => run(ctx, req, id, query));
  }, roles);
}

const HANDLERS: Handler[] = [
  route('GET', '/warehouses', ({ db }) => ok(byName(db.warehouses.filter((w) => w.isActive)))),
  route('POST', '/warehouses', (ctx, req) => {
    const warehouse = { id: ctx.newId(), ...warehouseFields(ctx, req.body), isActive: true };
    ctx.db.warehouses.push(warehouse);
    return created(warehouse);
  }, CATALOG),
  route('PUT', '/warehouses/:id', (ctx, req, id) => {
    const warehouse = editable(ctx.db.warehouses, id, t('المخزن المحدد غير موجود.'), t('لا يمكن تعديل مخزن مؤرشف.'));
    return ok(Object.assign(warehouse, warehouseFields(ctx, req.body, id)));
  }, CATALOG),
  route('DELETE', '/warehouses/:id', ({ db }, _req, id) => {
    const warehouse = db.warehouses.find((w) => w.id === id);
    if (!warehouse) throw notFound(t('المخزن المحدد غير موجود.'));
    if (db.products.some((p) => stockIn(p, id) > 0))
      throw conflict(t('لا يمكن أرشفة مخزن يحتوي على رصيد بضاعة موجب. قم بنقل البضاعة أولاً.'));
    warehouse.isActive = false;
    return noContent;
  }, CATALOG),

  route('GET', '/products', ({ db }) => ok(byName(db.products.filter((p) => !p.isArchived)).map(productDto))),
  route('GET', '/products/barcode/:id', ({ db }, _req, barcode) => {
    const product = db.products.find((p) => !p.isArchived && p.barcode === barcode);
    if (!product) throw notFound(t('لا يوجد صنف بهذا الباركود.'));
    return ok(productDto(product));
  }),
  route('POST', '/products', (ctx, req) => once(ctx, req, 'product.create', () => createProduct(ctx, req)), CATALOG),
  route('PUT', '/products/:id', updateProduct, CATALOG),
  route('DELETE', '/products/:id', ({ db }, _req, id) => {
    const product = db.products.find((p) => p.id === id);
    if (!product) throw notFound(t('الصنف المحدد غير موجود.'));
    if (totalStock(product) > 0) throw conflict(t('لا يمكن أرشفة صنف له مخزون متبقٍّ.'));
    product.isArchived = true;
    return noContent;
  }, CATALOG),

  posting('/inventory/adjustments', 'AdjustStock', adjustStock, CATALOG),
  posting('/inventory/transfers', 'TransferStock', transferStock, CATALOG),
  route('GET', '/inventory/stocktakes', ({ db }) => ok(newestFirst(db.stocktakes).map(stocktakeDto))),
  route('POST', '/inventory/stocktakes', submitStocktake, CATALOG),
  posting('/inventory/stocktakes/:id/approve', 'ApproveStocktake', approveStocktake, CATALOG),

  route('GET', '/customers', ({ db }) => ok(byName(db.customers.filter((c) => c.isActive)).map(customerDto))),
  route('POST', '/customers', (ctx, req) => once(ctx, req, 'customer.create', () => {
    const customer: DbCustomer = { id: ctx.newId(), ...customerFields(req.body), isActive: true, balance: { IQD: 0, USD: 0 } };
    ctx.db.customers.push(customer);
    return created(customerDto(customer));
  }), SELLERS),
  route('PUT', '/customers/:id', ({ db }, req, id) => {
    const customer = editable(db.customers, id, t('العميل المحدد غير موجود.'), t('لا يمكن تعديل عميل مؤرشف.'));
    return ok(customerDto(Object.assign(customer, customerFields(req.body))));
  }, SELLERS),
  route('DELETE', '/customers/:id', ({ db }, _req, id) => archiveParty(db.customers, id, t('العميل المحدد غير موجود.')), OWNER),
  posting('/customers/:id/receipts', 'RecordCustomerReceipt', recordReceipt, SELLERS),
  route('GET', '/customers/:id/statement', customerStatement),

  route('GET', '/suppliers', ({ db }) => ok(byName(db.suppliers.filter((s) => s.isActive)).map(supplierDto))),
  route('POST', '/suppliers', (ctx, req) => once(ctx, req, 'supplier.create', () => {
    const supplier: DbSupplier = {
      id: ctx.newId(), ...supplierFields(req.body), isActive: true, balance: { IQD: 0, USD: 0 }, lastPayment: {},
    };
    ctx.db.suppliers.push(supplier);
    return created(supplierDto(supplier));
  }), CATALOG),
  route('PUT', '/suppliers/:id', ({ db }, req, id) => {
    const supplier = editable(db.suppliers, id, t('المورد المحدد غير موجود.'), t('لا يمكن تعديل مورد مؤرشف.'));
    return ok(supplierDto(Object.assign(supplier, supplierFields(req.body))));
  }, CATALOG),
  route('DELETE', '/suppliers/:id', ({ db }, _req, id) => archiveParty(db.suppliers, id, t('المورد المحدد غير موجود.')), OWNER),
  posting('/suppliers/:id/payments', 'RecordSupplierPayment', recordPayment, OWNER),

  route('GET', '/sales-invoices', ({ db }, _req, _id, query) =>
    paged(db.sales, query, ({ lines: _lines, exchangeRate: _rate, totalCostAtSale: _cost, ...summary }) => summary)),
  route('GET', '/sales-invoices/:id/print', printSale),
  posting('/sales-invoices', 'CreateSalesInvoice', createSale, SELLERS),
  posting('/sales-invoices/:id/return', 'ReturnSalesInvoice', returnSale, CATALOG),

  route('GET', '/purchase-invoices', (ctx, _req, _id, query) =>
    paged(ctx.db.purchases, query, (p) => ({
      id: p.id, invoiceNumber: p.invoiceNumber, supplierId: p.supplierId, warehouseId: p.warehouseId,
      currencyCode: p.currencyCode, totalAmount: p.totalAmount, paidAmount: p.paidAmount, remainingAmount: p.remainingAmount,
      status: effectiveStatus(ctx, p), createdAtUtc: p.createdAtUtc, itemCount: p.lines.length,
      lines: [...quantitiesByProduct(ctx, p)].map(([product, { quantity: qty }]) => ({ productId: product.id, quantity: qty })),
    }))),
  posting('/purchase-invoices', 'CreatePurchaseInvoice', createPurchase, CATALOG),
  posting('/purchase-invoices/:id/void', 'VoidPurchaseInvoice', voidPurchase, OWNER),
  posting('/purchase-invoices/:id/return', 'ReturnPurchaseInvoice', returnPurchase, OWNER),

  route('GET', '/dashboard', dashboard),
  route('GET', '/reports/operational', operationalReports),
];

export function dispatch(ctx: DemoContext, req: DemoRequest): DemoResult {
  const url = new URL(req.path, 'http://demo.invalid');
  for (const handler of HANDLERS) {
    if (handler.method !== req.method) continue;
    const match = handler.pattern.exec(url.pathname);
    if (!match) continue;
    if (handler.roles && !handler.roles.includes(ctx.role))
      throw forbidden(t('ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء حسب دورك الوظيفي.'));
    return handler.run(ctx, req, decodeURIComponent(match[1] ?? ''), url.searchParams);
  }
  throw notFound(t('هذا المسار غير متاح في النسخة التجريبية.'));
}
