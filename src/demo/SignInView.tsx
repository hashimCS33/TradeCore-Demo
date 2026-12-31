import '@/auth.css';
import * as React from 'react';
import { ArrowRight, Boxes, Receipt, ShieldCheck } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import Showcase from '@/components/landing/SignInShowcase';
import { Button } from '@/components/ui/button';
import { getRoleLabel } from '@/lib/rbac';
import { DEMO_USERS } from './users';
import { t } from '@/lib/i18n';

export interface SignInViewProps {
  onSignIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onBackToLanding?: () => void;
}

const OPTIONS = {
  Owner: { icon: ShieldCheck, note: 'كل الصلاحيات' },
  WarehouseManager: { icon: Boxes, note: 'المخزون والمشتريات والجرد' },
  SalesClerk: { icon: Receipt, note: 'فواتير البيع وسندات القبض' },
  PlatformAdmin: { icon: ShieldCheck, note: '' },
} as const;

/** The sign-in screen: a role choice, with no fields to type credentials into. */
export function SignInView({ onSignIn, onBackToLanding }: SignInViewProps) {
  const [error, setError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const enter = async (email: string) => {
    setError('');
    setSubmitting(true);
    try {
      const result = await onSignIn(email, '');
      if (!result.ok) setError(result.error ?? t('تعذر الدخول إلى النسخة التجريبية.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="view-auth" aria-label={t('الدخول إلى النسخة التجريبية')}>
      <div className="auth-card">
        <Brand />
        <h1>{t('جرّب تريدكور')}</h1>
        <p>{t('ادخل بضغطة واحدة، بلا حساب ولا كلمة مرور. اختر الدور الذي تريد تجربته.')}</p>
        <div className="demo-roles">
          {DEMO_USERS.map((user) => {
            const { icon: Icon, note } = OPTIONS[user.role];
            return (
              <Button
                key={user.role}
                data-demo-role={user.role}
                variant={user.role === 'Owner' ? 'primary' : 'default'}
                disabled={submitting}
                onClick={() => void enter(user.email)}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{t('الدخول بصفة')} {getRoleLabel(user.role)}<small>{note && t(note)}</small></span>
              </Button>
            );
          })}
          {error && <span role="alert" className="text-[12px] font-semibold text-danger">{error}</span>}
          {onBackToLanding && (
            <button type="button" className="demo-back" onClick={onBackToLanding}>
              <ArrowRight size={16} aria-hidden="true" />{t('العودة إلى الصفحة التعريفية')}
            </button>
          )}
        </div>
      </div>
      <div className="auth-showcase" aria-hidden="true">
        <Showcase />
      </div>
    </section>
  );
}
