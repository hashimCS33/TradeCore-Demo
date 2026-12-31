/**
 * Fictional sample data. Every document is posted through the demo engine in date order, so stock,
 * moving average cost and account balances always agree with the invoices behind them.
 * Names, barcodes (in-store 20… range) and contacts (`.example` addresses) belong to nobody.
 */
import type { Currency } from '@/types/trade';
import {
  baghdadDate, dispatch, emptyDb, type DbCustomer, type DbProduct, type DemoContext, type DemoDb, type DemoRequest,
} from './engine';

const DAY = 86_400_000;
const MINUTE = 60_000;
const RATE = 1480; // IQD per USD
const HISTORY_DAYS = 76;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function barcode(serial: number): string {
  const digits = `200000${String(serial).padStart(6, '0')}`;
  const total = [...digits].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0);
  return digits + ((10 - (total % 10)) % 10);
}

const WAREHOUSES = [
  ['main', 'مخزن الواحة الرئيسي', 'بغداد — جميلة'],
  ['shorja', 'مخزن الشورجة', 'بغداد — الشورجة'],
  ['basra', 'مخزن البصرة', 'البصرة — العشار'],
] as const;
type WarehouseKey = (typeof WAREHOUSES)[number][0];

// sku, name, unit, IQD price, USD price, cost, cost currency, reorder level, opening quantity, supplier
const PRODUCTS = [
  ['RICE-10', 'رز عنبر عراقي 10 كغم', 'كيس (10 كغم)', 28000, 19, 23500, 'IQD', 60, 700, 'grain'],
  ['FLOUR-50', 'طحين صفر 50 كغم', 'كيس (50 كغم)', 38000, 26, 32000, 'IQD', 40, 420, 'grain'],
  ['SUGAR-50', 'سكر أبيض 50 كغم', 'كيس (50 كغم)', 52000, 35.5, 45000, 'IQD', 40, 460, 'grain'],
  ['LENTIL-25', 'عدس أحمر 25 كغم', 'كيس (25 كغم)', 45000, 30.5, 38000, 'IQD', 30, 260, 'grain'],
  ['OIL-SUN', 'زيت دوار الشمس 1 لتر', 'كرتون (12 قنينة)', 31000, 21, 26000, 'IQD', 50, 620, 'food'],
  ['TOMATO-800', 'معجون طماطة 800 غم', 'كرتون (12 علبة)', 21000, 14.25, 17000, 'IQD', 40, 480, 'food'],
  ['TEA-450', 'شاي أسود سيلاني 450 غم', 'كرتون (20 علبة)', 96000, 65, 80000, 'IQD', 20, 210, 'food'],
  ['DATE-5', 'تمر زهدي 5 كغم', 'كرتون (5 كغم)', 15000, 10.25, 11000, 'IQD', 30, 380, 'food'],
  ['WATER-500', 'ماء شرب 500 مل', 'كرتون (24 قنينة)', 3500, 2.5, 2600, 'IQD', 150, 1500, 'food'],
  ['MILK-400', 'حليب مجفف 400 غم', 'كرتون (24 علبة)', 118000, 79.5, 66.5, 'USD', 15, 170, 'import'],
  ['TUNA-160', 'تونة معلبة 160 غم', 'كرتون (48 علبة)', 74000, 50, 41.25, 'USD', 20, 220, 'import'],
  ['COFFEE-250', 'قهوة مطحونة 250 غم', 'كرتون (24 علبة)', 132000, 89, 74.8, 'USD', 10, 120, 'import'],
  ['DETERG-3', 'مسحوق غسيل 3 كغم', 'كرتون (6 أكياس)', 54000, 36.5, 45000, 'IQD', 25, 280, 'clean'],
  ['DISH-1', 'سائل جلي 1 لتر', 'كرتون (12 قنينة)', 18000, 12.25, 14200, 'IQD', 30, 330, 'clean'],
  ['TISSUE-200', 'مناديل ورقية 200 طبقة', 'كرتون (30 علبة)', 24000, 16.25, 19500, 'IQD', 35, 360, 'clean'],
] as const satisfies ReadonlyArray<readonly [string, string, string, number, number, number, Currency, number, number, string]>;

