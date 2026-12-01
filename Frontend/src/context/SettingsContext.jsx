import { createContext, useContext, useEffect, useState } from 'react';
import { api, payload } from '../lib/api.js';

function readSavedTheme() {
  try { return window.localStorage.getItem('ledgerly-theme') === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
}

const SettingsContext = createContext({ currency: 'LKR', setCurrency: () => {}, theme: 'light', toggleTheme: () => {} });
export function SettingsProvider({ children }) {
  const [currency, setCurrency] = useState('LKR');
  const [theme, setTheme] = useState(readSavedTheme);
  useEffect(() => { api.get('/settings').then((response) => { const current = payload(response).find((item) => item.key === 'currency')?.value; if (current) setCurrency(String(current).toUpperCase()); }).catch(() => {}); }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { window.localStorage.setItem('ledgerly-theme', theme); } catch { /* Theme still works for this session. */ }
  }, [theme]);
  const toggleTheme = () => setTheme((current) => current === 'dark' ? 'light' : 'dark');
  return <SettingsContext.Provider value={{ currency, setCurrency, theme, toggleTheme }}>{children}</SettingsContext.Provider>;
}
export const useSettings = () => useContext(SettingsContext);
