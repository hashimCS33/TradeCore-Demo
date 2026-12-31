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
];

const CHECKS = ['دينار ودولار', 'جرد المخزون', 'مخازن متعددة'];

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
          <nav aria-label="روابط الصفحة الرئيسية" className="home-nav">
            <a href="/story">يوم التاجر</a>
            <a href="#preview" aria-current={activeLink === 'preview' ? 'location' : undefined}>واجهة النظام</a>
            <a href="#features" aria-current={activeLink === 'features' ? 'location' : undefined}>المميزات</a>
          </nav>

          <div className="home-actions">
            <button
              type="button"
              id="landingThemeToggle"
              className="home-btn home-icon-btn"
              aria-pressed={light}
              onClick={onToggleTheme}
              aria-label={light ? 'تبديل للوضع الداكن' : 'تبديل للوضع الفاتح'}
            >
              {light ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            <button type="button" id="goToLoginBtn" className="home-btn" onClick={onGoToLogin}>تسجيل الدخول</button>
            <button type="button" id="openDemoModalBtn" className="home-btn home-btn-primary" onClick={onEnterDemo}>جرّب النظام الآن</button>
          </div>
        </div>
      </header>

      <main>
        <section className="home-hero" aria-labelledby="homeTitle">
          <div className="home-shell home-hero-grid">
            <div className="home-copy">
              <span className="home-pill">
                مصمّم لتجّار الجملة في العراق
              </span>
              <h1 id="homeTitle" className="home-title">
                تجارتك ومخزونك وديونك
                <span>في مكان واحد.</span>
              </h1>
              <p className="home-lede">
                أصدر فواتير البيع والشراء، تابع حركة البضاعة بين مخازنك، واعرف ما لك وما عليك بدفتر مستقل لكلّ من الدينار والدولار.
              </p>
              <div className="home-cta">
                <button type="button" id="heroStartBtn" className="home-btn home-btn-primary" onClick={onEnterDemo}>
                  جرّب النظام الآن
                  <ArrowLeft aria-hidden="true" />
                </button>
                <button type="button" id="heroLoginBtn" className="home-btn" onClick={onGoToLogin}>تسجيل الدخول</button>
              </div>
              <ul className="home-checks">
                {CHECKS.map((item) => (
                  <li key={item}><Check aria-hidden="true" />{item}</li>
                ))}
              </ul>
            </div>

            <img className="depot" src="/depot.svg" width="690" height="536" alt="شاحنة تحميل أمام مخزن على ضفة دجلة" fetchPriority="high"/>
          </div>
        </section>

        <section id="features" aria-labelledby="featuresTitle" className="home-features home-shell">
          <div className="home-rule">
            <h2 id="featuresTitle">مميزات النظام</h2>
            <i aria-hidden="true" />
          </div>
          <ul className="home-features-list">
            {FEATURES.map(({ icon: Icon, title, desc, points }) => (
              <li key={title} className="home-feature">
                <div className="home-feature-head">
                  <span className="home-feature-icon"><Icon aria-hidden="true" /></span>
                  <div>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                  </div>
                </div>
                <ul>
                  {points.map((point) => (
                    <li key={point}><Check aria-hidden="true" />{point}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
        <section className="home-shell home-tour" aria-labelledby="tourTitle">
          <div className="tour-copy">
            <h2 id="tourTitle">دفتران للدينار والدولار</h2>
            <p>راجع المبالغ المستحقة ونسب التسديد لكل عملة على حدة. جرّب استلام بضاعة في مخزنين في جولة «يوم التاجر».</p>
            <a href="/story" className="home-btn">ابدأ الجولة <ArrowLeft/></a>
          </div>
            <div id="preview" className="home-stage" role="group" aria-label="معاينة واجهة تريدكور ببيانات تجريبية">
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

      <footer className="home-footer">تريدكور (TradeCore) · تطوير CodeHash — نظام إدارة تجارة الجملة والمخازن</footer>
    </div>
  );
}