const SUPPLIERS = [
  ['grain', 'شركة سنابل الواحة للحبوب', 'قسم المبيعات — sales@sanabil.example'],
  ['food', 'مؤسسة ضفاف للمواد الغذائية', 'أ. سامر — orders@difaf.example'],
  ['import', 'شركة المرسى للاستيراد', 'مكتب أم قصر — import@marsa.example'],
  ['clean', 'معمل نقاء للمنظفات', 'أ. هدى — info@naqaa.example'],
] as const;

// Overdue and dormant customers only trade early on, which fills the 31–60 and 60+ day buckets.
const CUSTOMERS = [
  ['أسواق النخلة الذهبية', 'بغداد', 12_000_000, 6000, 'active'],
  ['مكتب الرصافي للجملة', 'بغداد', 9_000_000, 4000, 'active'],
  ['أسواق شط العرب', 'البصرة', 10_000_000, 5000, 'active'],
  ['مركز سنجار للتسوق', 'الموصل', 7_000_000, 4500, 'active'],
  ['مخازن القلعة', 'أربيل', 8_000_000, 7000, 'active'],
  ['تجارة وادي السلام', 'النجف', 6_000_000, 3000, 'active'],
  ['أسواق بابل الحديثة', 'الحلة', 6_000_000, 3000, 'overdue'],
  ['بقالية الفرات', 'الناصرية', 5_000_000, 2500, 'dormant'],
  ['ميني ماركت الياسمين', 'بغداد', 500_000, 300, 'cash'],
] as const;

