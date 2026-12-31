import { ArrowDownLeft, ArrowUpRight, PackageOpen, TrendingUp } from 'lucide-react';
import { formatCompactAmount } from '@/lib/format';
import type { BackendDashboardSummaryDto } from '@/lib/tradeApi';
import { t } from '@/lib/i18n';

export interface KpiCardsProps {
  dashboard: BackendDashboardSummaryDto;
  overLimitCount: number;
}

export function KpiCards({ dashboard: d, overLimitCount }: KpiCardsProps) {
  const metrics = [
    { title: t('إجمالي المبيعات'), iqd: d.totalSalesIqd, usd: d.totalSalesUsd, icon: TrendingUp },
    { title: t('ذمم العملاء'), iqd: d.totalReceivablesIqd, usd: d.totalReceivablesUsd, icon: ArrowDownLeft },
    { title: t('مستحقات الموردين'), iqd: d.totalPayablesIqd, usd: d.totalPayablesUsd, icon: ArrowUpRight },
  ];
  return (
    <div className="metrics">
      {metrics.map(({ title, iqd, usd, icon: Icon }) => (
        <article key={title}>
          <h2><Icon />{title}</h2>
          <div><bdi dir="ltr">{formatCompactAmount(iqd, 'IQD')}</bdi> <small>{t('د.ع')}</small></div>
          <p><bdi dir="ltr">{formatCompactAmount(usd, 'USD')}</bdi> <small>USD</small></p>
        </article>
      ))}
      <article>
        <h2><PackageOpen />{t('متابعة المخزون')}</h2>
        <div><bdi>{d.productCount}</bdi> <small>{t('صنف في {0} مخازن', d.warehouseCount, d.productCount)}</small></div>
        <p className={d.lowStockCount ? 'text-warn' : 'text-ok'}>{t('{0} دون حد الطلب', d.lowStockCount)}</p>
      </article>
      <div className={overLimitCount ? 'credit-count text-danger' : 'credit-count text-muted'}>
        {overLimitCount ? t('تجاوز حد الائتمان لدى {0} من العملاء', overLimitCount) : t('لا توجد تجاوزات لحد الائتمان')}
      </div>
    </div>
  );
}
