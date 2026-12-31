import { t } from '@/lib/i18n';

export default function SignInShowcase() {
  return (
    <div className="auth-illustration">
      <img src="/depot.svg" alt="" width="690" height="536"/>
      <p>{t('من باب المخزن إلى دفتر الحسابات')}</p>
      <span>{t('الفواتير والمخزون والتحصيل في مساحة عمل واحدة')}</span>
    </div>
  );
}