export function createSeed(now: number): DemoDb {
  const random = mulberry32(20_260_101);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T>(rows: readonly T[]): T => rows[Math.floor(random() * rows.length)]!;
  const newId = () => {
    const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16)).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
  };

  const db = emptyDb(baghdadDate(now));
  const ctx: DemoContext = { db, role: 'Owner', now, newId };
  const send = (method: string, path: string, body?: unknown): any => {
    const request: DemoRequest = { method, path, body, idempotencyKey: newId() };
    return dispatch(ctx, request).body;
  };

  // Master data
  const startOfHistory = now - (HISTORY_DAYS + 1) * DAY;
  ctx.now = startOfHistory;
  const warehouse = {} as Record<WarehouseKey, string>;
  for (const [key, name, location] of WAREHOUSES) warehouse[key] = send('POST', '/warehouses', { name, location }).id;
  const supplier: Record<string, string> = {};
  for (const [key, name, contact] of SUPPLIERS) supplier[key] = send('POST', '/suppliers', { name, contact }).id;
  const groups: Record<string, DbCustomer[]> = { active: [], overdue: [], dormant: [], cash: [] };
  for (const [name, city, iqdCreditLimit, usdCreditLimit, group] of CUSTOMERS) {
    const { id } = send('POST', '/customers', { name, city, iqdCreditLimit, usdCreditLimit });
    groups[group]!.push(db.customers.find((c) => c.id === id)!);
  }
  const products: Record<string, DbProduct> = {};
  PRODUCTS.forEach(([sku, name, uom, iqdPrice, usdPrice, unitCost, costCurrencyCode, reorderLevel], i) => {
    const { id } = send('POST', '/products', {
      sku, name, uom, iqdPrice, usdPrice, reorderLevel, costCurrencyCode, initialUnitCost: unitCost, barcode: barcode(i + 1),
    });
    products[sku] = db.products.find((p) => p.id === id)!;
  });

  // Documents
  function buy(supplierKey: string, to: WarehouseKey, items: Array<[string, number]>, priceFactor: number, paidShare: number) {
    const currencyCode: Currency = supplierKey === 'import' ? 'USD' : 'IQD';
    const lines = items.map(([sku, qty]) => {
      const list = PRODUCTS.find((p) => p[0] === sku)![5] * priceFactor;
      return {
        productId: products[sku]!.id, quantity: qty,
        unitCost: currencyCode === 'USD' ? Math.round(list * 100) / 100 : Math.round(list / 250) * 250,
      };
    });
    const total = lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0);
    return send('POST', '/purchase-invoices', {
      supplierId: supplier[supplierKey], warehouseId: warehouse[to], currencyCode,
      invoiceExchangeRate: currencyCode === 'USD' ? RATE : 1, lines,
      paidAmount: Math.floor((total * paidShare) / 50) * 50,
    });
  }

  function collect(customer: DbCustomer, currencyCode: Currency, share: number) {
    const step = currencyCode === 'IQD' ? 5000 : 5;
    const amount = Math.floor((customer.balance[currencyCode] * share) / step) * step;
    if (amount > 0) send('POST', `/customers/${customer.id}/receipts`, { currencyCode, amount });
  }

  function sell(customer: DbCustomer, currencyCode: Currency, paidShare: number, maxQty: number) {
    const from = pick(['main', 'main', 'shorja', 'basra'] as const);
    const chosen = new Map<string, number>();
    for (let i = between(1, 4); i > 0; i--) {
      const product = products[pick(PRODUCTS)[0]]!;
      const available = product.stock[warehouse[from]]?.qty ?? 0;
      const qty = Math.min(between(2, maxQty), Math.floor(available / 3));
      if (qty > 0) chosen.set(product.id, qty);
    }
    if (chosen.size === 0) return null;
    const lines = [...chosen].map(([productId, qty]) => ({ productId, quantity: qty }));
    const total = lines.reduce((sum, l) => {
      const product = db.products.find((p) => p.id === l.productId)!;
      return sum + l.quantity * (currencyCode === 'USD' ? product.usdPrice : product.iqdPrice);
    }, 0);
    const limit = currencyCode === 'USD' ? customer.usdCreditLimit : customer.iqdCreditLimit;
    let paidAmount = Math.min(total, Math.floor((total * paidShare) / 50) * 50);
    if (customer.balance[currencyCode] + total - paidAmount > limit) collect(customer, currencyCode, 0.7);
    if (customer.balance[currencyCode] + total - paidAmount > limit) paidAmount = total;
    return send('POST', '/sales-invoices', {
      customerId: customer.id, warehouseId: warehouse[from], currencyCode, paidAmount, lines,
      invoiceExchangeRate: RATE, creditOverrideRequested: false,
    });
  }

  // Calendar. Hours are Baghdad office hours; anything that has not happened yet today is dropped.
  const events: Array<{ at: number; run: () => void }> = [];
  const midnight = Date.parse(`${baghdadDate(now)}T00:00:00Z`) - 3 * 60 * MINUTE;
  const on = (daysAgo: number, hour: number, run: () => void) =>
    events.push({ at: midnight - daysAgo * DAY + hour * 60 * MINUTE + between(0, 55) * MINUTE + between(0, 59_999), run });

  const opening: Record<WarehouseKey, number> = { main: 0.5, shorja: 0.3, basra: 0.2 };
  for (const [supplierKey] of SUPPLIERS) {
    const range = PRODUCTS.filter((p) => p[9] === supplierKey);
    for (const [key] of WAREHOUSES)
      on(HISTORY_DAYS, 9, () => {
        buy(supplierKey, key, range.map((p) => [p[0], Math.round(p[8] * opening[key])]), 1, 0.75);
      });
  }
  for (const [daysAgo, supplierKey, to, items, factor, paidShare] of [
    [48, 'food', 'main', [['OIL-SUN', 180], ['WATER-500', 400]], 1.03, 0.5],
    [41, 'import', 'main', [['MILK-400', 45], ['TUNA-160', 60]], 1.02, 0.4],
    [33, 'grain', 'shorja', [['RICE-10', 160], ['SUGAR-50', 90]], 1.02, 0.5],
    [24, 'clean', 'basra', [['DETERG-3', 60], ['DISH-1', 80]], 0.98, 0],
    [16, 'food', 'main', [['TEA-450', 40], ['TOMATO-800', 110]], 1.04, 0.3],
    [9, 'import', 'basra', [['COFFEE-250', 24]], 1.01, 0],
    [4, 'grain', 'main', [['RICE-10', 140], ['FLOUR-50', 80]], 1.03, 0.25],
  ] as const)
    on(daysAgo, 10, () => { buy(supplierKey, to, items.map(([sku, qty]) => [sku, qty]), factor, paidShare); });

  for (let day = HISTORY_DAYS - 2; day >= 0; day--) {
    for (let i = between(1, 2); i > 0; i--)
      on(day, between(10, 16), () => {
        const usd = random() < 0.3;
        sell(pick(groups.active!), usd ? 'USD' : 'IQD', pick([1, 0.6, 0.5, 0.3, 0]), usd ? 16 : 28);
      });
    if (day % 6 === 0)
      on(day, 13, () => {
        const customer = pick(groups.active!);
        collect(customer, 'IQD', 0.5);
        collect(customer, 'USD', 0.5);
      });
    if (day % 9 === 4) on(day, 11, () => { sell(groups.cash![0]!, 'IQD', 1, 4); });
  }
  for (const day of [52, 44, 38]) on(day, 12, () => { sell(groups.overdue![0]!, 'IQD', 0.3, 20); });
  on(46, 14, () => { sell(groups.overdue![0]!, 'USD', 0.2, 10); });
  for (const day of [72, 66]) on(day, 12, () => { sell(groups.dormant![0]!, 'IQD', 0.4, 18); });

  for (const [daysAgo, supplierKey, currencyCode, amount] of [
    [30, 'grain', 'IQD', 6_000_000], [19, 'food', 'IQD', 4_500_000], [12, 'import', 'USD', 3500], [7, 'clean', 'IQD', 2_000_000],
  ] as const)
    on(daysAgo, 15, () => { send('POST', `/suppliers/${supplier[supplierKey]}/payments`, { currencyCode, amount }); });

  for (const [daysAgo, sku, quantity] of [[27, 'TEA-450', 12], [13, 'OIL-SUN', 35], [3, 'WATER-500', 90]] as const)
    on(daysAgo, 9, () => {
      send('POST', '/inventory/transfers', {
        productId: products[sku]!.id, fromWarehouseId: warehouse.main, toWarehouseId: warehouse.basra, quantity,
      });
    });
  on(21, 9, () => {
    send('POST', '/inventory/adjustments', {
      productId: products['TOMATO-800']!.id, warehouseId: warehouse.shorja, adjustmentType: 'AdjustmentOut',
      quantity: 6, reasonCode: 'DAMAGE', notes: 'كراتين متضررة أثناء التفريغ',
    });
  });

  // A returned sale, a supplier credit note with part of the goods sent back, and an owner-approved credit override.
  for (const daysAgo of [18, 5])
    on(daysAgo, 17, () => {
      const sale = [...db.sales].reverse().find((s) => !s.isReturned && s.remainingAmount > 0);
      if (sale) send('POST', `/sales-invoices/${sale.id}/return`);
    });
  on(22, 16, () => {
    const purchase = buy('clean', 'shorja', [['TISSUE-200', 40]], 1.05, 0);
    ctx.now += 40 * MINUTE;
    send('POST', `/purchase-invoices/${purchase.id}/return`, {
      confirmedCreditNoteAmount: purchase.totalAmount,
      returnedLines: [{ productId: products['TISSUE-200']!.id, returnedQuantity: 40 }],
    });
  });
  on(2, 17, () => {
    const customer = groups.cash![0]!;
    send('POST', '/sales-invoices', {
      customerId: customer.id, warehouseId: warehouse.main, currencyCode: 'IQD', paidAmount: 0, invoiceExchangeRate: 1,
      creditOverrideRequested: true, lines: [{ productId: products['DETERG-3']!.id, quantity: 14 }],
    });
  });
  // Two slow movers written down to just under their reorder level, so the low-stock alert has something to say.
  on(1, 17, () => {
    for (const [sku, left] of [['LENTIL-25', 24], ['COFFEE-250', 8]] as const) {
      const product = products[sku]!;
      const items = Object.keys(product.stock).map((warehouseId) => ({ warehouseId, qty: product.stock[warehouseId]!.qty }));
      let keep: number = left;
      for (const { warehouseId, qty } of items) {
        const kept = Math.min(keep, qty);
        keep -= kept;
        if (qty > kept)
          send('POST', '/inventory/adjustments', {
            productId: product.id, warehouseId, adjustmentType: 'AdjustmentOut', quantity: qty - kept,
            reasonCode: 'EXPIRY', notes: 'إخراج دفعة منتهية الصلاحية',
          });
      }
    }
  });

  const cutoff = now - 100 * MINUTE;
  for (const event of events.filter((e) => e.at < cutoff).sort((a, b) => a.at - b.at)) {
    ctx.now = event.at;
    event.run();
  }

  // Always something from the last two hours, ending with an untouched unpaid purchase the visitor can void.
  ctx.now = now - 95 * MINUTE;
  sell(groups.active![0]!, 'IQD', 0.5, 20);
  ctx.now = now - 50 * MINUTE;
  sell(groups.active![4]!, 'USD', 1, 10);
  ctx.now = now - 20 * MINUTE;
  buy('clean', 'main', [['DISH-1', 60], ['TISSUE-200', 45]], 1, 0);

  db.idempotency = [];
  return db;
}
