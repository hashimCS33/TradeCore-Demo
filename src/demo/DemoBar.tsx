import * as React from 'react';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { isModeChange, isPersistent, resetDemo, useDemoMode } from './storage';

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
  const mode = useDemoMode();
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

  // Another tab deleted or replaced the data: what this tab shows no longer exists.
  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (isModeChange(event)) window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const about = mode === 'scratch' ? 'بدأت من الصفر' : 'كل البيانات وهمية';
  const reset = () => {
    resetDemo();
    try {
      sessionStorage.setItem(RESET_NOTICE, '1');
    } catch {
      // Without storage the reset still happens; only the confirmation line is lost.
    }
    // A full load also drops half-typed invoices that refer to the old records.
    window.location.assign('/login');
  };

  return (
    <aside id="demoBar" className="print-hide" aria-label="النسخة التجريبية">
      <strong><FlaskConical size={15} aria-hidden="true" />نسخة تجريبية</strong>
      <span className="demo-bar-note" role="status">
        {justReset && !mode
          ? 'حُذفت بياناتك من هذا المتصفح. اختر كيف تريد أن تبدأ من جديد.'
          : isPersistent()
            ? `${about}، وتعديلاتك محفوظة في متصفحك فقط.`
            : `${about}. متصفحك يمنع التخزين، فستضيع تعديلاتك عند إغلاق الصفحة أو تحديثها.`}
      </span>
      {mode && (
        <button type="button" id="resetDemoBtn" onClick={() => setConfirming(true)}>
          <RotateCcw size={14} aria-hidden="true" />إعادة ضبط التجربة
        </button>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="إعادة ضبط التجربة"
        body="ستُحذف كل بياناتك المحفوظة في هذا المتصفح، وتعود إلى شاشة اختيار طريقة البدء. لا يمكن التراجع عن ذلك."
        confirmLabel="حذف البيانات وإعادة الضبط"
        onConfirm={reset}
      />
    </aside>
  );
}
