import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Activity, BarChart3, BookOpenCheck, Building2, ChevronLeft, ChevronRight, ClipboardList, FileSpreadsheet, LayoutDashboard, Layers, Menu, Moon, Settings, Sun, X } from 'lucide-react';
import { useSettings } from '../context/SettingsContext.jsx';
import InstallAppButton from './InstallAppButton.jsx';

const groups = [
  { label: 'OVERVIEW', links: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'ORGANIZATION', links: [{ to: '/companies', label: 'Companies', icon: Building2 }, { to: '/account-categories', label: 'Account Categories', icon: BookOpenCheck }] },
  { label: 'FINANCIALS', links: [{ to: '/pnl', label: 'P&L Statement', icon: BarChart3 }, { to: '/reports', label: 'Reports', icon: ClipboardList }, { to: '/consolidate', label: 'Consolidate', icon: Layers }] },
  { label: 'TOOLS', links: [{ to: '/import-export', label: 'Import & Export', icon: FileSpreadsheet }, { to: '/settings', label: 'Settings', icon: Settings }] }
];
const pageTitles = Object.fromEntries(groups.flatMap((g) => g.links.map((l) => [l.to, l.label])));

function Sidebar({ collapsed, setCollapsed, mobile, close }) { return <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#101e35] text-white transition-all ${mobile ? 'w-[268px]' : collapsed ? 'w-[76px]' : 'w-[256px]'} ${mobile ? '' : 'hidden lg:flex'}`}>
  <div className="flex h-[68px] items-center gap-3 border-b border-white/[.08] px-5"><div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-500"><Activity size={18} strokeWidth={2.6}/></div>{(!collapsed || mobile) && <div className="min-w-0"><div className="font-semibold tracking-wide">Ledgerly</div><div className="text-[10px] tracking-[.16em] text-slate-400">FINANCE SYSTEM</div></div>}{mobile ? <button className="ml-auto text-slate-400" onClick={close} aria-label="Close menu"><X size={18}/></button> : <button title={collapsed ? 'Expand navigation' : 'Collapse navigation'} className={`${collapsed ? 'ml-auto' : 'ml-auto'} text-slate-400 hover:text-white`} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}</button>}</div>
  <nav className="flex-1 overflow-auto px-3 py-5">{groups.map((group) => <div key={group.label} className="mb-6"><div className={`mb-2 px-2 text-[10px] font-semibold tracking-[.13em] text-slate-500 ${(collapsed && !mobile) ? 'sr-only' : ''}`}>{group.label}</div>{group.links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={close} title={collapsed && !mobile ? label : undefined} className={({ isActive }) => `mb-1 flex h-10 items-center gap-3 rounded-lg px-2.5 text-[13px] font-medium transition ${isActive ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/30' : 'text-slate-300 hover:bg-white/[.06] hover:text-white'} ${(collapsed && !mobile) ? 'justify-center px-0' : ''}`}><Icon size={18}/>{(!collapsed || mobile) && <span>{label}</span>}</NavLink>)}</div>)}</nav>
  <div className="border-t border-white/[.08] p-4">{(!collapsed || mobile) && <div className="rounded-lg bg-white/[.055] p-3"><div className="mb-1 text-xs font-medium text-slate-200">Local workspace</div><div className="text-[11px] leading-relaxed text-slate-400">Connect MongoDB to load your financial data.</div></div>}{collapsed && !mobile && <div className="grid place-items-center text-slate-500" title="Local workspace"><Activity size={18}/></div>}</div>
</aside>; }

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false); const [mobileOpen, setMobileOpen] = useState(false); const { pathname } = useLocation();
  const { theme, toggleTheme } = useSettings();
  const title = pageTitles[pathname] || 'Dashboard';
  return <div className="min-h-screen bg-cloud">
    <Sidebar collapsed={collapsed} setCollapsed={setCollapsed}/>
    {mobileOpen && <><div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={() => setMobileOpen(false)}/><Sidebar collapsed={false} setCollapsed={() => {}} mobile close={() => setMobileOpen(false)}/></>}
    <div className={`min-h-screen transition-[padding] ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[256px]'}`}>
      <header className="no-print sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-7"><div className="flex items-center gap-3"><button onClick={() => setMobileOpen(true)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu size={19}/></button><div className="hidden items-center gap-2 text-sm text-slate-400 sm:flex"><span>Workspace</span><ChevronRight size={14}/><span className="font-medium text-slate-600">{title}</span></div><span className="font-medium text-slate-700 sm:hidden">{title}</span></div><div className="flex items-center gap-2 sm:gap-3"><InstallAppButton/><button type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800">{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}<span className="hidden sm:inline">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button><div className="hidden text-right sm:block"><div className="text-xs font-semibold text-slate-700">Finance Workspace</div><div className="text-[11px] text-slate-400">Local development</div></div><div className="grid h-9 w-9 place-items-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">FW</div></div></header>
      <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8"><Suspense fallback={<div className="flex min-h-48 items-center justify-center text-sm text-slate-400">Loading page…</div>}><Outlet/></Suspense></main>
    </div>
  </div>;
}
