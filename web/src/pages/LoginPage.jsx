import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { credentialsReceived, selectIsAuthenticated } from '../features/auth/authSlice.js';
import { useLoginMutation, useRegisterMutation } from '../services/api.js';
import { getErrorMessage } from '../utils/format.js';
import { ErrorMessage } from '../components/Feedback.jsx';

const DEMO_USERS = [
  { label: 'Alice (admin)', email: 'alice@finsight.dev' },
  { label: 'Bob (customer)', email: 'bob@finsight.dev' },
];
const DEMO_PASSWORD = 'Password123!';

export default function LoginPage() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', fullName: '' });
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useSelector(selectIsAuthenticated);

  const isRegister = mode === 'register';
  const { isLoading, error } = isRegister ? registerState : loginState;

  if (isAuthenticated) return <Navigate to="/" replace />;

  const update = (field) => (event) => setForm((f) => ({ ...f, [field]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const session = isRegister
        ? await register(form).unwrap()
        : await login({ email: form.email, password: form.password }).unwrap();
      dispatch(credentialsReceived(session));
      navigate(location.state?.from ?? '/', { replace: true });
    } catch {
      // error is rendered from the mutation state
    }
  }

  return (
    <div className="auth">
      <section className="auth__panel">
        <div className="brand brand--large">
          <span className="brand__mark" aria-hidden="true">F</span>
          <span className="brand__name">FinSight</span>
        </div>
        <h1 className="auth__title">{isRegister ? 'Open an account' : 'Welcome back'}</h1>
        <p className="muted">
          {isRegister
            ? 'New accounts receive AED 1,000 to try transfers.'
            : 'Sign in to view your accounts and talk to the AI assistant.'}
        </p>

        <form className="form" onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <label className="field">
              <span>Full name</span>
              <input value={form.fullName} onChange={update('fullName')} autoComplete="name" required />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input type="email" value={form.email} onChange={update('email')} autoComplete="email" required />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={update('password')}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              required
            />
            {isRegister && <small className="muted">10+ characters with upper, lower case and a number.</small>}
          </label>

          <ErrorMessage>{getErrorMessage(error)}</ErrorMessage>

          <button type="submit" className="btn btn--primary btn--block" disabled={isLoading}>
            {isLoading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <button
          type="button"
          className="link-button"
          onClick={() => setMode(isRegister ? 'login' : 'register')}
        >
          {isRegister ? 'Already a customer? Sign in' : 'New to FinSight? Open an account'}
        </button>

        {!isRegister && (
          <div className="demo-users">
            <span className="muted">Demo users (password {DEMO_PASSWORD}):</span>
            {DEMO_USERS.map((u) => (
              <button
                key={u.email}
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setForm((f) => ({ ...f, email: u.email, password: DEMO_PASSWORD }))}
              >
                {u.label}
              </button>
            ))}
          </div>
        )}
      </section>

      <aside className="auth__hero" aria-hidden="true">
        <h2>Banking with an assistant that knows the rules and your numbers.</h2>
        <ul>
          <li>Ask about fees, limits and disputes, answered from bank policy with citations</li>
          <li>Ask “how much did I spend on dining?” and get your real figures</li>
          <li>Instant, idempotent transfers with daily limits</li>
        </ul>
      </aside>
    </div>
  );
}
