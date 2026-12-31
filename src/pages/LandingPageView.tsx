import { Brand } from '@/components/layout/Brand';
import * as React from 'react';
import {
  ArrowLeft,
  Check,
  FileText,
  Moon,
  Sun,
  Users,
  Warehouse,
} from 'lucide-react';
import { HeroDashboard } from '@/components/landing/HeroDashboard';
import { useHomeMotion } from '@/components/landing/useHomeMotion';
import '@/components/landing/home.css';
import { t } from '@/lib/i18n';

export interface LandingPageViewProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onGoToLogin: () => void;
  /** Enters the sample workspace as its owner. */
  onEnterDemo: () => void;
}

const FEATURES = [
  {
    icon: Warehouse,
    title: 'المخزون',
    desc: 'المخازن المتعددة والجرد الفعلي',
    points: ['تحويل بين المخازن', 'جرد فعلي واعتماد الفروقات', 'منع البيع برصيد سالب'],
  },
  {
    icon: FileText,
    title: 'الفواتير',
    desc: 'فواتير البيع والشراء بالدينار والدولار',
    points: ['فواتير جملة ومشتريات', 'طباعة A4 نظيفة', 'تصدير CSV للتدقيق'],
  },
  {
    icon: Users,
    title: 'الديون',
    desc: 'ذمم العملاء والموردين',
    points: ['كشف حساب فوري', 'أعمار الذمم', 'سقف ائتمان وسندات قبض'],
  },
] as const;

const CHECKS = ['دينار ودولار', 'جرد المخزون', 'مخازن متعددة'] as const;

export function LandingPageView({
  isDark,
  onToggleTheme,
  onGoToLogin,
  onEnterDemo,
}: LandingPageViewProps) {
  const light = !isDark;
  const [activeLink, setActiveLink] = React.useState('preview');
  const rootRef = React.useRef<HTMLDivElement>(null);
  useHomeMotion(rootRef);

  React.useEffect(() => {
    const features = document.getElementById('features');
    if (!features) return;
    const observer = new IntersectionObserver(
      ([entry]) => setActiveLink(entry!.isIntersecting ? 'features' : 'preview'),
      { rootMargin: '-45% 0px -45% 0px' },
    );
    observer.observe(features);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} id="view-landing" className="tc-home" data-theme={light ? 'light' : 'dark'}>
      <header className="home-header">
        <div className="home-shell">
          <Brand />
          <nav aria-label={t('روابط الصفحة الرئيسية')} className="home-nav">
            <a href="/story">{t('يوم التاجر')}</a>
            <a href="#preview" aria-current={activeLink === 'preview' ? 'location' : undefined}>{t('واجهة النظام')}</a>
            <a href="#features" aria-current={activeLink === 'features' ? 'location' : undefined}>{t('المميزات')}</a>
          </nav>

          <div className="home-actions">
            <button
              type="button"
              id="landingThemeToggle"
              className="home-btn home-icon-btn"
              aria-pressed={light}
              onClick={onToggleTheme}
              aria-label={light ? t('تبديل للوضع الداكن') : t('تبديل للوضع الفاتح')}
            >
              {light ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            <button type="button" id="goToLoginBtn" className="home-btn" onClick={onGoToLogin}>{t('تسجيل الدخول')}</button>
            <button type="button" id="openDemoModalBtn" className="home-btn home-btn-primary" onClick={onEnterDemo}>{t('جرّب النظام الآن')}</button>
          </div>
        </div>
      </header>

      <main>
        <section className="home-hero" aria-labelledby="homeTitle">
          <div className="home-shell home-hero-grid">
            <div className="home-copy">
              <span className="home-pill">
                {t('مصمّم لتجّار الجملة في العراق')}
              </span>
              <h1 id="homeTitle" className="home-title">
                {t('تجارتك ومخزونك وديونك')}
                <span>{t('في مكان واحد.')}</span>
              </h1>
              <p className="home-lede">
                {t('أصدر فواتير البيع والشراء، تابع حركة البضاعة بين مخازنك، واعرف ما لك وما عليك بدفتر مستقل لكلّ من الدينار والدولار.')}
              </p>
              <div className="home-cta">
                <button type="button" id="heroStartBtn" className="home-btn home-btn-primary" onClick={onEnterDemo}>
                  {t('جرّب النظام الآن')}
                  <ArrowLeft aria-hidden="true" />
                </button>
                <button type="button" id="heroLoginBtn" className="home-btn" onClick={onGoToLogin}>{t('تسجيل الدخول')}</button>
              </div>
              <ul className="home-checks">
                {CHECKS.map((item) => (
                  <li key={item}><Check aria-hidden="true" />{t(item)}</li>
                ))}
              </ul>
            </div>

            <img className="depot" src="/depot.svg" width="690" height="536" alt={t('شاحنة تحميل أمام مخزن على ضفة دجلة')} fetchPriority="high"/>
          </div>
        </section>

        <section id="features" aria-labelledby="featuresTitle" className="home-features home-shell">
          <div className="home-rule">
            <h2 id="featuresTitle">{t('مميزات النظام')}</h2>
            <i aria-hidden="true" />
          </div>
          <ul className="home-features-list">
            {FEATURES.map(({ icon: Icon, title, desc, points }) => (
              <li key={title} className="home-feature">
                <div className="home-feature-head">
                  <span className="home-feature-icon"><Icon aria-hidden="true" /></span>
                  <div>
                    <h3>{t(title)}</h3>
                    <p>{t(desc)}</p>
                  </div>
                </div>
                <ul>
                  {points.map((point) => (
                    <li key={point}><Check aria-hidden="true" />{t(point)}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
        <section className="home-shell home-tour" aria-labelledby="tourTitle">
          <div className="tour-copy">
            <h2 id="tourTitle">{t('دفتران للدينار والدولار')}</h2>
            <p>{t('راجع المبالغ المستحقة ونسب التسديد لكل عملة على حدة. جرّب استلام بضاعة في مخزنين في جولة «يوم التاجر».')}</p>
            <a href="/story" className="home-btn">{t('ابدأ الجولة')} <ArrowLeft/></a>
          </div>
            <div id="preview" className="home-stage" role="group" aria-label={t('معاينة واجهة تريدكور ببيانات تجريبية')}>
              <div className="home-stage-in">
                <div id="heroPose">
                  <div id="heroTilt">
                    <HeroDashboard />
                  </div>
                </div>
              </div>
            </div>
        </section>
      </main>

      <footer className="home-footer">{t('تريدكور (TradeCore) · تطوير CodeHash — نظام إدارة تجارة الجملة والمخازن')}</footer>
    </div>
  );
}
