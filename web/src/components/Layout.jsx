import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { NavLink, Outlet } from 'react-router-dom';
import { loggedOut, selectCurrentUser, selectIsAdmin } from '../features/auth/authSlice.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: '◧', end: true },
  { to: '/transfers', label: 'Transfers', icon: '⇄' },
  { to: '/assistant', label: 'AI Assistant', icon: '✦' },
  { to: '/knowledge-base', label: 'Knowledge base', icon: '▤', adminOnly: true },
];

/** App shell: sidebar on desktop, collapsible top bar on mobile. */
export default function Layout() {
  const user = useSelector(selectCurrentUser);
  const isAdmin = useSelector(selectIsAdmin);
  const dispatch = useDispatch();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__top">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">F</span>
            <span className="brand__name">FinSight</span>
          </div>
          <button
            type="button"
            className="sidebar__toggle"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            ☰
          </button>
        </div>

        <nav className="nav" aria-label="Main">
          {NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav__link ${isActive ? 'nav__link--active' : ''}`}
              onClick={() => setMenuOpen(false)}
            >
              <span className="nav__icon" aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__user">
          <div>
            <div className="sidebar__user-name">{user?.fullName}</div>
            <div className="sidebar__user-role">{user?.role}</div>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => dispatch(loggedOut())}>
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
