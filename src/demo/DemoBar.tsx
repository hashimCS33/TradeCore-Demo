import * as React from 'react';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { isPersistent, resetDb } from './storage';

const RESET_NOTICE = 'tradecore-demo:reset-done';

function takeResetNotice(): boolean {
  try {
    const done = sessionStorage.getItem(RESET_NOTICE) !== null;
    sessionStorage.removeItem(RESET_NOTICE);
    return done;
  } catch {
    return false;
  }
}

/** Always-visible demo indicator, shown above every screen of the demo build. */
export function DemoBar() {
  const [confirming, setConfirming] = React.useState(false);
  const [justReset, setJustReset] = React.useState(false);

  React.useEffect(() => {
    if (takeResetNotice()) setJustReset(true);
  }, []);
  React.useEffect(() => {
    if (!justReset) return;
    const timer = window.setTimeout(() => setJustReset(false), 5000);
    return () => window.clearTimeout(timer);
  }, [justReset]);

  const reset = () => {
    resetDb();
    try {
      sessionStorage.setItem(RESET_NOTICE, '1');
    } catch {
      // Without storage the reset still happens; only the confirmation line is lost.
    }
    // A reload also drops half-typed invoices that refer to the old records.
    window.location.reload();
  };

  return (
    <aside id="demoBar" className="print-hide" aria-label="النسخة التجريبية">
      <strong><FlaskConical size={15} aria-hidden="true" />نسخة تجريبية</strong>
      <span className="demo-bar-note" role="status">
        {justReset
          ? 'تمت إعادة البيانات التجريبية إلى حالتها الأصلية.'
          : isPersistent()
            ? 'كل البيانات وهمية، وتعديلاتك محفوظة في متصفحك فقط.'
            : 'كل البيانات وهمية. متصفحك يمنع التخزين، فستضيع تعديلاتك عند إغلاق الصفحة.'}
      </span>
      <button type="button" id="resetDemoBtn" onClick={() => setConfirming(true)}>
        <RotateCcw size={14} aria-hidden="true" />إعادة ضبط البيانات
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="إعادة ضبط البيانات التجريبية"
        body="ستُحذف كل الفواتير والسجلات التي أضفتها أو عدّلتها في هذا المتصفح، وتعود البيانات التجريبية الأصلية. لا يمكن التراجع عن ذلك."
        confirmLabel="إعادة الضبط"
        onConfirm={reset}
      />
    </aside>
  );
}
