import { EmptyRows, TableTools, useRowSearch } from '@/components/ui/TableTools';
import * as React from 'react';
import { useStableIdempotencyKey } from '@/lib/idempotency';
import { useSingleFlight } from '@/lib/singleFlight';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { AppDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatCompactAmount, formatMoney } from '@/lib/format';
import { canArchiveParty, canCreateSalesOrReceipts } from '@/lib/rbac';
import { validateNewCustomer } from '@/lib/validation';
import type { Currency, Customer, StatementRow } from '@/types/trade';
import { sampleText, t } from '@/lib/i18n';

export interface CustomersDebtViewProps {
  customers: ReadonlyArray<Customer>;
  userRole?: string;
  onOpenReceipt: () => void;
  onAddCustomer: (params: {
    idempotencyKey: string; name: string; city: string; iqdLimitRaw: string; usdLimitRaw: string }) => Promise<boolean> | boolean;
  onUpdateCustomer?: (params: { id: string; name: string; city: string; iqdLimitRaw: string; usdLimitRaw: string }) => Promise<boolean> | boolean;
  onArchiveCustomer?: (customerId: string) => Promise<boolean> | boolean;
  onLoadStatement?: (customerId: string, currency: Currency) => Promise<{ currentBalance: number; rows: StatementRow[] }>;
}

