import { ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { t } from '@/lib/i18n';

export interface MissingRecordsProps {
  title: string;
  /** What must exist first. `onAdd` is left out when the user's role cannot add it. */
  missing: ReadonlyArray<{ label: string; onAdd?: () => void }>;
}

/** Stands in for an invoice form that has nothing to choose from yet. */
export function MissingRecords({ title, missing }: MissingRecordsProps) {
  return (
    <Card>
      <div className="no-records p-6" role="status">
        <ListChecks size={26} aria-hidden="true" />
        <strong className="text-[16px] text-ink">{title}</strong>
        <span>{t('يلزم أولاً:')} {missing.map((m) => m.label).join(t('، '))}.</span>
        <div className="flex flex-wrap justify-center gap-2">
          {missing.map(({ label, onAdd }) => onAdd && <Button key={label} onClick={onAdd}>{label}</Button>)}
        </div>
      </div>
    </Card>
  );
}
