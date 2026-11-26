import { createContext, useContext, useState } from 'react';
import { API } from '../lib/api';

const Auth = createContext();

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pp_user'));
    } catch {
      return null;
    }
  });

  const login = async (email, password) => {
    const r = await fetch(
      API() + '/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email,
          password
        })
      }
    );

    const d = await r.json();

    if (!r.ok) {
      throw new Error(d.detail || 'Login failed');
    }

    localStorage.setItem('pp_token', d.token);
    localStorage.setItem('pp_user', JSON.stringify(d.user));

    setUser(d.user);
  };

  const signup = async (name, email, password) => {
    const r = await fetch(
      API() + '/auth/register',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name,
          email,
          password
        })
      }
    );

    const d = await r.json();

    if (!r.ok) {
      throw new Error(d.detail || 'Registration failed');
    }

    localStorage.removeItem('pp_token');
    localStorage.removeItem('pp_user');

    setUser(null);

    return d;
  };

  const logout = async () => {
    const currentUser = user;
    // Revoke tokens server-side (best effort — local cleanup always runs).
    const token = localStorage.getItem('pp_token');
    if (token) {
      try {
        await fetch(API() + '/auth/logout', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token }
        });
      } catch {
        /* network failure: local logout still proceeds */
      }
    }
    localStorage.removeItem('pp_token');
    localStorage.removeItem('pp_user');
    localStorage.removeItem(`pp_session_${currentUser?.id || 'guest'}`);

    setUser(null);
  };

  const updateUser = (updated) => {
    const nextUser = { ...user, ...updated };
    localStorage.setItem('pp_user', JSON.stringify(nextUser));
    setUser(nextUser);
  };

  return (
    <Auth.Provider
      value={{
        user,
        login,
        signup,
        logout,
        updateUser
      }}
    >
      {children}
    </Auth.Provider>
  );
}

const useAuth = () => useContext(Auth);


export { Auth, AuthProvider, useAuth };