export function CustomersDebtView({
  customers,
  userRole = 'Owner',
  onOpenReceipt,
  onAddCustomer,
  onUpdateCustomer,
  onArchiveCustomer,
  onLoadStatement,
}: CustomersDebtViewProps) {
  const clients = useRowSearch();
  const clientsRows = customers.filter(c =>
    clients.matches(c.name, c.city) &&
    (!clients.filter || (clients.filter === 'limit' ? c.iqdBal > c.iqdLimit || c.usdBal > c.usdLimit : c.iqdBal > 0 || c.usdBal > 0)));
  const allowCustomerWrite = canCreateSalesOrReceipts(userRole);
  const allowArchiveCustomer = canArchiveParty(userRole);
  const [stmtCustomer, setStmtCustomer] = React.useState<Customer | null>(null);
  const [stmtCurrency, setStmtCurrency] = React.useState<Currency>('IQD');
  const [stmtRows, setStmtRows] = React.useState<StatementRow[]>([]);
  const [stmtBalance, setStmtBalance] = React.useState<number>(0);
  const [stmtError, setStmtError] = React.useState(false);
  const [stmtLoading, setStmtLoading] = React.useState<boolean>(false);
  const [addCustOpen, setAddCustOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<Customer | null>(null);

  React.useEffect(() => {
    if (!stmtCustomer) return;
    if (!onLoadStatement) {
      setStmtRows(stmtCustomer.statementRows);
      setStmtBalance(stmtCurrency === 'USD' ? stmtCustomer.usdBal : stmtCustomer.iqdBal);
      return;
    }
    let cancelled = false;
    setStmtLoading(true);
    setStmtError(false);
    onLoadStatement(stmtCustomer.id, stmtCurrency)
      .then((res) => {
        if (!cancelled) {
          setStmtRows(res.rows);
          setStmtBalance(res.currentBalance);
        }
      })
      .catch(() => { if (!cancelled) setStmtError(true); })
      .finally(() => {
        if (!cancelled) setStmtLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stmtCustomer, stmtCurrency, onLoadStatement, customers]);
  const [name, setName] = React.useState('');
  const [city, setCity] = React.useState(() => sampleText('بغداد'));
  const [iqdLimitRaw, setIqdLimitRaw] = React.useState('0');
  const [usdLimitRaw, setUsdLimitRaw] = React.useState('0');
  const [attempted, setAttempted] = React.useState(false);

  // One create per distinct payload until it succeeds, so a retry cannot add a second record.
  const createKey = useStableIdempotencyKey(JSON.stringify([name, city, iqdLimitRaw, usdLimitRaw]));
  const saving = useSingleFlight();

  const openAddCustomerModal = () => {
    setEditingCustomer(null);
    setName('');
    setCity(sampleText('بغداد'));
    setIqdLimitRaw('0');
    setUsdLimitRaw('0');
    setAttempted(false);
    setAddCustOpen(true);
  };

  const openEditCustomerModal = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name);
    setCity(c.city || sampleText('بغداد'));
    setIqdLimitRaw(String(c.iqdLimit));
    setUsdLimitRaw(String(c.usdLimit));
    setAttempted(false);
    setAddCustOpen(true);
  };

  const validation = validateNewCustomer({ name, iqdLimitRaw, usdLimitRaw });
  const showErr = Boolean(validation.error && attempted);

  return (
    <section id="view-customers" aria-label={t('ذمم العملاء والتحصيل')} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-[22px] font-extrabold tracking-[-0.015em] text-ink">
            {t('ذمم العملاء والتحصيل')}
          </h1>
          <p className="m-0 mt-0.5 text-[13px] text-muted">
            {t('اطّلع على الرصيد وسقف الائتمان لكل عملة.')}
          </p>
        </div>
        <div className="print-hide flex flex-wrap gap-2">
          {allowCustomerWrite && <Button onClick={openAddCustomerModal}>{t('+ إضافة عميل')}</Button>}
          <Button disabled={!customers.length} onClick={() => setStmtCustomer(customers[0] ?? null)}>{t('كشف حساب عميل (A4)')}</Button>
          {allowCustomerWrite && (
            <Button variant="primary" onClick={onOpenReceipt}>
              {t('+ تسجيل سند قبض')}
            </Button>
          )}
        </div>
      </div>

      <Card>
        <TableTools title={t('دليل العملاء')} placeholder={t('اسم العميل أو المدينة')} count={clientsRows.length} {...clients.controls} options={[{id:'due',label:t('عليهم رصيد')},{id:'limit',label:t('تجاوزوا الحد')}]} />
        <div
          className="w-full overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label={t('جدول ذمم العملاء')}
        >
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 text-start text-[11.5px] font-bold text-muted">
                  {t('العميل')}
                </th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 text-start text-[11.5px] font-bold text-muted">
                  {t('المدينة')}
                </th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 to-end text-[11.5px] font-bold text-muted">
                  {t('الرصيد (د.ع)')}
                </th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 to-end text-[11.5px] font-bold text-muted">
                  {t('سقف الائتمان (د.ع)')}
                </th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 to-end text-[11.5px] font-bold text-muted">
                  {t('الرصيد (USD)')}
                </th>
                <th className="to-end">{t('سقف الائتمان (USD)')}</th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 text-start text-[11.5px] font-bold text-muted">
                  {t('الحالة')}
                </th>
                <th className="whitespace-nowrap border-b border-border bg-surface px-3.5 py-2.5 text-start text-[11.5px] font-bold text-muted">
                  {t('إجراء')}
                </th>
              </tr>
            </thead>
            <tbody id="customersTableBody">
              {!clientsRows.length && <EmptyRows columns={8} filtered={Boolean(clients.filter || clients.controls.query)} />}
              {clientsRows.map((c) => {
                const overIqd = c.iqdBal > c.iqdLimit;
                const overUsd = c.usdBal > c.usdLimit;
                const pct = c.iqdLimit > 0 ? Math.round((c.iqdBal / c.iqdLimit) * 100) : 0;
                return (
                  <tr
                    key={c.id}
                    className="border-b border-border last:border-b-0 hover:bg-surface-sub"
                  >
                    <td data-label={t('العميل')} className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                      <strong><bdi>{c.name}</bdi></strong>
                    </td>
                    <td data-label={t('المدينة')} className="whitespace-nowrap px-3.5 py-2.5 align-middle">{c.city}</td>
                    <td data-label={t('رصيد الدينار')} className="whitespace-nowrap px-3.5 py-2.5 to-end align-middle">
                      <span className={overIqd ? 'num font-bold text-danger' : 'num'}>
                        {formatCompactAmount(c.iqdBal, 'IQD')}
                      </span>
                    </td>
                    <td data-label={t('سقف الدينار')} className="whitespace-nowrap px-3.5 py-2.5 to-end align-middle">
                      <span className="num">{formatCompactAmount(c.iqdLimit, 'IQD')}</span>
                    </td>
                    <td data-label={t('رصيد الدولار')} className="whitespace-nowrap px-3.5 py-2.5 to-end align-middle">
                      <span className={overUsd ? 'num font-bold text-danger' : 'num'}>{formatCompactAmount(c.usdBal, 'USD')}</span>
                    </td>
                    <td data-label={t('سقف الدولار')} className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                      <span className="num">{formatCompactAmount(c.usdLimit, 'USD')}</span>
                    </td>
                    <td data-label={t('الحالة')} className="whitespace-nowrap text-start">
                      {overIqd || overUsd ? (
                        <Badge tone="danger" dot>
                          {t('تجاوز الحد')} <bdi dir="ltr">({overIqd && overUsd ? 'IQD / USD' : overUsd ? 'USD' : c.iqdLimit > 0 ? pct + '% IQD' : 'IQD'})</bdi>
                        </Badge>
                      ) : (
                        <Badge tone="ok" dot>
                          {t('ضمن الحد')}
                        </Badge>
                      )}
                    </td>
                    <td data-col="action" data-label={t('إجراء')} className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          data-stmt-cust={c.id}
                          onClick={() => setStmtCustomer(c)}
                        >
                          {t('كشف حساب')}
                        </Button>
                        {allowCustomerWrite && onUpdateCustomer && (
                          <Button size="sm" data-edit-cust={c.id} onClick={() => openEditCustomerModal(c)}>
                            {t('تعديل')}
                          </Button>
                        )}
                        {allowArchiveCustomer && onArchiveCustomer && (
                          <Button size="sm" data-archive-cust={c.id} onClick={() => setArchiveTarget(c)}>
                            {t('أرشفة')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Single-Currency A4 Customer Statement Modal */}
      <AppDialog
        open={Boolean(stmtCustomer)}
        onOpenChange={(open) => {
          if (!open) setStmtCustomer(null);
        }}
        title={stmtCustomer ? t('كشف حساب عميل (A4) — {0}', stmtCustomer.name) : t('كشف حساب عميل (A4)')}
        mode="modal"
        widthClassName="max-w-[800px]"
        contentId="statementModal"
        printable
        footer={
          <>
            <span className="text-[11.5px] text-muted">{t('TradeCore · تطوير CodeHash')}</span>
            <Button variant="primary" disabled={stmtLoading || stmtError} onClick={() => window.print()}>
              {t('طباعة / تصدير PDF')}
            </Button>
          </>
        }
      >
        {stmtCustomer && (
          <>
            <div
              id="stmtMeta"
              className="flex flex-wrap justify-between gap-2 border-b border-border pb-2 text-[12.5px] text-muted"
            >
              <span>
                {t('العملة:')}{' '}
                <strong className="text-ink">
                  {stmtCurrency === 'USD' ? t('دولار أمريكي ($) فقط') : t('دينار عراقي (د.ع) فقط')}
                </strong>
                <button
                  type="button"
                  onClick={() => setStmtCurrency((c) => (c === 'IQD' ? 'USD' : 'IQD'))}
                  className="print-hide ms-2 cursor-pointer rounded border border-border-strong px-2 py-0.5 text-[11px] font-bold text-primary"
                >
                  {t('تبديل إلى')} {stmtCurrency === 'IQD' ? 'USD' : t('د.ع')}
                </button>
              </span>
              <span>
                {t('الرصيد النهائي:')}{' '}
                <strong className="num text-danger">
                  {stmtLoading || stmtError ? '—' : formatMoney(stmtBalance, stmtCurrency)}
                </strong>
              </span>
            </div>
            <div
              className="w-full overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label={t('جدول كشف حساب العميل')}
            >
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr>
                    <th className="border-b border-border px-2.5 py-2 text-start text-[11.5px] font-bold text-muted">
                      {t('التاريخ')}
                    </th>
                    <th className="border-b border-border px-2.5 py-2 text-start text-[11.5px] font-bold text-muted">
                      {t('البيان')}
                    </th>
                    <th className="border-b border-border px-2.5 py-2 to-end text-[11.5px] font-bold text-muted">
                      {t('مدين (+)')}
                    </th>
                    <th className="border-b border-border px-2.5 py-2 to-end text-[11.5px] font-bold text-muted">
                      {t('دائن (-)')}
                    </th>
                    <th className="border-b border-border px-2.5 py-2 to-end text-[11.5px] font-bold text-muted">
                      {t('الرصيد')}
                    </th>
                  </tr>
                </thead>
                <tbody id="stmtBody">
                  {stmtLoading ? (
                    <tr>
                      <td colSpan={5} className="px-2.5 py-4 text-center text-muted">
                        {t('جارٍ تحميل كشف الحساب...')}
                      </td>
                    </tr>
                  ) : stmtError ? (
                    <tr><td colSpan={5} role="alert">{t('تعذر تحميل الكشف. أغلق النافذة وأعد المحاولة.')}</td></tr>
                  ) : stmtRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-2.5 py-4 text-center text-muted">
                        {t('لا توجد حركات مسجلة لهذه العملة بعد.')}
                      </td>
                    </tr>
                  ) : (
                    stmtRows.map((row, idx) => (
                      <tr key={`${row.date}-${idx}`} className="border-b border-border last:border-b-0">
                        <td className="px-2.5 py-2">
                          <span className="num">{row.date}</span>
                        </td>
                        <td className="px-2.5 py-2">{row.description}</td>
                        <td className="px-2.5 py-2 to-end">
                          <span className="num">{formatMoney(row.debit, stmtCurrency)}</span>
                        </td>
                        <td className="px-2.5 py-2 to-end">
                          <span className="num">{formatMoney(row.credit, stmtCurrency)}</span>
                        </td>
                        <td className="px-2.5 py-2 to-end">
                          <span className="num font-bold">
                            {formatMoney(row.balance, stmtCurrency)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </AppDialog>

      {/* Add / Edit Customer Modal (BUG-009) */}
      <AppDialog
        open={addCustOpen}
        onOpenChange={(open) => {
          setAddCustOpen(open);
          if (!open) setEditingCustomer(null);
        }}
        title={editingCustomer ? t('تعديل العميل — {0}', editingCustomer.name) : t('إضافة عميل جديد')}
        mode="modal"
        widthClassName="max-w-[440px]"
        contentId="customerModal"
        footer={
          <>
            <Button onClick={() => setAddCustOpen(false)}>{t('إلغاء')}</Button>
            <Button
              id="saveCustomerBtn"
              variant="primary"
              disabled={saving.busy}
              onClick={() =>
                void saving.run(async () => {
                  setAttempted(true);
                  if (validation.error) return;
                  const ok =
                    editingCustomer && onUpdateCustomer
                      ? await onUpdateCustomer({
                          id: editingCustomer.id,
                          name,
                          city,
                          iqdLimitRaw,
                          usdLimitRaw,
                        })
                      : await onAddCustomer({ name, city, iqdLimitRaw, usdLimitRaw, idempotencyKey: createKey.getKey() });
                  if (ok) {
                    createKey.reset();
                    setAttempted(false);
                    setEditingCustomer(null);
                    setAddCustOpen(false);
                  }
                })
              }
            >
              {editingCustomer ? t('حفظ التعديلات') : t('حفظ العميل')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="ncName" className="text-[12.5px] font-semibold text-ink-2">
            {t('اسم العميل / المحل')}
          </label>
          <Input
            id="ncName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={showErr && validation.field === 'name'}
            aria-describedby={showErr ? 'ncErr' : undefined}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="ncCity" className="text-[12.5px] font-semibold text-ink-2">
            {t('المدينة')}
          </label>
          <Input id="ncCity" value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="ncLimIqd" className="text-[12.5px] font-semibold text-ink-2">
              {t('سقف الائتمان (د.ع)')}
            </label>
            <Input
              id="ncLimIqd"
              dir="ltr"
              type="text"
              inputMode="numeric"
              value={iqdLimitRaw}
              onChange={(e) => setIqdLimitRaw(e.target.value)}
              aria-invalid={showErr && validation.field === 'iqdLimit'}
              aria-describedby={showErr ? 'ncErr' : undefined}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ncLimUsd" className="text-[12.5px] font-semibold text-ink-2">
              {t('سقف الائتمان ($)')}
            </label>
            <Input
              id="ncLimUsd"
              dir="ltr"
              type="text"
              inputMode="decimal"
              value={usdLimitRaw}
              onChange={(e) => setUsdLimitRaw(e.target.value)}
              aria-invalid={showErr && validation.field === 'usdLimit'}
              aria-describedby={showErr ? 'ncErr' : undefined}
            />
          </div>
        </div>
        {showErr && (
          <span id="ncErr" role="alert" className="text-[12px] font-semibold text-danger">
            {validation.error}
          </span>
        )}
      </AppDialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        title={archiveTarget ? t('أرشفة العميل «{0}»', archiveTarget.name) : t('أرشفة عميل')}
        body={t('سيتم إخفاء العميل من قائمة العملاء النشطين مع الاحتفاظ الكامل بكشف الحساب والفواتير السابقة.')}
        onConfirm={async () => {
          if (archiveTarget && onArchiveCustomer) {
            await onArchiveCustomer(archiveTarget.id);
          }
        }}
      />
    </section>
  );
}
