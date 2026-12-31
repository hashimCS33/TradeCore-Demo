import { ArrowDownLeft, ArrowUpRight, PackageOpen, TrendingUp } from 'lucide-react';
import { formatCompactAmount } from '@/lib/format';
import type { BackendDashboardSummaryDto } from '@/lib/tradeApi';

export interface KpiCardsProps {
  dashboard: BackendDashboardSummaryDto;
  overLimitCount: number;
}

export function KpiCards({ dashboard: d, overLimitCount }: KpiCardsProps) {
  const metrics = [
    { title: 'إجمالي المبيعات', iqd: d.totalSalesIqd, usd: d.totalSalesUsd, icon: TrendingUp },
    { title: 'ذمم العملاء', iqd: d.totalReceivablesIqd, usd: d.totalReceivablesUsd, icon: ArrowDownLeft },
    { title: 'مستحقات الموردين', iqd: d.totalPayablesIqd, usd: d.totalPayablesUsd, icon: ArrowUpRight },
  ];
  return (
    <div className="metrics">
      {metrics.map(({ title, iqd, usd, icon: Icon }) => (
        <article key={title}>
          <h2><Icon />{title}</h2>
          <div><bdi dir="ltr">{formatCompactAmount(iqd, 'IQD')}</bdi> <small>د.ع</small></div>
          <p><bdi dir="ltr">{formatCompactAmount(usd, 'USD')}</bdi> <small>USD</small></p>
        </article>
      ))}
      <article>
        <h2><PackageOpen />متابعة المخزون</h2>
        <div><bdi>{d.productCount}</bdi> <small>صنف في {d.warehouseCount} مخازن</small></div>
        <p className={d.lowStockCount ? 'text-warn' : 'text-ok'}>{d.lowStockCount} دون حد الطلب</p>
      </article>
      <div className={overLimitCount ? 'credit-count text-danger' : 'credit-count text-muted'}>
        {overLimitCount ? `تجاوز حد الائتمان لدى ${overLimitCount} من العملاء` : 'لا توجد تجاوزات لحد الائتمان'}
      </div>
    </div>
  );
}
