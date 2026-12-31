import * as React from 'react';
import {
  BarChart3, FileText, LayoutDashboard, LogOut, Menu, Moon, Package, ShoppingBag,
  Sun, Search, Settings2, Keyboard, Users, Receipt, ChevronLeft, Plus, Warehouse,
  ArrowLeft, ShieldCheck, BookOpen, Banknote, Boxes, ClipboardCheck, CircleUserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppDialog } from '@/components/ui/dialog';
import { Brand } from './Brand';
import {
  canCreateSalesOrReceipts, canManageCatalog, canManagePurchases, canRecordSupplierPayment,
  canReturnSales, canVoidOrReturnPurchase, getRoleLabel, getSalesTabIds, getVisibleHubs,
} from '@/lib/rbac';
import type { NavSectionId } from '@/types/trade';
import { t } from '@/lib/i18n';

const hubs = [
  { id: 'dashboard', label: 'الرئيسية', short: 'الرئيسية', key: 'F1', icon: LayoutDashboard },
  { id: 'sales', label: 'المبيعات والعملاء', short: 'المبيعات', key: 'F2', icon: FileText },
  { id: 'purchases', label: 'المشتريات والموردون', short: 'المشتريات', key: 'F3', icon: ShoppingBag },
  { id: 'inventory', label: 'المخازن والأصناف', short: 'المخازن', key: 'F4', icon: Boxes },
  { id: 'reports', label: 'التقارير', short: 'التقارير', key: 'F5', icon: BarChart3 },
] as const;

export interface AppShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenReceipt: () => void;
  onOpenSales: () => void;
  onOpenCustomers: () => void;
  onOpenPurchase: () => void;
  onOpenSuppliers: () => void;
  activeWarehouseName?: string;
  userName: string;
  userEmail: string;
  userRole: string;
  onLogout: () => void;
  receiptTriggerRef: React.RefObject<HTMLButtonElement | null>;
  salesTriggerRef: React.RefObject<HTMLButtonElement | null>;
  children: React.ReactNode;
}

