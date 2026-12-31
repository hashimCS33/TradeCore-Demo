import * as React from 'react';
import { ArrowRight, Check, Database, Sprout } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { Button } from '@/components/ui/button';
import { startDemo, type DemoMode } from './storage';
import { t } from '@/lib/i18n';

export interface ModeSelectViewProps {
  /** Runs once the chosen mode is stored. */
  onStarted: () => void;
  onBackToLanding?: () => void;
}

const MODES = [
  {
    mode: 'seeded',
    icon: Database,
    title: 'تجربة ببيانات جاهزة',
    note: 'شركة جملة نموذجية تعمل منذ أسابيع، لتستكشف النظام فوراً.',
    points: ['أصناف ومخازن وعملاء وموردون', 'فواتير وديون وحركات مخزون واقعية', 'تقارير ورسوم بيانية مكتملة'],
    action: 'ابدأ بالبيانات الجاهزة',
  },
  {
    mode: 'scratch',
    icon: Sprout,
    title: 'البدء من الصفر',
    note: 'نشاط تجاري فارغ تبنيه بنفسك خطوة بخطوة.',
    points: ['كل الأرصدة والإحصاءات تبدأ من صفر', 'أضف مخازنك وأصنافك وعملاءك ومورديك', 'الدينار والدولار جاهزان للاستخدام'],
    action: 'ابدأ من الصفر',
  },
] as const satisfies ReadonlyArray<{ mode: DemoMode; [key: string]: unknown }>;

/** The welcome screen: sample business or empty one. */
export function ModeSelectView({ onStarted, onBackToLanding }: ModeSelectViewProps) {
  const [error, setError] = React.useState('');

  const choose = (mode: DemoMode) => {
    try {
      startDemo(mode);
    } catch {
      setError(t('تعذر حفظ البيانات في متصفحك. أفرغ بعض مساحة التخزين ثم أعد المحاولة.'));
      return;
    }
    onStarted();
  };

  return (
    <section id="view-mode" aria-labelledby="modeTitle">
      <Brand />
      <h1 id="modeTitle">{t('أهلاً بك في تريدكور')}</h1>
      <p>{t('كيف تريد أن تبدأ التجربة؟')}</p>
      <div className="mode-options">
        {MODES.map(({ mode, icon: Icon, title, note, points, action }) => (
          <article key={mode}>
            <h2><Icon size={22} aria-hidden="true" />{t(title)}</h2>
            <p>{t(note)}</p>
            <ul>
              {points.map((point) => <li key={point}><Check size={16} aria-hidden="true" />{t(point)}</li>)}
            </ul>
            <Button data-demo-mode={mode} variant={mode === 'seeded' ? 'primary' : 'default'} onClick={() => choose(mode)}>
              {t(action)}
            </Button>
          </article>
        ))}
      </div>
      {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
      <p className="mode-note">{t('تُحفظ تجربتك في متصفحك فقط، ويمكنك العودة إلى هذه الشاشة متى شئت من «إعادة ضبط التجربة».')}</p>
      {onBackToLanding && (
        <button type="button" className="demo-back" onClick={onBackToLanding}>
          <ArrowRight size={16} aria-hidden="true" />{t('العودة إلى الصفحة التعريفية')}
        </button>
      )}
    </section>
  );
}
