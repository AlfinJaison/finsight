import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SpendingChart from './SpendingChart.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import AdminRoute from './AdminRoute.jsx';
import { setupStore } from '../app/store.js';

describe('SpendingChart', () => {
  it('renders one labelled bar per category, scaled to the largest', () => {
    render(
      <SpendingChart
        data={[
          { category: 'rent', total: '8500.00', share: 60, count: 1 },
          { category: 'dining', total: '850.00', share: 6, count: 9 },
        ]}
      />,
    );

    const list = screen.getByRole('list', { name: 'Spending by category' });
    expect(list.children).toHaveLength(2);
    expect(screen.getByText('Rent')).toBeInTheDocument();
    expect(screen.getByText('6%')).toBeInTheDocument();

    const bars = list.querySelectorAll('.bar-chart__bar');
    expect(bars[0]).toHaveStyle({ width: '100%' });
    expect(bars[1]).toHaveStyle({ width: '10%' });
  });

  it('shows an empty state without data', () => {
    render(<SpendingChart data={[]} />);
    expect(screen.getByText(/No spending/)).toBeInTheDocument();
  });
});

describe('ProtectedRoute', () => {
  const renderAt = (auth) =>
    render(
      <Provider store={setupStore({ auth })}>
        <MemoryRouter initialEntries={['/secret']}>
          <Routes>
            <Route path="/login" element={<p>Login screen</p>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/secret" element={<p>Secret page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

  it('redirects anonymous users to the login page', () => {
    renderAt({ token: null, user: null });
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });

  it('renders the page for authenticated users', () => {
    renderAt({ token: 'token', user: { id: 'u1' } });
    expect(screen.getByText('Secret page')).toBeInTheDocument();
  });
});

describe('AdminRoute', () => {
  const renderAt = (user) =>
    render(
      <Provider store={setupStore({ auth: { token: 'token', user } })}>
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/" element={<p>Dashboard</p>} />
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<p>Admin page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>,
    );

  it('sends customers back to the dashboard', () => {
    renderAt({ id: 'u2', role: 'customer' });
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Admin page')).not.toBeInTheDocument();
  });

  it('renders the page for admins', () => {
    renderAt({ id: 'u1', role: 'admin' });
    expect(screen.getByText('Admin page')).toBeInTheDocument();
  });
});
