import React, { useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';

function Shell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const [open, setOpen] = useState(false);

  const initials = (user?.name || 'C')
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setSearchLoading(true);
    api('/reports/history')
      .then((d) => {
        if (!cancelled) {
          setHistoryItems(d.all || d.recent || []);
          setHistoryLoaded(true);
        }
      })
      .catch(() => { if (!cancelled) setHistoryLoaded(true); })
      .finally(() => { if (!cancelled) setSearchLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id]);

  const query = searchQuery.trim().toLowerCase();
  const filteredHistory = query
    ? historyItems.filter((item) => {
        const haystack = [
          item.domain,
          item.domain.replaceAll('-', ' '),
          item.difficulty,
          item.difficulty && item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1),
          item.score != null ? String(item.score) : '',
          item.questionCount != null ? String(item.questionCount) : '',
          item.completedAt ? new Date(item.completedAt).toLocaleDateString() : '',
          item.completedAt ? new Date(item.completedAt).toISOString().slice(0, 10) : ''
        ].filter(Boolean).join(' ').toLowerCase();
        return haystack.includes(query);
      })
    : historyItems;

  return (
    <div className="app">

      <aside className={open ? 'sidebar open' : 'sidebar'}>

        <div className="brand">
          <span className="mark">P</span>

          <span>
            <b>PrepPilot</b>
            <small>AI interview workspace</small>
          </span>
        </div>

        <div className="label">
          WORKSPACE
        </div>

        <nav>

          {[
            ['dash', 'Dashboard', '/dashboard'],
            ['video', 'Interview Setup', '/interview-setup'],
            ['star', 'Practice Mode', '/practice'],
            ['file', 'Reports', '/report'],
            ['user', 'Profile', '/profile'],
            ['check', 'Privacy', '/privacy']
          ].map(([i, t, to]) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                isActive ? 'nav active' : 'nav'
              }
            >
              <Icon n={i} />
              {t}
            </NavLink>
          ))}

        </nav>

        <div className="side-cta">

          <b>Ready to practice?</b>

          <p>
            Start a new adaptive mock interview
            and keep building your skills.
          </p>

          <button
            onClick={() => nav('/interview-setup')}
          >
            Start interview
            <Icon n="arrow" s={14} />
          </button>

        </div>

      </aside>

      {open && (
        <button
          className="backdrop"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="main">

        <header>

          <button
            className="hamb"
            onClick={() => setOpen(true)}
          >
            <Icon n="menu" />
          </button>

          <div className="mobile-brand">
            <span className="mark small">P</span>
            <b>PrepPilot</b>
          </div>

          <div className="search">
            <Icon n="search" s={17} />
            <input
              placeholder="Search your interviews"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchOpen(true)}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                style={{ border: 0, background: 'none', cursor: 'pointer', color: '#8da0b8' }}
                onClick={() => { setSearchQuery(''); setSearchOpen(false); }}
              >
                ×
              </button>
            )}
            {searchOpen && searchQuery && (
              <div className="search-results">
                {searchLoading && <p>Searching your interviews…</p>}
                {!searchLoading && filteredHistory.length === 0 && historyLoaded && <p>No matching interviews found</p>}
                {!searchLoading && historyLoaded && historyItems.length === 0 && (
                  <p>You have no interview history yet.</p>
                )}
                {filteredHistory.map((item) => (
                  <button
                    key={item.sessionId}
                    type="button"
                    className="search-result"
                    onClick={() => {
                      setSearchOpen(false);
                      nav(`/report?sessionId=${item.sessionId}`);
                    }}
                  >
                    <b>{item.domain.replaceAll('-', ' ')}</b>
                    <small>{new Date(item.completedAt).toLocaleDateString()} · {item.difficulty} · {item.questionCount ?? '?'} questions · {item.score}/100</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className="profile-trigger"
            onClick={() => nav('/profile')}
          >
            <span className="avatar">
              {initials}
            </span>

            <span>
              <b>{user?.name || 'Candidate'}</b>
              <small>
                {user?.role || 'Interview Candidate'}
              </small>
            </span>
          </button>

          <button
            className="signout"
            onClick={() => {
              logout();
              nav('/login');
            }}
          >
            Sign out
          </button>

        </header>

        <main>
          <Outlet />
        </main>

      </div>
    </div>
  );
}

function Protected() {
  return useAuth().user ? (
    <Outlet />
  ) : (
    <Navigate
      to="/login"
      replace
    />
  );
}


export default Shell;
export { Protected };
