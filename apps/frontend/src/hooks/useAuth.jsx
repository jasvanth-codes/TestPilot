import { createContext, useContext, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('testpilot_user');
    return saved ? JSON.parse(saved) : null;
  });

  const saveSession = (data) => {
    localStorage.setItem('testpilot_token', data.token);
    localStorage.setItem('testpilot_user', JSON.stringify(data.user));
    setUser(data.user);
  };

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    saveSession(data);
    return data.user;
  };

  const register = async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    saveSession(data);
    return data.user;
  };

  const demoLogin = async () => {
    const { data } = await api.post('/auth/demo');
    saveSession(data);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('testpilot_token');
    localStorage.removeItem('testpilot_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, demoLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
