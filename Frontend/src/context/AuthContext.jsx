import { createContext, useContext } from 'react';

// Identity is intentionally empty until real authentication is configured.
const AuthContext = createContext({ user: null, ready: true });
export function AuthProvider({ children }) { return <AuthContext.Provider value={{ user: null, ready: true }}>{children}</AuthContext.Provider>; }
export const useAuth = () => useContext(AuthContext);