export function AppShell({
  activeSection, onSelectSection, isDark, onToggleTheme, onOpenReceipt, onOpenSales,
  onOpenCustomers, onOpenPurchase, onOpenSuppliers, activeWarehouseName,
  userName, userEmail, userRole, onLogout, receiptTriggerRef, salesTriggerRef, children,
}: AppShellProps) {
  const [panel, setPanel] = React.useState<'menu' | 'settings' | 'search' | null>(null);
  const [query, setQuery] = React.useState('');
  const [compact, setCompact] = React.useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const main = React.useRef<HTMLElement>(null);
  const role = getRoleLabel(userRole);
  const visible = hubs.filter(h => getVisibleHubs(userRole).includes(h.id));
  const canSell = canCreateSalesOrReceipts(userRole);
  const current = visible.find(h => h.id === activeSection);
  const initials = userName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join(' ');
  const openSearch = () => { setQuery(''); setPanel('search'); };

  const [navigation, setNavigation] = React.useState<{ id: NavSectionId; target?: string } | null>(null);

  function go(id: NavSectionId, target?: string, select = () => onSelectSection(id)) {
    setPanel(null);
    setNavigation({ id, target });
    select();
  }

  // Wait for React to mount the destination, including when a workspace is still loading.
  React.useLayoutEffect(() => {
    if (!navigation || navigation.id !== activeSection) return;
    const destination = navigation.target ? document.getElementById(navigation.target) : main.current;
    if (!destination) return;
    setNavigation(null);
    destination.focus({ preventScroll: true });
    if (navigation.target) destination.scrollIntoView({ block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [activeSection, navigation, children]);

  const shortcuts = [
    ...(getSalesTabIds(userRole).includes('customers') && visible.some(h => h.id === 'sales')
      ? [{ label: t('حسابات العملاء'), icon: Users, run: onOpenCustomers }] : []),
    ...(visible.some(h => h.id === 'purchases')
      ? [{ label: t('أرصدة الموردين'), icon: Banknote, run: () => go('purchases', 'suppliers-list', onOpenSuppliers) }] : []),
    { label: t('الجرد المخزني'), icon: ClipboardCheck, run: () => go('inventory', 'stocktake-sheet') },
  ];
  const commands = [
    ...visible.map(h => ({label: t(h.label), icon: h.icon, run: () => go(h.id)})),
    ...(canSell ? [
      {label: t('فاتورة بيع جديدة'), icon: FileText, run: onOpenSales},
      {label: t('تسجيل سند قبض'), icon: Receipt, run: onOpenReceipt},
    ] : []),
    ...(canManagePurchases(userRole) ? [{label: t('فاتورة شراء جديدة'), icon: ShoppingBag, run: onOpenPurchase}] : []),
    ...shortcuts,
    {label: t('إعدادات الحساب والصلاحيات'), icon: Settings2, run: () => setPanel('settings')},
  ].filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  const runAction = (run: () => void) => {
    setPanel(null);
    requestAnimationFrame(run);
  };

  React.useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]') || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        openSearch();
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey ||
          (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,[contenteditable]'))) return;
      const match = visible.find(h => h.key === e.key);
      if (match) {
        e.preventDefault();
        go(match.id);
      } else if (e.code === 'Slash') {
        const fields = main.current?.querySelectorAll<HTMLInputElement>('section input[type="search"],section input[id$="BarcodeInput"]');
        const field = Array.from(fields ?? []).find(input => !input.disabled && input.getClientRects().length);
        if (field) {
          e.preventDefault();
          field.focus();
          field.select();
        }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const renderNavigation = (mobile: boolean) => (
    <nav className="rail-nav" aria-label={mobile ? t('قائمة الجوال') : t('الأقسام الرئيسية')}>
      <h2>{t('مساحة العمل')}</h2>
      {visible.map(({id, icon: Icon, label, key}) => (
        <button key={id} type="button" data-view={mobile ? undefined : id} data-view-mobile={mobile ? id : undefined}
          aria-current={activeSection === id ? 'page' : undefined} aria-keyshortcuts={key} onClick={() => go(id)}>
          <Icon size={19} />{t(label)}<kbd>{key}</kbd>
        </button>
      ))}
      <h2>{t('وصول سريع')}</h2>
      {shortcuts.map(({label, icon: Icon, run}) => (
        <button key={label} type="button" onClick={() => runAction(run)}><Icon size={18}/>{label}</button>
      ))}
    </nav>
  );

  return (
    <div className="workspace" data-compact={compact}>
      <a href="#main-content" className="skip-link">{t('تخطي إلى المحتوى الرئيسي')}</a>
      <aside id="appSidebar" className="print-hide">
        <Brand />
        {renderNavigation(false)}
        <div className="rail-bottom">
          <div className="rail-art" aria-hidden="true" />
          <button type="button" onClick={() => setPanel('settings')}><Settings2 size={19}/>{t('الإعدادات والصلاحيات')}</button>
          <button type="button" id="logoutBtn" onClick={onLogout}><LogOut size={18}/>{t('تسجيل الخروج')}</button>
        </div>
      </aside>
      <header id="appTopbar" className="print-hide">
        <button id="openSidebarBtn" ref={menuRef} type="button" aria-label={t('القائمة')} aria-expanded={panel === 'menu'}
          aria-controls={panel === 'menu' ? 'mobileMenuPanel' : undefined} className="tool menu-button" onClick={() => setPanel('menu')}><Menu/></button>
        <div className="crumbs"><Warehouse size={18}/><bdi>{activeWarehouseName}</bdi><ChevronLeft size={14}/><strong id="crumbTitle">{current && t(current.label)}</strong></div>
        <button type="button" className="jump" aria-label={t('بحث سريع Ctrl K للانتقال إلى قسم أو إجراء')} aria-keyshortcuts="Control+k Meta+k" onClick={openSearch}>
          <Search size={17}/><span>{t('بحث سريع')}</span><kbd dir="ltr">Ctrl K</kbd>
        </button>
        <div className="app-tools">
          {canSell && <>
            <Button ref={receiptTriggerRef} id="openReceiptBtn" onClick={onOpenReceipt} aria-label={t('سند قبض')}><Receipt size={17}/><span>{t('سند قبض')}</span></Button>
            <Button ref={salesTriggerRef} id="openSalesBtn" variant="primary" onClick={onOpenSales}><Plus size={17}/> {t('فاتورة بيع')}</Button>
          </>}
          <button id="themeToggle" className="tool" type="button" aria-pressed={isDark} onClick={onToggleTheme}
            aria-label={isDark ? t('الوضع الفاتح') : t('الوضع الداكن')} title={isDark ? t('الوضع الفاتح') : t('الوضع الداكن')}>
            {isDark ? <Sun/> : <Moon/>}
          </button>
          <button className="profile" type="button" onClick={() => setPanel('settings')} title={t('إعدادات الحساب')}>
            <span aria-hidden="true" className="initials">{initials}</span><span><bdi>{userName}</bdi><small>{role}</small></span><span className="sr-only">{t('إعدادات الحساب')}</span>
          </button>
        </div>
      </header>
      <main id="main-content" ref={main} tabIndex={-1}>
        {children}
      </main>
      <nav aria-label={t('التنقل السريع للجوال')} className="dock print-hide">
        {visible.map(({id, icon: Icon, short}) => (
          <button key={id} type="button" aria-current={activeSection === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon size={20}/>{t(short)}
          </button>
        ))}
      </nav>
      <AppDialog open={panel === 'menu'} onOpenChange={() => setPanel(null)} title={t('القائمة')} contentId="mobileMenuPanel" triggerRef={menuRef} mode="sheet">
        <div className="mobile-brand"><Brand/></div>
        <div><bdi>{userName}</bdi> · {role} · {activeWarehouseName}</div>
        {renderNavigation(true)}
        <Button onClick={() => setPanel('settings')}><Settings2 size={16}/>{t('الإعدادات والصلاحيات')}</Button>
        <Button onClick={onLogout}><LogOut size={16}/>{t('تسجيل الخروج')}</Button>
      </AppDialog>
      <AppDialog open={panel === 'search'} onOpenChange={() => setPanel(null)} title={t('الانتقال السريع')} contentId="action-search">
        <input type="search" aria-label={t('بحث في الأقسام والإجراءات')} placeholder={t('اكتب اسم القسم أو الإجراء')} value={query}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === 'Enter' && commands[0]) runAction(commands[0].run);
            if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLButtonElement>('.command')?.focus(); }
          }} />
        {commands.map(({icon: Icon, label, run}) => (
          <button key={label} type="button" className="command" onClick={() => runAction(run)}
            onKeyDown={e => {
              const next = e.key === 'ArrowDown' ? e.currentTarget.nextElementSibling : e.key === 'ArrowUp' ? e.currentTarget.previousElementSibling : null;
              if (next instanceof HTMLElement) { e.preventDefault(); next.focus(); }
            }}><Icon size={18}/>{label}<ArrowLeft size={16}/></button>
        ))}
        {!commands.length && <p role="status">{t('لا توجد نتائج. جرّب اسم قسم آخر.')}</p>}
      </AppDialog>
      <AppDialog open={panel === 'settings'} onOpenChange={() => setPanel(null)} title={t('إعدادات الحساب')} contentId="preferences">
        <div className="account-info"><CircleUserRound/><bdi>{userName}</bdi><bdi dir="ltr">{userEmail}</bdi></div>
        <h3><ShieldCheck size={18}/>{t('صلاحيات')} {role}</h3>
        <ul className="rights">
          {([
            [BookOpen, t('عرض التقارير والمخزون'), true],
            [Receipt, t('المبيعات وسندات القبض'), canSell],
            [FileText, t('مرتجعات البيع'), canReturnSales(userRole)],
            [Package, t('إدارة الأصناف والجرد'), canManageCatalog(userRole)],
            [ShoppingBag, t('إنشاء المشتريات'), canManagePurchases(userRole)],
            [Banknote, t('مدفوعات الموردين'), canRecordSupplierPayment(userRole)],
            [ClipboardCheck, t('إلغاء الشراء والمرتجعات'), canVoidOrReturnPurchase(userRole)],
          ] as const).map(([Icon, name, enabled]) => {
            return <li key={name}><Icon size={15}/>{name}<b className={enabled ? 'text-ok' : 'text-muted'}>{enabled ? t('متاح') : t('غير متاح')}</b></li>;
          })}
        </ul>
        <h3><Settings2 size={18}/>{t('عرض الجلسة الحالية')}</h3>
        <label><input type="checkbox" checked={isDark} onChange={onToggleTheme}/> {t('الوضع الداكن')}</label>
        <label><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)}/> {t('صفوف جداول مضغوطة')}</label>
        <h3><Keyboard size={18}/>{t('اختصارات لوحة المفاتيح')}</h3>
        <p>{t('استخدم')} <kbd dir="ltr">Ctrl K</kbd> {t('للانتقال السريع، و')} <kbd>/</kbd> {t('للبحث في الجدول أو مسح الباركود.')}</p>
      </AppDialog>
    </div>
  );
}
