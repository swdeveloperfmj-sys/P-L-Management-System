import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import AppLayout from './components/AppLayout.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SettingsProvider, useSettings } from './context/SettingsContext.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const ResourcePage = lazy(() => import('./pages/ResourcePage.jsx').then((m) => ({ default: m.ResourcePage })));
const PnlPage = lazy(() => import('./pages/PnlPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const ConsolidatePage = lazy(() => import('./pages/ConsolidatePage.jsx'));
const ImportExportPage = lazy(() => import('./pages/ImportExportPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const CommonExpensesPage = lazy(() => import('./pages/CommonExpensesPage.jsx'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage.jsx'));

function NotFound() { return <div className="rounded-xl border border-slate-200 bg-white p-12 text-center"><h1 className="text-xl font-semibold text-ink">Page not found</h1><a className="mt-2 inline-block text-sm text-blue-600" href="/">Return to dashboard</a></div>; }
function AppContent() {
  const { theme } = useSettings();
  return <>
    <Routes>
      <Route element={<AppLayout/>}>
        <Route index element={<Dashboard/>}/>
        <Route path="companies" element={<ResourcePage path="/companies"/>}/>
        <Route path="account-categories" element={<ResourcePage path="/account-categories"/>}/>
        <Route path="common-expenses" element={<CommonExpensesPage/>}/>
        <Route path="employees" element={<EmployeesPage/>}/>
        <Route path="accounts" element={<Navigate to="/pnl" replace/>}/>
        <Route path="accrual-entry" element={<Navigate to="/pnl" replace/>}/>
        <Route path="actual-entry" element={<Navigate to="/pnl" replace/>}/>
        <Route path="sb-classes" element={<Navigate to="/pnl" replace/>}/>
        <Route path="pnl" element={<PnlPage/>}/>
        <Route path="reports" element={<ReportsPage/>}/>
        <Route path="consolidate" element={<ConsolidatePage/>}/>
        <Route path="import-export" element={<ImportExportPage/>}/>
        <Route path="settings" element={<SettingsPage/>}/>
        <Route path="*" element={<NotFound/>}/>
      </Route>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
    <Toaster position="top-right" richColors closeButton theme={theme}/>
  </>;
}

export default function App() { return <AuthProvider><SettingsProvider><AppContent/></SettingsProvider></AuthProvider>; }
