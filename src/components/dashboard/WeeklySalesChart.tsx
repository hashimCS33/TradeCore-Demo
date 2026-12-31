import { useState } from 'react';
import { Card, CardTitle } from '@/components/ui/card';
import { formatMoney, formatCompactAmount } from '@/lib/format';
import type { DailySalesTotal } from '@/lib/tradeApi';
import type { Currency } from '@/types/trade';
import { t } from '@/lib/i18n';

const days = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'] as const;
const tick = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

export interface WeeklySalesChartProps {
  currency: Currency;
  onCurrency?: (value: Currency) => void;
  weeklySales?: readonly DailySalesTotal[];
}

export function WeeklySalesChart({ currency, onCurrency, weeklySales }: WeeklySalesChartProps) {
  const [point, setPoint] = useState<number | null>(null);
  const key = currency === 'USD' ? 'totalUsd' : 'totalIqd';
  const values = days.map((_, i) => weeklySales?.[i]?.[key] ?? 0);
  const peak = Math.max(1, ...values);
  const unit = 10 ** Math.floor(Math.log10(peak));
  const max = Math.ceil(peak / unit) * unit;
  const active = point ?? values.indexOf(Math.max(...values));
  const labels = values.map(value => formatCompactAmount(value, currency));

  return (
    <Card className="trend">
      <div className="chart-head">
        <CardTitle id="chartTitle">{t('حركة المبيعات الأسبوعية')}</CardTitle>
        <div className="switcher" role="group" aria-label={t('اختيار عملة الرسم البياني')}>
          {(['IQD', 'USD'] as const).map(code => (
            <button key={code} type="button" onClick={() => onCurrency?.(code)} aria-pressed={currency === code}
              aria-label={code === 'IQD' ? t('IQD دينار عراقي (د.ع)') : t('USD دولار أمريكي ($)')}>{code}</button>
          ))}
        </div>
      </div>
      {!weeklySales ? <p>{t('بيانات المبيعات الأسبوعية غير متاحة حالياً')}</p> : (
        <>
          <div className="chart-readout">
            {t(days[active]!)} <bdi>{weeklySales[active]?.date}</bdi>
            <strong className="num">{formatMoney(values[active]!, currency)}</strong>
          </div>
          <div id="salesChart" data-currency={currency} dir="ltr">
            <div className="scale" aria-hidden="true">
              {[4, 3, 2, 1, 0].map(i => <div key={i}><span>{tick.format(i * max / 4)}</span></div>)}
            </div>
            {days.map((day, i) => (
              <button type="button" key={day} aria-label={t(day) + ' ' + formatMoney(values[i]!, currency)}
                aria-pressed={active === i} onFocus={() => setPoint(i)} onClick={() => setPoint(i)}
                onPointerEnter={() => setPoint(i)}>
                <i style={{ height: (values[i]! / max * 100) + '%' }}/>
                <span>{t(day)}</span>
              </button>
            ))}
          </div>
          <table className="sr-only" aria-label={t('بيانات المبيعات الأسبوعية')}>
            <thead><tr><th>{t('اليوم')}</th><th>{t('القيمة')}</th></tr></thead>
            <tbody>{days.map((day, i) => <tr key={day}><td>{t(day)}</td><td>{labels[i]}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </Card>
  );
}
