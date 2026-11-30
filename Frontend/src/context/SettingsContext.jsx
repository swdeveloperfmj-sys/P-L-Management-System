import { createContext, useContext, useEffect, useState } from 'react';
import { api, payload } from '../lib/api.js';

const SettingsContext = createContext({ currency: 'LKR', setCurrency: () => {} });
export function SettingsProvider({ children }) {
  const [currency, setCurrency] = useState('LKR');
  useEffect(() => { api.get('/settings').then((response) => { const current = payload(response).find((item) => item.key === 'currency')?.value; if (current) setCurrency(String(current).toUpperCase()); }).catch(() => {}); }, []);
  return <SettingsContext.Provider value={{ currency, setCurrency }}>{children}</SettingsContext.Provider>;
}
export const useSettings = () => useContext(SettingsContext);
