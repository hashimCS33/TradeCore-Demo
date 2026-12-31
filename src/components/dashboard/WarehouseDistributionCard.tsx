import { ArrowUpLeft } from 'lucide-react';
import { Card, CardTitle } from '@/components/ui/card';
import type { WarehouseStockSummary } from '@/types/trade';
import { t } from '@/lib/i18n';

export interface WarehouseDistributionCardProps {
  warehouses: ReadonlyArray<WarehouseStockSummary>;
  onOpen: () => void;
}

const colors = ['var(--color-chart-iqd)', 'var(--color-chart-usd)', '#e9a14d', '#a488da', '#d47993'];

export function WarehouseDistributionCard({ warehouses, onOpen }: WarehouseDistributionCardProps) {
  const total = warehouses.reduce((sum, w) => sum + w.cartons, 0);
  let offset = 0;
  return (
    <Card className="distribution">
      <div className="chart-head">
        <CardTitle>{t('توزيع المخزون')}</CardTitle>
        <button type="button" onClick={onOpen}>{t('المخازن')} <ArrowUpLeft size={16}/></button>
      </div>
      <div className="stock-layout">
        <div className="stock-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" stroke="var(--color-surface-sub)"/>
            {total > 0 && warehouses.map((wh, i) => {
              const size = wh.cartons / total * 100;
              const start = offset;
              offset += size;
              const arc = size === 100 ? size : size - Math.min(.8, size * .15);
              return <circle key={wh.id} cx="60" cy="60" r="52" stroke={colors[i % colors.length]}
                pathLength="100" strokeDasharray={arc + ' ' + (100 - arc)} strokeDashoffset={-start}/>;
            })}
          </svg>
          <strong className="num">{total.toLocaleString('en-US')}</strong>{t('كرتون')}
        </div>
        <ul>
          {warehouses.map((wh, i) => (
            <li key={wh.id}>
              <i style={{background: colors[i % colors.length]}}/>
              <bdi>{wh.name}</bdi>
              <span className="num">{wh.cartons.toLocaleString('en-US')}</span>
              <span className="num">{wh.percent}%</span>
            </li>
          ))}
          {!warehouses.length && <li>{t('لا توجد مخازن لعرضها.')}</li>}
        </ul>
      </div>
    </Card>
  );
}
