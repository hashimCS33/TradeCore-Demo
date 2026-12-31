import * as React from 'react';
import { Button } from '@/components/ui/button';
import { AppDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useSingleFlight } from '@/lib/singleFlight';
import { t } from '@/lib/i18n';

export interface AddWarehouseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddWarehouse: (params: { name: string; location: string }) => Promise<boolean>;
}

export function AddWarehouseDialog({ open, onOpenChange, onAddWarehouse }: AddWarehouseDialogProps) {
  const [name, setName] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [attempted, setAttempted] = React.useState(false);
  const saving = useSingleFlight();
  const showErr = attempted && !name.trim();

  React.useEffect(() => {
    if (!open) return;
    setName('');
    setLocation('');
    setAttempted(false);
  }, [open]);

  const save = () =>
    saving.run(async () => {
      setAttempted(true);
      if (name.trim() && (await onAddWarehouse({ name, location }))) onOpenChange(false);
    });

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('إضافة مخزن جديد')}
      widthClassName="max-w-[420px]"
      contentId="warehouseModal"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>{t('إلغاء')}</Button>
          <Button id="saveWarehouseBtn" variant="primary" disabled={saving.busy} onClick={() => void save()}>
            {t('حفظ المخزن')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="nwName" className="text-[12.5px] font-semibold text-ink-2">
          {t('اسم المخزن')}
        </label>
        <Input
          id="nwName"
          value={name}
          maxLength={150}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={showErr}
          aria-describedby={showErr ? 'nwErr' : undefined}
        />
        {showErr && (
          <span id="nwErr" role="alert" className="text-[12px] font-semibold text-danger">
            {t('يرجى إدخال اسم المخزن.')}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="nwLocation" className="text-[12.5px] font-semibold text-ink-2">
          {t('الموقع (اختياري)')}
        </label>
        <Input id="nwLocation" value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} />
      </div>
    </AppDialog>
  );
}
