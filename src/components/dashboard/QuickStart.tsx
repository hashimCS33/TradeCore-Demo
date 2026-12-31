import { CheckCircle2, Circle, X } from 'lucide-react';
import { t } from '@/lib/i18n';

export interface QuickStartStep {
  label: string;
  done: boolean;
  onOpen: () => void;
}

export interface QuickStartProps {
  title: string;
  steps: ReadonlyArray<QuickStartStep>;
  onDismiss: () => void;
}

export function QuickStart({ title, steps, onDismiss }: QuickStartProps) {
  return (
    <div
      id="onboardingChecklist"
      className="print-hide flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-primary/25 bg-primary-soft/50 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
        <span className="font-extrabold text-primary">{title}</span>
        {steps.map(({ label, done, onOpen }, i) => {
          const Icon = done ? CheckCircle2 : Circle;
          return (
            <button
              key={label}
              type="button"
              data-done={done}
              onClick={onOpen}
              className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-ink hover:text-primary"
            >
              <Icon className={done ? 'h-3.5 w-3.5 text-primary' : 'h-3.5 w-3.5 text-muted'} aria-hidden="true" />
              <span>{i + 1}. {label}</span>
              {done && <span className="sr-only">{t('(مكتملة)')}</span>}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={t('إخفاء قائمة البداية السريعة')}
        onClick={onDismiss}
        className="cursor-pointer rounded p-1 text-muted hover:text-ink"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
